import { KMSClient } from "@aws-sdk/client-kms";
import { Contract, encodeBytes32String, JsonRpcProvider, verifyMessage, Wallet } from "ethers";
import { AwsKmsSigner } from "../src/aws-kms/AwsKmsSigner";
import { MULTIVERSE_V3_ABI } from "../src/common/abi/MultiverseV3";
import { TransactionStatus } from "../src/common/constants";
import { lookupHashFromIndexer } from "../src/common/utils";
import { getSummonHash } from "../src/oracle/oracle.utils";
import { getPrismaClient } from "./common";

const DRY_RUN = false;
// When true, IN_PROGRESS rows are inspected on-chain instead of skipped.
// If the summon already landed on-chain, the row is reconciled. Otherwise
// it's treated as a stalled attempt and re-ejected. Only set true when no
// live API worker is running against the same DB/wallet, otherwise you risk
// a duplicate tx racing the live worker's pending one.
const RECOVER_IN_PROGRESS = false;
const EXOSAMA_CHAIN_ID = 2109;

const isEnvSet = (k: string) => !!process.env[k] && process.env[k]!.trim().length > 0;

async function buildSigner(): Promise<Wallet | AwsKmsSigner> {
    if (isEnvSet("EVM_PRIVATE_KEY_OVERRIDE")) {
        console.log("Signer mode: EVM_PRIVATE_KEY_OVERRIDE (local wallet)");
        return new Wallet(process.env.EVM_PRIVATE_KEY_OVERRIDE!);
    }
    if (!isEnvSet("AWS_KMS_KEY_ID")) {
        throw new Error("Need EVM_PRIVATE_KEY_OVERRIDE or AWS_KMS_KEY_ID in .env");
    }
    const kmsKeyId = process.env.AWS_KMS_KEY_ID!;
    const region = isEnvSet("AWS_DEFAULT_REGION") ? process.env.AWS_DEFAULT_REGION! : null;
    const accessKeyId = isEnvSet("AWS_ACCESS_KEY_ID") ? process.env.AWS_ACCESS_KEY_ID! : null;
    const secretAccessKey = isEnvSet("AWS_SECRET_ACCESS_KEY") ? process.env.AWS_SECRET_ACCESS_KEY! : null;

    let kmsClient: KMSClient;
    if (accessKeyId && secretAccessKey && region) {
        console.log("Signer mode: AWS KMS with explicit credentials");
        kmsClient = new KMSClient({ region, credentials: { accessKeyId, secretAccessKey } });
    } else {
        console.log("Signer mode: AWS KMS with IAM role");
        kmsClient = new KMSClient();
    }
    const signer = new AwsKmsSigner(kmsClient, kmsKeyId);

    // Mirror aws-kms.service.ts:74-82 — validate the signer round-trips before using it
    const address = await signer.getAddress();
    const testMessage = "KMS Signer Validation";
    const signature = await signer.signMessage(testMessage);
    const recovered = verifyMessage(testMessage, signature);
    if (recovered.toLowerCase() !== address.toLowerCase()) {
        throw new Error("KMS signer validation failed - signature mismatch");
    }
    return signer;
}

