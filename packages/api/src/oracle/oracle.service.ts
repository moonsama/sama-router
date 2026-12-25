import { BadRequestException, Injectable, Logger, UnprocessableEntityException } from '@nestjs/common';
import { Mutex, MutexInterface } from 'async-mutex';
import { Contract, encodeBytes32String, JsonRpcProvider } from 'ethers';
import { AwsKmsService } from '../aws-kms/aws-kms.service';
import { MULTIVERSE_V3_ABI } from '../common/abi/MultiverseV3';
import { CALLDATA_EXPIRATION_MS, StringAssetType, TransactionStatus } from '../common/constants';
import { makeid } from '../common/helper';
import { lookupHashFromIndexer } from '../common/utils';
import { NonceService } from '../nonce/nonce.service';
import { PrismaService } from '../prisma/prisma.service';
import { OracleInConfirmResponseDto, OracleInStartRequestDto, OracleInStartResponseDto, OracleOutConfirmResponseDto, OracleOutStartResponseDto, TokenDto } from './dto/index.dto';
import { calculateMetaAssetHash, encodeEnraptureWithSigDataV3, encodeSummonWithSigDataV3, getSalt, getSignature, getSummonHash, StandardizedTokenType, StandardizedTokenWithAmountAndAccountAndSummonAddressType, StandardizedTokenWithAmountAndAccountType, standardizeToken, standardizeTokenWithAmountAndAccount, standardizeTokenWithAmountAndAccountAndSummonAddress, tokenToString } from './oracle.utils';

