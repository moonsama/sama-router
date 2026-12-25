import { Injectable, Logger } from "@nestjs/common";
import { Interval } from "@nestjs/schedule";
import { makeid } from "../common/helper";
import { lookupHashFromIndexer } from "../common/utils";
import { OracleService } from "../oracle/oracle.service";
import { getSummonHash } from "../oracle/oracle.utils";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class ConfirmPatrolService {
    private logger: Logger
    private isRunning = false
    private disabled = false
    constructor(
        private prisma: PrismaService,
        private oracleService: OracleService
    ) {
        this.logger = new Logger(this.constructor.name)
    }

    @Interval(1000 * 60)
    async handleConfirmPatrol() {
        if (this.disabled) {
            return
        }
        const funcCallPrefix = `[${makeid(5)}] handleConfirmPatrol::`
        if (this.isRunning) {
            this.logger.debug(`${funcCallPrefix} Previous job is still running. Skipping...`);
            return;
        }
        this.isRunning = true;

        try {
            const assets = await this.prisma.asset.findMany({
                where: {
                    OR: [
                        { inPending: true, inExpiration: { gte: new Date() } },
                        { outPending: true, outExpiration: { gte: new Date() }, oracleDoesSummon: false },
                        { inConfirmed: false, inPending: false, inFailed: false },
                        { outConfirmed: false, outPending: false, outFailed: false, inConfirmed: true, outExpiration: { not: null } },
                        { inConfirmed: false, inTransactionHash: null },
                        { outConfirmed: true, outTransactionHash: null, oracleDoesSummon: false },
                    ],
                },
                include: {
                    inToken: { include: { collection: { include: { chain: true } } } },
                    outToken: { include: { collection: { include: { chain: true } } } },
                }
            })

            if (assets.length === 0) {
                this.isRunning = false;
                return;
            }

            this.logger.debug(`${funcCallPrefix} found ${assets.length} assets to check`);

            for (const asset of assets) {
                this.logger.debug(`${funcCallPrefix} asset inHash: ${asset.inHash}`);

                try {
                    //lookup transaction hashes from indexers before calling inConfirm and outConfirm, because they depend on hashes, only attempt lookup on their own once
                    if (!asset.inFailed && !asset.inPending && !asset.inConfirmed && asset.inTransactionHash === null) {
                        this.logger.debug(`${funcCallPrefix} asset inHash: ${asset.inHash} looking up inflow in indexer...`)
                        try {
                            const lookupResult = await lookupHashFromIndexer(asset.inToken.collection.chain, asset.inHash)
                            if (!!lookupResult) {
                                const transactionHash = lookupResult.transactionHash
                                const transactionTime = lookupResult.transactionTime
                                this.logger.debug(`${funcCallPrefix} filling in info from indexer transactionHash: ${transactionHash} transactionTime: ${transactionTime}`);

                                await this.prisma.asset.update({ where: { inHash: asset.inHash }, data: { inTransactionHash: transactionHash, inTransactionTime: transactionTime } });
                            } else {
                                this.logger.debug(`${funcCallPrefix} not found in indexer.`);
                            }
                        } catch (e) { }
                    }

                    if (!asset.outFailed && !asset.outPending && !asset.outConfirmed && asset.outTransactionHash === null && !asset.oracleDoesSummon && asset.outExpiration !== null) {
                        this.logger.debug(`${funcCallPrefix} asset inHash: ${asset.inHash} looking up outflow in indexer...`)
                        try {
                            const lookupResult = await lookupHashFromIndexer(asset.outToken!.collection.chain, getSummonHash(asset.inHash))
                            if (!!lookupResult) {
                                const transactionHash = lookupResult.transactionHash
                                const transactionTime = lookupResult.transactionTime
                                this.logger.debug(`${funcCallPrefix} filling in info from indexer transactionHash: ${transactionHash} transactionTime: ${transactionTime}`);

                                await this.prisma.asset.update({ where: { inHash: asset.inHash }, data: { outTransactionHash: transactionHash, outTransactionTime: transactionTime } });
                            } else {
                                this.logger.debug(`${funcCallPrefix} not found in indexer.`);
                            }
                        } catch (e) { }
                    }

                    if (!asset.inFailed && (asset.inPending || !asset.inConfirmed) && asset.inExpiration >= new Date()) {
                        this.logger.debug(`${funcCallPrefix} asset inHash: ${asset.inHash} confirming inflow...`)
                        const result = await this.oracleService.inConfirm(asset.inHash)
                        this.logger.debug(`${funcCallPrefix} inHash: ${asset.inHash}, successful in? ${result?.confirmed}`);
                    }

                    if (!asset.outFailed && asset.outPending && asset.outExpiration >= new Date()) {
                        this.logger.debug(`${funcCallPrefix} asset inHash: ${asset.inHash} confirming outflow...`)
                        const result = await this.oracleService.outConfirm(asset.inHash)
                        this.logger.debug(`${funcCallPrefix} inHash: ${asset.inHash}, successful out? ${result?.confirmed}`);
                    }

                    if (!asset.inFailed && !asset.inPending && !asset.inConfirmed && !!asset.inTransactionHash) {
                        this.logger.debug(`${funcCallPrefix} asset inHash: ${asset.inHash} confirming inflow...`)
                        const result = await this.oracleService.inConfirm(asset.inHash)
                        this.logger.debug(`${funcCallPrefix} inHash: ${asset.inHash}, successful in? ${result?.confirmed}`);
                    }

                    if (!asset.outFailed && asset.inConfirmed && !asset.outPending && !asset.outConfirmed && !asset.oracleDoesSummon && !!asset.outTransactionHash && asset.outExpiration !== null) {
                        this.logger.debug(`${funcCallPrefix} asset inHash: ${asset.inHash} confirming outflow...`)
                        const result = await this.oracleService.outConfirm(asset.inHash)
                        this.logger.debug(`${funcCallPrefix} inHash: ${asset.inHash}, successful out? ${result?.confirmed}`);
                    }



                } catch (e) {
                    this.logger.debug(`${funcCallPrefix} asset inHash: ${asset.inHash} something threw ${e}`)
                }
            }

        } catch (error) {
            this.logger.error(`${funcCallPrefix} unsuccessful task ${error}`, error);
        }
        this.isRunning = false;
    }
}