async function main() {
    const prisma = getPrismaClient();

    const oracleSigner = await buildSigner();
    console.log(`Oracle signer: ${await oracleSigner.getAddress()}`);
    console.log(`DRY_RUN: ${DRY_RUN}`);
    console.log("----------------------------------");

    const candidates = await prisma.asset.findMany({
        where: {
            inConfirmed: true,
            inFailed: false,
            outConfirmed: false,
            outFailed: false,
        },
        include: {
            inToken: { include: { collection: { include: { chain: true } } } },
            outToken: { include: { collection: { include: { chain: true } } } },
        },
        orderBy: { createdAt: "asc" },
    });

    console.log(`Found ${candidates.length} candidate(s) with inConfirmed=true, outConfirmed=false, neither failed`);
    console.log("----------------------------------");

    const providerCache = new Map<number, JsonRpcProvider>();
    const getProvider = (chainId: number, rpcUrl: string) => {
        let p = providerCache.get(chainId);
        if (!p) {
            p = new JsonRpcProvider(rpcUrl, chainId);
            providerCache.set(chainId, p);
        }
        return p;
    };

    let ejected = 0;
    let alreadyDone = 0;
    let skipped = 0;
    let failed = 0;

    for (let i = 0; i < candidates.length; i++) {
        const asset = candidates[i];
        const tag = `#${i + 1} inHash=${asset.inHash}`;
        const outChain = asset.outToken?.collection.chain;

        if (!outChain) {
            console.log(`${tag} SKIP: missing outToken/chain`);
            skipped++;
            continue;
        }

        if (!outChain.enabled) {
            console.log(`${tag} SKIP: out chain ${outChain.id} (${outChain.name}) is disabled`);
            skipped++;
            continue;
        }

        const isInProgress = asset.outOracleSummonTransactionStatus === TransactionStatus.IN_PROGRESS;
        if (isInProgress && !RECOVER_IN_PROGRESS) {
            console.log(`${tag} SKIP: outOracleSummonTransactionStatus=IN_PROGRESS (set RECOVER_IN_PROGRESS=true to recover)`);
            skipped++;
            continue;
        }

        const summonHash = getSummonHash(asset.inHash);
        const summonAddress = asset.outToken!.collection.summonAddress;
        const provider = getProvider(outChain.id, outChain.privateRpcUrl!);
        const readContract = new Contract(outChain.multiverseV3Address, MULTIVERSE_V3_ABI, provider);

        const onChainOp: bigint = await readContract.operationType(summonHash);
        if (isInProgress && onChainOp !== 4n) {
            console.log(`${tag} RECOVER: IN_PROGRESS row, on-chain summon NOT found — re-ejecting (live worker, if any, may race)`);
        }
        if (onChainOp === 4n) {
            console.log(`${tag} ALREADY ON-CHAIN: summon exists on chain ${outChain.id}, finalizing DB to match outConfirm path`);
            alreadyDone++;
            if (!DRY_RUN) {
                // Mirror oracle.service.ts outConfirm success path (lines 580-624):
                // fill outTransactionHash from indexer, then guarded updateMany +
                // modifiedAt + status + outLog.
                if (!asset.outTransactionHash) {
                    try {
                        const lookupResult = await lookupHashFromIndexer(outChain, summonHash);
                        if (lookupResult) {
                            console.log(`${tag} indexer fill: tx=${lookupResult.transactionHash} time=${lookupResult.transactionTime.toISOString()}`);
                            await prisma.asset.update({
                                where: { inHash: asset.inHash },
                                data: {
                                    outTransactionHash: lookupResult.transactionHash,
                                    outTransactionTime: lookupResult.transactionTime,
                                },
                            });
                        } else {
                            console.log(`${tag} indexer lookup: not found`);
                        }
                    } catch (e) {
                        console.log(`${tag} indexer lookup error: ${(e as Error).message}`);
                    }
                }

                // outPending: false clears the user-signed pending flag for routes
                // where the user broadcast summonSig() and it eventually landed but
                // DB was never reconciled. Harmless for oracle-summoned rows.
                const updateResult = await prisma.asset.updateMany({
                    where: { inHash: asset.inHash, outConfirmed: false },
                    data: { outConfirmed: true, outPending: false },
                });
                if (updateResult.count === 1) {
                    await prisma.asset.update({
                        where: { inHash: asset.inHash },
                        data: {
                            modifiedAt: new Date(),
                            outOracleSummonTransactionStatus: TransactionStatus.SUCCESS,
                        },
                    });
                    await prisma.outLog.create({ data: { inHash: asset.inHash, createdAt: new Date() } });
                }
            }
            continue;
        }

        console.log(
            `${tag} EJECT: account=${asset.account} outChain=${outChain.id} ` +
            `oracleDoesSummon=${asset.oracleDoesSummon} outPending=${asset.outPending} ` +
            `status=${asset.outOracleSummonTransactionStatus} ` +
            `summonAddress=${summonAddress} outTokenId=${asset.outTokenId} amount=${asset.amount}`
        );

        if (DRY_RUN) {
            // Simulate via eth_call so we know whether a real summon would revert.
            const overrides =
                outChain.id === EXOSAMA_CHAIN_ID
                    ? { gasPrice: "1000000000", gasLimit: "7000000" }
                    : {};
            const simContract = new Contract(
                outChain.multiverseV3Address,
                MULTIVERSE_V3_ABI,
                oracleSigner.connect(provider),
            );
            try {
                await simContract.summon.staticCall(
                    summonHash,
                    asset.account,
                    summonAddress,
                    [asset.outTokenId],
                    [asset.amount],
                    encodeBytes32String(""),
                    overrides,
                );
                console.log(`${tag} SIMULATE OK: summon would succeed`);
                ejected++;
            } catch (e) {
                console.log(`${tag} SIMULATE REVERT: ${(e as Error).message}`);
                failed++;
            }
            continue;
        }

        // Re-fetch the latest row and precondition check BEFORE any DB mutation. Anything
        // that fails precondition check leaves DB untouched, so skipping never pollutes.
        const checkAssetEntity = await prisma.asset.findUnique({
            where: { inHash: asset.inHash },
            include: {
                inToken: { include: { collection: { include: { chain: true } } } },
                outToken: { include: { collection: { include: { chain: true } } } },
            },
        });

        if (!checkAssetEntity) {
            console.log(`${tag} SKIP: asset disappeared between query and processing`);
            skipped++;
            continue;
        }

        const checkOutToken = checkAssetEntity.outToken;
        if (checkOutToken?.collection.chain.enabled !== true) {
            console.log(`${tag} SKIP: out chain became disabled mid-eject`);
            skipped++;
            continue;
        }

        // Lenient precondition check: rescues BOTH oracle-summoned hangs (outPending=false,
        // oracleDoesSummon=true) and user-signed hangs (outPending=true,
        // oracleDoesSummon=false). The contract's summon() works for both because
        // it gates on ORACLE_ROLE, not on the route type.
        if (
            checkAssetEntity.inPending === true ||
            checkAssetEntity.inConfirmed === false ||
            checkAssetEntity.inFailed === true ||
            checkAssetEntity.outConfirmed === true ||
            checkAssetEntity.outFailed === true
        ) {
            console.log(
                `${tag} SKIP: precondition check failed inPending=${checkAssetEntity.inPending} ` +
                `inConfirmed=${checkAssetEntity.inConfirmed} inFailed=${checkAssetEntity.inFailed} ` +
                `outConfirmed=${checkAssetEntity.outConfirmed} outFailed=${checkAssetEntity.outFailed}`
            );
            skipped++;
            continue;
        }

        // Atomic lock: claim the row by flipping status -> QUEUED via an updateMany
        // guard. Accepts null (fresh), QUEUED (recover from a prior aborted run),
        // and ERROR (retry prior failure). If count===0 someone else holds it.
        const lockResult = await prisma.asset.updateMany({
            where: {
                inHash: asset.inHash,
                outConfirmed: false,
                outFailed: false,
                OR: [
                    { outOracleSummonTransactionStatus: null },
                    { outOracleSummonTransactionStatus: TransactionStatus.QUEUED },
                    { outOracleSummonTransactionStatus: TransactionStatus.ERROR },
                ],
            },
            data: {
                outOracleSummonTransactionStatus: TransactionStatus.QUEUED,
                modifiedAt: new Date(),
            },
        });
        if (lockResult.count === 0) {
            console.log(`${tag} SKIP: could not claim lock (status changed mid-flight)`);
            skipped++;
            continue;
        }

        const d: any = encodeBytes32String("");
        const summonHashFinal = getSummonHash(checkAssetEntity.inHash);
        const overrides =
            outChain.id === EXOSAMA_CHAIN_ID
                ? { gasPrice: "1000000000", gasLimit: "7000000" }
                : {};
        const writeContract = new Contract(
            checkOutToken!.collection.chain.multiverseV3Address,
            MULTIVERSE_V3_ABI,
            oracleSigner.connect(provider),
        );

        // Race re-check: operationType may have flipped to 4 between the earlier
        // check (line 124) and now — e.g. the user's own summonSig() landed in
        // the race window. If so, reconcile and skip the broadcast.
        const raceCheckOp: bigint = await readContract.operationType(summonHashFinal);
        if (raceCheckOp === 4n) {
            console.log(`${tag} RACE: summon landed on-chain after candidate fetch — reconciling instead of broadcasting`);
            if (!asset.outTransactionHash) {
                try {
                    const lookupResult = await lookupHashFromIndexer(outChain, summonHashFinal);
                    if (lookupResult) {
                        console.log(`${tag} indexer fill: tx=${lookupResult.transactionHash} time=${lookupResult.transactionTime.toISOString()}`);
                        await prisma.asset.update({
                            where: { inHash: asset.inHash },
                            data: {
                                outTransactionHash: lookupResult.transactionHash,
                                outTransactionTime: lookupResult.transactionTime,
                            },
                        });
                    } else {
                        console.log(`${tag} indexer lookup: not found (will fill on next run)`);
                    }
                } catch (e) {
                    console.log(`${tag} indexer lookup error: ${(e as Error).message}`);
                }
            }
            const reconcileResult = await prisma.asset.updateMany({
                where: { inHash: asset.inHash, outConfirmed: false },
                data: { outConfirmed: true, outPending: false },
            });
            if (reconcileResult.count === 1) {
                await prisma.asset.update({
                    where: { inHash: asset.inHash },
                    data: {
                        modifiedAt: new Date(),
                        outOracleSummonTransactionStatus: TransactionStatus.SUCCESS,
                    },
                });
                await prisma.outLog.create({ data: { inHash: asset.inHash, createdAt: new Date() } });
            }
            alreadyDone++;
            continue;
        }

        // Pre-flight via staticCall: simulates summon() on the live node. Any
        // revert (stale params, missing role, malformed args) surfaces here
        // BEFORE we waste gas on a guaranteed-fail broadcast.
        try {
            await writeContract.summon.staticCall(
                summonHashFinal,
                checkAssetEntity.account,
                checkOutToken!.collection.summonAddress,
                [checkAssetEntity.outTokenId],
                [checkAssetEntity.amount],
                d,
                overrides,
            );
        } catch (preflightError) {
            await prisma.asset.update({
                where: { inHash: asset.inHash },
                data: {
                    outOracleSummonTransactionStatus: TransactionStatus.ERROR,
                    modifiedAt: new Date(),
                },
            });
            console.log(`${tag} PREFLIGHT REVERT: ${(preflightError as Error).message} — not broadcasting`);
            failed++;
            continue;
        }

        let receipt;
        try {
            await prisma.asset.update({
                where: { inHash: asset.inHash },
                data: {
                    outOracleSummonTransactionStatus: TransactionStatus.IN_PROGRESS,
                    modifiedAt: new Date(),
                },
            });

            console.log(
                `${tag} summon args: summonHash=${summonHashFinal} account=${checkAssetEntity.account} ` +
                `summonAddress=${checkOutToken!.collection.summonAddress} outTokenId=${checkAssetEntity.outTokenId} ` +
                `amount=${checkAssetEntity.amount} d=${d}`
            );

            receipt = await (await writeContract.summon(
                summonHashFinal,
                checkAssetEntity.account,
                checkOutToken!.collection.summonAddress,
                [checkAssetEntity.outTokenId],
                [checkAssetEntity.amount],
                d,
                overrides,
            )).wait();

            // outPending: false clears the user-signed pending flag (no-op for
            // oracle-summoned rows where outPending was already false).
            await prisma.asset.update({
                where: { inHash: asset.inHash },
                data: {
                    outOracleSummonTransactionStatus: TransactionStatus.SUCCESS,
                    outTransactionHash: receipt.hash,
                    outTransactionTime: new Date(),
                    modifiedAt: new Date(),
                    outConfirmed: true,
                    outPending: false,
                },
            });
            await prisma.outLog.create({ data: { inHash: asset.inHash, createdAt: new Date() } });

            console.log(`${tag} OK: tx=${receipt.hash}`);
            ejected++;
        } catch (e) {
            // Mirror oracle.service.ts:416 — ERROR + modifiedAt
            await prisma.asset.update({
                where: { inHash: asset.inHash },
                data: {
                    outOracleSummonTransactionStatus: TransactionStatus.ERROR,
                    modifiedAt: new Date(),
                },
            });
            console.log(`${tag} FAIL: ${(e as Error).message}`);
            failed++;
        }
    }

    console.log("----------------------------------");
    console.log(`Summary: ejected=${ejected} alreadyDone=${alreadyDone} skipped=${skipped} failed=${failed}`);
    if (DRY_RUN) {
        console.log("DRY_RUN was true — no transactions were sent. Flip DRY_RUN=false in the script to execute.");
    }

    await prisma.$disconnect();
}

main().catch(async (e) => {
    console.error(e);
    process.exit(1);
});