@Injectable()
export class OracleService {
    private locks: Map<string, MutexInterface>;
    public static readonly SUMMON_LOCK_KEY = 'oracle_summon';
    private logger: Logger;
    constructor(
        private readonly prisma: PrismaService,
        private readonly nonceService: NonceService,
        private readonly awsKmsService: AwsKmsService,
    ) {
        this.logger = new Logger(this.constructor.name)
        this.locks = new Map();
    }
    // ---------------------------------------------------------- //
    // IN START
    // ---------------------------------------------------------- //
    public async inStart(data: OracleInStartRequestDto): Promise<OracleInStartResponseDto> {
        const funcCallPrefix = `[${makeid(5)}] inStart::`;
        this.logger.debug(`${funcCallPrefix} START OracleInStartRequestDto: ${JSON.stringify(data)}`);


        //standardizes and validates asset in request so hash is deterministic
        let inTokenWithAmountAndAccount: StandardizedTokenWithAmountAndAccountType
        let outToken: StandardizedTokenType
        try {
            inTokenWithAmountAndAccount = standardizeTokenWithAmountAndAccount(data.inToken, data.amount, data.account)
            outToken = standardizeToken(data.outToken)
            this.logger.debug(`${funcCallPrefix} standardized inTokenWithAmount: ${tokenToString(inTokenWithAmountAndAccount)} outToken: ${tokenToString(outToken)}`);
        } catch (e) {
            console.log(e);
            this.logger.error(`${funcCallPrefix} failed to standardize tokens.`, e);
            throw new BadRequestException(`Failed to standardize tokens.`);
        }

        //validate message
        const messageValid = await this.nonceService.validateNonce(inTokenWithAmountAndAccount.account, data.signedMessage);
        if (!messageValid) {
            this.logger.debug(`${funcCallPrefix} couldn't validate wallet signature.`);
            throw new BadRequestException(`Invalid wallet signature.`);
        }

        //validate route exists
        const inTokenEntity = await this.prisma.token.findFirst({
            where: {
                collection: {
                    chainId: inTokenWithAmountAndAccount.chainId,
                    assetType: inTokenWithAmountAndAccount.assetType,
                    address: inTokenWithAmountAndAccount.address,
                },
                tokenId: inTokenWithAmountAndAccount.tokenId,
            },
            include: {
                collection: {
                    include: { chain: true },
                },
            },
        });
        if (!inTokenEntity) {
            this.logger.error(`${funcCallPrefix} in token not found in database.`);
            throw new BadRequestException(`Unrecognized token.`);
        }
        const outTokenEntity = await this.prisma.token.findFirst({
            where: {
                collection: {
                    chainId: outToken.chainId,
                    assetType: outToken.assetType,
                    address: outToken.address,
                },
                tokenId: outToken.tokenId,
            },
            include: {
                collection: {
                    include: { chain: true },
                },
            },
        });
        if (!outTokenEntity) {
            this.logger.error(`${funcCallPrefix} out token not found in database.`);
            throw new BadRequestException(`Unrecognized token.`);
        }

        if (!inTokenEntity.collection.chain.enabled) {
            throw new BadRequestException(`In chain is disabled.`);
        }

        if (!outTokenEntity.collection.chain.enabled) {
            throw new BadRequestException(`Out chain is disabled.`);
        }

        const route = await this.prisma.route.findMany({
            where: {
                inChainId: inTokenEntity.chainId,
                inCollectionAddress: inTokenEntity.collectionAddress,
                inTokenId: inTokenEntity.tokenId,

                outChainId: outTokenEntity.chainId,
                outCollectionAddress: outTokenEntity.collectionAddress,
                outTokenId: outTokenEntity.tokenId,
            },
            include: {
                inToken: {
                    include: { collection: { include: { chain: true } } },
                },
                outToken: {
                    include: { collection: { include: { chain: true } } },
                },
            },
        });
        if (route.length === 0) {
            this.logger.error(`${funcCallPrefix} no routes found.`);
            throw new BadRequestException(`Route error.`);
        }

        if (route.length > 1) {
            this.logger.error(`${funcCallPrefix} more than one route found, not proceeding.`);
            throw new BadRequestException(`Route error.`);
        }
        const signer = this.awsKmsService.getSigner();

        const existingAssetEntity = await this.prisma.asset.findFirst({
            where: {
                inChainId: inTokenEntity.chainId,
                inCollectionAddress: inTokenEntity.collectionAddress,
                inTokenId: inTokenEntity.tokenId,

                outChainId: outTokenEntity.chainId,
                outCollectionAddress: outTokenEntity.collectionAddress,
                outTokenId: outTokenEntity.tokenId,

                amount: inTokenWithAmountAndAccount.amount,
                account: inTokenWithAmountAndAccount.account,
                inPending: true,
                inFailed: false,
                inConfirmed: false,
            },
            orderBy: { inExpiration: 'desc' },
        });
        if (!!existingAssetEntity) {
            this.logger.debug(`${funcCallPrefix} has existing entry`);
            const inSalt = existingAssetEntity.inSalt;
            const inExpiration = existingAssetEntity.inExpiration
            const payload = encodeEnraptureWithSigDataV3(inTokenWithAmountAndAccount, inSalt, inExpiration);
            const signature = await getSignature(signer, payload);
            const inHash = calculateMetaAssetHash(inTokenWithAmountAndAccount, inSalt);
            const inConfirmationsRequired = existingAssetEntity.inConfirmationsRequired
            const outConfirmationsRequired = existingAssetEntity.outConfirmationsRequired
            const oracleDoesSummon = existingAssetEntity.oracleDoesSummon
            let failedToConfirm = false;
            let confirmResult
            try {
                confirmResult = await this.inConfirm(inHash);

            } catch (e) {
                failedToConfirm = true;
            }

            if (!failedToConfirm) {
                if (confirmResult?.pending === false) {
                    this.logger.debug(`${funcCallPrefix} inHash: ${inHash} inSalt: ${inSalt} existing inflow confirmed!`);
                    throw new BadRequestException("This request matches a recently used token and amount. If you actually intended to import the same token and amount again, please try again.")
                } else {
                    this.logger.debug(`${funcCallPrefix} inHash: ${inHash} inSalt: ${inSalt} existing inflow NOT confirmed!`);
                }
            }


            if (existingAssetEntity.inExpiration.getTime() <= new Date().getTime()) {
                if (!failedToConfirm) {
                    this.logger.debug(`${funcCallPrefix} inSalt: ${inSalt} inHash: ${inHash} removing request because it has not been confirmed and is expired.`);
                    await this.prisma.asset.deleteMany({ where: { inHash: existingAssetEntity.inHash, inPending: true } });
                }
            } else {

                this.logger.debug(`${funcCallPrefix} inSalt: ${inSalt} inHash: ${inHash} returning previously used call data.`);
                return { inHash, payload, signature, inConfirmationsRequired, outConfirmationsRequired, oracleDoesSummon }
            }
        } else {
            this.logger.debug(`${funcCallPrefix} NO existing entry.`)
        }

        const inSalt = getSalt();
        const inExpiration = new Date(new Date().getTime() + CALLDATA_EXPIRATION_MS);
        const payload = encodeEnraptureWithSigDataV3(inTokenWithAmountAndAccount, inSalt, inExpiration);
        const signature = await getSignature(signer, payload);
        const inHash = calculateMetaAssetHash(inTokenWithAmountAndAccount, inSalt);
        const inConfirmationsRequired = inTokenEntity.collection.chain.confirmationsRequired
        const outConfirmationsRequired = outTokenEntity.collection.chain.confirmationsRequired
        const oracleDoesSummon = outTokenEntity.collection.chain.oracleDoesSummon
        //TO DO: add a database transaction here, if this request is called multiple times very fast can get multiple entries for same request token
        //could wrap in a database txn and it rolls back if data changes during request
        //right now its fine because cron job cleans up extra entries

        const createdAt = new Date()
        await this.prisma.inLog.create({
            data: { inHash, inToken: tokenToString(inTokenWithAmountAndAccount), outToken: tokenToString(outToken), createdAt },
        });
        await this.prisma.asset.create({
            data: {
                inHash,
                amount: inTokenWithAmountAndAccount.amount,
                oracleDoesSummon,
                inChainId: inTokenEntity.chainId,
                inCollectionAddress: inTokenEntity.collectionAddress,
                inTokenId: inTokenEntity.tokenId,
                inSalt,
                inPending: true,
                inConfirmed: false,
                inConfirmationsRequired,
                inConfirmedBlocks: null,
                inFailed: false,
                inExpiration,
                inTransactionHash: null,
                inTransactionTime: null,
                outChainId: outTokenEntity.chainId,
                outCollectionAddress: outTokenEntity.collectionAddress,
                outTokenId: outTokenEntity.tokenId,
                outPending: false,
                outConfirmed: false,
                outConfirmedBlocks: null,
                outConfirmationsRequired,
                outFailed: false,
                outExpiration: null,
                outTransactionHash: null,
                outTransactionTime: null,
                outOracleSummonTransactionStatus: null,
                account: inTokenWithAmountAndAccount.account,
                modifiedAt: createdAt,
                createdAt: createdAt,
            },
        });
        this.logger.debug(`${funcCallPrefix} inSalt: ${inSalt} inHash: ${inHash} oracleDoesSummon: ${oracleDoesSummon} request prepared from NEW salt: ${payload} ${signature}`);
        return { inHash, payload, signature, inConfirmationsRequired, outConfirmationsRequired, oracleDoesSummon }
    }



    // ---------------------------------------------------------- //
    // IN CONFIRM
    // ---------------------------------------------------------- //
    public async inConfirm(inHash: string): Promise<OracleInConfirmResponseDto> {
        const funcCallPrefix = `[${makeid(5)}] inConfirm:: inHash: ${inHash}`;
        this.logger.debug(`${funcCallPrefix} START`);

        const assetEntity = await this.prisma.asset.findUnique({
            where: { inHash },
            include: {
                inToken: {
                    include: { collection: { include: { chain: true } } },
                },
                outToken: {
                    include: { collection: { include: { chain: true } } },
                },
            },
        });

        if (!assetEntity) {
            this.logger.debug(`${funcCallPrefix} tried to confirm an inHash that doesn't exist.`);
            throw new UnprocessableEntityException("Doesn't exist.")
        }

        const inToken = assetEntity.inToken;
        const outToken = assetEntity.outToken;

        if (assetEntity.inFailed) {
            this.logger.debug(`${funcCallPrefix} tried to confirm an inHash that failed.`);
            throw new BadRequestException("In transaction failed.")
        }

        if (assetEntity.inPending === false && assetEntity.inConfirmed === true) {
            this.logger.debug(`${funcCallPrefix} already not pending & confirmed according to database.`);
            return { pending: false, confirmed: true };
        }

        // pass chain id to skip the initial eth_chainId rpc call, we already know it from the db
        const inProvider = new JsonRpcProvider(inToken.collection.chain.privateRpcUrl, inToken.collection.chain.id);
        const inContract: Contract = new Contract(inToken.collection.chain.multiverseV3Address, MULTIVERSE_V3_ABI, inProvider);

        //when we haven't received one confirmation from portal contract
        if (assetEntity.inPending === true) {
            const operationType = await inContract.operationType(inHash)
            const exists = operationType === BigInt("2")


            this.logger.debug(`${funcCallPrefix} Hash exists in contract? ${exists}`);

            if (exists === false) {
                this.logger.debug(`${funcCallPrefix} hash doesn't exist in bridge.`);
                return { pending: true, confirmed: false };
            }

            const updateResult = await this.prisma.asset.updateMany({
                where: { inHash, inPending: true },
                data: { inPending: false },
            });
            if (updateResult.count === 1) {
                await this.prisma.asset.update({ where: { inHash }, data: { modifiedAt: new Date() } });
                this.logger.debug(`${funcCallPrefix} first time pending=false inConfirm.`);
                try {
                    const lookupResult = await lookupHashFromIndexer(inToken.collection.chain, inHash)
                    if (!!lookupResult) {
                        const transactionHash = lookupResult.transactionHash
                        const transactionTime = lookupResult.transactionTime
                        this.logger.debug(`${funcCallPrefix} filling in info from indexer transactionHash: ${transactionHash} transactionTime: ${transactionTime}`);

                        await this.prisma.asset.update({ where: { inHash }, data: { inTransactionHash: transactionHash, inTransactionTime: transactionTime } });
                    } else {
                        this.logger.debug(`${funcCallPrefix} not found in indexer.`);
                    }
                } catch (e) { }
            } else {
                this.logger.debug(`${funcCallPrefix} affected ${updateResult.count}, NOT doing extra stuff.`);
            }
            return { pending: false, confirmed: false }
        } else { //end if inPending === true
            if (!!assetEntity.inTransactionHash) {
                this.logger.debug(`${funcCallPrefix} asset has been confirmed by the portal contract once, and has a transaction hash from the indexer.`);
                const blockNumber = await inProvider.getBlockNumber()
                const receipt = await inProvider.getTransactionReceipt(assetEntity.inTransactionHash);
                if (!receipt) {
                    // The RPC node may not have the receipt yet (propagation lag / reorg / pruned node),
                    // even though the indexer already reported the transaction hash. Treat it as
                    // not-yet-confirmed and let a later poll retry instead of throwing.
                    this.logger.debug(`${funcCallPrefix} transaction receipt not yet available from RPC node.`);
                    return { pending: false, confirmed: false }
                }
                if (receipt.status === 0) {
                    this.logger.debug(`${funcCallPrefix} transaction failed.`);
                    await this.prisma.asset.update({ where: { inHash }, data: { inFailed: true, modifiedAt: new Date() } });
                    return { pending: false, confirmed: false }
                }
                const confirmedBlocks = blockNumber - receipt.blockNumber

                if (confirmedBlocks >= assetEntity.inConfirmationsRequired) {
                    this.logger.debug(`${funcCallPrefix} transaction CONFIRMED confirmedBlocks: ${confirmedBlocks}.`);
                    const updateResult = await this.prisma.asset.updateMany({
                        where: { inHash, inConfirmed: false },
                        data: { inConfirmed: true },
                    });
                    if (updateResult.count === 1) {
                        await this.prisma.asset.update({ where: { inHash }, data: { modifiedAt: new Date() } });
                        this.logger.debug(`${funcCallPrefix} first time inConfirmed=true inRequest.`);
                        if (assetEntity.oracleDoesSummon === true) {
                            //can do oracle summons here
                            // pass chain id to skip the initial eth_chainId rpc call, we already know it from the db
                            const outProvider = new JsonRpcProvider(outToken!.collection.chain.privateRpcUrl, outToken!.collection.chain.id);
                            const outSigner = this.awsKmsService.getSigner().connect(outProvider);
                            const outContract: Contract = new Contract(outToken!.collection.chain.multiverseV3Address, MULTIVERSE_V3_ABI, outSigner);

                            await this.prisma.asset.update({ where: { inHash }, data: { outOracleSummonTransactionStatus: TransactionStatus.QUEUED, modifiedAt: new Date() } });

                            const oracleLock = this.getOrCreateLock(OracleService.SUMMON_LOCK_KEY);
                            await oracleLock.runExclusive(async () => {
                                this.logger.debug(`${funcCallPrefix} summon mutex start`);

                                const checkAssetEntity = await this.prisma.asset.findUnique({
                                    where: { inHash },
                                    include: {
                                        inToken: {
                                            include: { collection: { include: { chain: true } } },
                                        },
                                        outToken: {
                                            include: { collection: { include: { chain: true } } },
                                        },
                                    },
                                });

                                if (!checkAssetEntity) {
                                    return;
                                }

                                const checkOutToken = checkAssetEntity.outToken;

                                if (checkOutToken?.collection.chain.enabled !== true) {
                                    this.logger.debug(`${funcCallPrefix} summon mutex out chain is not enabled.`);
                                    return
                                }

                                if (checkAssetEntity.inPending === true || checkAssetEntity.inConfirmed === false || checkAssetEntity.inFailed === true || checkAssetEntity.outOracleSummonTransactionStatus !== TransactionStatus.QUEUED || checkAssetEntity.oracleDoesSummon === false || checkAssetEntity.outConfirmed === true || checkAssetEntity.outPending === true) {
                                    this.logger.debug(`${funcCallPrefix} summon mutex precondition check failed inPending: ${checkAssetEntity.inPending} inConfirmed: ${checkAssetEntity.inConfirmed} inFailed: ${checkAssetEntity.inFailed} outOracleSummonTransactionStatus: ${checkAssetEntity.outOracleSummonTransactionStatus} oracleDoesSummon: ${checkAssetEntity.oracleDoesSummon} outConfirmed: ${checkAssetEntity.outConfirmed} outPending: ${checkAssetEntity.outPending}`);
                                    return
                                }

                                let receipt;
                                try {

                                    await this.prisma.asset.update({ where: { inHash }, data: { outOracleSummonTransactionStatus: TransactionStatus.IN_PROGRESS, modifiedAt: new Date() } });

                                    const d: any = encodeBytes32String("")
                                    const summonHash = getSummonHash(checkAssetEntity.inHash);

                                    //function summon ( bytes32 _summonHash, address _to, address _assetAddress, uint256[] _assetIds, uint256[] _assetAmounts, bytes _data ) external
                                    this.logger.debug(`${funcCallPrefix} summonHash: ${summonHash} assetEntity.account: ${checkAssetEntity.account} assetEntity.out.collection.summonAddress: ${checkOutToken!.collection.summonAddress} assetEntity.out.tokenId: ${checkAssetEntity.outTokenId} assetEntity.amount: ${checkAssetEntity.amount} d: ${d}`)
                                    receipt = await (await outContract.summon(
                                        summonHash,
                                        checkAssetEntity.account,
                                        checkOutToken!.collection.summonAddress,
                                        [checkAssetEntity.outTokenId],
                                        [checkAssetEntity.amount],
                                        d,
                                        { gasPrice: '1000000000', gasLimit: '7000000' }
                                    )).wait();
                                    this.logger.debug(`${funcCallPrefix} summon complete`);

                                    await this.prisma.asset.update({ where: { inHash }, data: { outOracleSummonTransactionStatus: TransactionStatus.SUCCESS, outTransactionHash: receipt.hash, outTransactionTime: new Date(), modifiedAt: new Date(), outConfirmed: true } });
                                    await this.prisma.outLog.create({ data: { inHash, createdAt: new Date() } });

                                    return receipt;
                                } catch (e) {
                                    await this.prisma.asset.update({ where: { inHash }, data: { outOracleSummonTransactionStatus: TransactionStatus.ERROR, modifiedAt: new Date() } });
                                    this.logger.debug(`${funcCallPrefix} summon mutex: error ${JSON.stringify(e)}`);
                                }
                            })
                        }
                    } else {
                        this.logger.debug(`${funcCallPrefix} inConfirmed=true affected ${updateResult.count}, NOT doing extra stuff.`);
                    }
                    return { pending: false, confirmed: true }
                } else {
                    this.logger.debug(`${funcCallPrefix} transaction not yet confirmed by enough blocks, confirmedBlocks: ${confirmedBlocks}.`);
                    return { pending: false, confirmed: false }
                }
            } else {
                this.logger.debug(`${funcCallPrefix} asset has been confirmed by the portal contract once, but does not yet has a transaction hash from the indexer.`);
                return { pending: false, confirmed: false }
            }
        } //end if !inPending
    }



    // ---------------------------------------------------------- //
    // OUT START
    // ---------------------------------------------------------- //
    public async outStart(inHash: string): Promise<OracleOutStartResponseDto> {
        const funcCallPrefix = `[${makeid(5)}] outStart:: inHash: ${inHash}`;
        this.logger.debug(`${funcCallPrefix} START`);

        const assetEntity = await this.prisma.asset.findUnique({
            where: { inHash },
            include: {
                inToken: {
                    include: { collection: { include: { chain: true } } },
                },
                outToken: {
                    include: { collection: { include: { chain: true } } },
                },
            },
        });

        if (!assetEntity) {
            this.logger.debug(`${funcCallPrefix} tried to get a payload for inHash that doesn't exist.`);
            throw new UnprocessableEntityException("Doesn't exist.")
        }

        const inToken = assetEntity.inToken;
        const outToken = assetEntity.outToken;

        if (!outToken?.collection.chain.enabled) {
            throw new BadRequestException("Out chain is not enabled")
        }

        if (assetEntity.outConfirmed === true) {
            this.logger.debug(`${funcCallPrefix} already confirmed according to database.`);
            throw new BadRequestException("Outflow already confirmed")
        }

        if (assetEntity.inFailed === true) {
            this.logger.debug(`${funcCallPrefix} inflow failed.`);
            throw new BadRequestException("Inflow failed.")
        }

        if (assetEntity.oracleDoesSummon) {
            this.logger.debug(`${funcCallPrefix} tried to get a payload for outflow that is summoned by the oracle.`);
            throw new UnprocessableEntityException("No.")
        }

        if (assetEntity.inPending !== false) {
            this.logger.debug(`${funcCallPrefix} tried to get a payload for an inflow that is not confirmed.`);
            throw new UnprocessableEntityException("Inflow not confirmed.")
        }

        if (assetEntity.inConfirmed !== true) {
            this.logger.debug(`${funcCallPrefix} tried to get a payload for an inflow that is not confirmed.`);
            throw new UnprocessableEntityException("Inflow not confirmed.")
        }

        let outTokenWithAmountAndAccountAndSummonAddress: StandardizedTokenWithAmountAndAccountAndSummonAddressType
        try {
            const token: TokenDto = {
                chainId: outToken!.collection.chainId,
                assetType: outToken!.collection.assetType as unknown as StringAssetType,
                address: outToken!.collection.address,
                tokenId: assetEntity.outTokenId!,
            }
            outTokenWithAmountAndAccountAndSummonAddress = standardizeTokenWithAmountAndAccountAndSummonAddress(token, assetEntity.amount, assetEntity.account, outToken!.collection.summonAddress)
            this.logger.debug(`${funcCallPrefix} outTokenWithAmountAndAccount: ${JSON.stringify(outTokenWithAmountAndAccountAndSummonAddress)}`);
        } catch (e) {
            console.log(e);
            this.logger.error(`${funcCallPrefix} failed to standardize tokens.`, e);
            throw new BadRequestException(`Failed to standardize tokens.`);
        }

        const signer = this.awsKmsService.getSigner();
        const summonHash = getSummonHash(assetEntity.inHash);
        const outExpiration = new Date(new Date().getTime() + CALLDATA_EXPIRATION_MS);
        const updateResult = await this.prisma.asset.updateMany({
            where: { inHash, oracleDoesSummon: false, outConfirmed: false },
            data: { outExpiration, outPending: true },
        });
        if (updateResult.count === 1) {
            await this.prisma.asset.update({ where: { inHash }, data: { modifiedAt: new Date() } });
            const payload = encodeSummonWithSigDataV3(outTokenWithAmountAndAccountAndSummonAddress, summonHash, outExpiration);
            const signature = await getSignature(signer, payload);

            this.logger.debug(`${funcCallPrefix} sending summon payload: ${payload} signature: ${signature} summonHash: ${summonHash}`);
            return { inHash, payload, signature }
        } else {
            this.logger.debug(`${funcCallPrefix} something changed while calculating payload, aborting.`);
            throw new BadRequestException("Summon seems to already have happened.")
        }

    }



    // ---------------------------------------------------------- //
    // OUT CONFIRM
    // ---------------------------------------------------------- //
    public async outConfirm(inHash: string): Promise<OracleOutConfirmResponseDto> {
        const funcCallPrefix = `[${makeid(5)}] outConfirm:: inHash: ${inHash}`;
        this.logger.debug(`${funcCallPrefix} START`);

        const assetEntity = await this.prisma.asset.findUnique({
            where: { inHash },
            include: {
                outToken: {
                    include: { collection: { include: { chain: true } } },
                },
            },
        });

        if (!assetEntity) {
            this.logger.debug(`${funcCallPrefix} tried to get a payload for inHash that doesn't exist.`);
            throw new UnprocessableEntityException("Doesn't exist.")
        }

        const outToken = assetEntity.outToken;

        if (assetEntity.oracleDoesSummon) {
            this.logger.debug(`${funcCallPrefix} tried to get a payload for outflow that is summoned by the oracle.`);
            throw new UnprocessableEntityException("No.")
        }

        if (assetEntity.outConfirmed === true) {
            this.logger.debug(`${funcCallPrefix} already confirmed according to database.`);
            return { pending: false, confirmed: true }
        }

        // pass chain id to skip the initial eth_chainId rpc call, we already know it from the db
        const outProvider = new JsonRpcProvider(outToken!.collection.chain.privateRpcUrl, outToken!.collection.chain.id);
        let contract: Contract = new Contract(outToken!.collection.chain.multiverseV3Address, MULTIVERSE_V3_ABI, outProvider);


        if (assetEntity.outPending === true) {
            const operationType = await contract.operationType(getSummonHash(assetEntity.inHash))
            const exists = operationType === BigInt("4")

            if (exists === false) {
                this.logger.debug(`${funcCallPrefix} hash doesn't exist in bridge.`);
                return { pending: true, confirmed: false };
            }

            const updateResult = await this.prisma.asset.updateMany({
                where: { inHash, outPending: true },
                data: { outPending: false },
            });
            if (updateResult.count === 1) {
                await this.prisma.asset.update({ where: { inHash }, data: { modifiedAt: new Date() } });
                this.logger.debug(`${funcCallPrefix} first time pending=false outConfirm.`);
                try {
                    const lookupResult = await lookupHashFromIndexer(outToken!.collection.chain, getSummonHash(assetEntity.inHash))
                    if (!!lookupResult) {
                        const transactionHash = lookupResult.transactionHash
                        const transactionTime = lookupResult.transactionTime
                        this.logger.debug(`${funcCallPrefix} filling in info from indexer transactionHash: ${transactionHash} transactionTime: ${transactionTime}`);

                        await this.prisma.asset.update({ where: { inHash }, data: { outTransactionHash: transactionHash, outTransactionTime: transactionTime } });
                    } else {
                        this.logger.debug(`${funcCallPrefix} not found in indexer.`);
                    }
                } catch (e) { }
            } else {
                this.logger.debug(`${funcCallPrefix} affected ${updateResult.count}, NOT doing extra stuff.`);
            }
            return { pending: false, confirmed: false }
        } else {
            if (!!assetEntity.outTransactionHash) {
                this.logger.debug(`${funcCallPrefix} asset has been confirmed by the portal contract once, and has a transaction hash from the indexer.`);
                const blockNumber = await outProvider.getBlockNumber()
                const receipt = await outProvider.getTransactionReceipt(assetEntity.outTransactionHash);
                if (!receipt) {
                    // The RPC node may not have the receipt yet (propagation lag / reorg / pruned node),
                    // even though the indexer already reported the transaction hash. Treat it as
                    // not-yet-confirmed and let a later poll retry instead of throwing.
                    this.logger.debug(`${funcCallPrefix} transaction receipt not yet available from RPC node.`);
                    return { pending: false, confirmed: false }
                }
                if (receipt.status === 0) {
                    this.logger.debug(`${funcCallPrefix} transaction failed.`);
                    await this.prisma.asset.update({ where: { inHash }, data: { outFailed: true } });
                    return { pending: false, confirmed: false }
                }
                const confirmedBlocks = blockNumber - receipt.blockNumber

                if (confirmedBlocks >= assetEntity.outConfirmationsRequired) {
                    this.logger.debug(`${funcCallPrefix} transaction CONFIRMED confirmedBlocks: ${confirmedBlocks}.`);
                    const updateResult = await this.prisma.asset.updateMany({
                        where: { inHash, outConfirmed: false },
                        data: { outConfirmed: true },
                    });
                    if (updateResult.count === 1) {
                        await this.prisma.asset.update({ where: { inHash }, data: { modifiedAt: new Date() } });
                        await this.prisma.outLog.create({ data: { inHash, createdAt: new Date() } });
                        this.logger.debug(`${funcCallPrefix} first time outConfirmed=true outConfirmed.`);
                    }
                    return { pending: false, confirmed: true }
                } else {
                    this.logger.debug(`${funcCallPrefix} transaction not yet confirmed by enough blocks, confirmedBlocks: ${confirmedBlocks}.`);
                    return { pending: false, confirmed: false }
                }

            } else {
                this.logger.debug(`${funcCallPrefix} asset has been confirmed by the portal contract once, but does not yet has a transaction hash from the indexer.`);
                return { pending: false, confirmed: false }
            }
        }
    }

    private getOrCreateLock(key: string) {
        if (!this.locks.has(key)) {
            this.locks.set(key, new Mutex());
        }
        return this.locks.get(key);
    }
}
