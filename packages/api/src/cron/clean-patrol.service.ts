import { Injectable, Logger } from "@nestjs/common";
import { Interval } from "@nestjs/schedule";
import { makeid } from "../common/helper";
import { OracleService } from "../oracle/oracle.service";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class CleanPatrolService {
    private logger: Logger
    private isRunning = false
    private disabled = false
    constructor(
        private prisma: PrismaService,
        private oracleService: OracleService
    ) {
        this.logger = new Logger(this.constructor.name)
    }

    @Interval(1000 * 60 * 60)
    async handleCleanPatrol() {
        if (this.disabled) {
            return
        }
        const funcCallPrefix = `[${makeid(5)}] handleCleanPatrol::`
        if (this.isRunning) {
            this.logger.debug(`${funcCallPrefix} Previous job is still running. Skipping...`);
            return;
        }
        this.isRunning = true;

        try {
            const assets = await this.prisma.asset.findMany({
                where: {
                    inPending: true,
                    inExpiration: { lt: new Date(new Date().getTime() - 10 * 60000) },
                },
                include: {
                    inToken: { include: { collection: { include: { chain: true } } } },
                    outToken: { include: { collection: { include: { chain: true } } } },
                }
            })

            this.logger.debug(`${funcCallPrefix} found ${assets.length} assets to check`);

            for (const asset of assets) {
                this.logger.debug(`${funcCallPrefix} asset inHash: ${asset.inHash}`);

                try {
                    if (asset.inPending && asset.inExpiration < new Date(new Date().getTime() - 10 * 60000)) {
                        this.logger.debug(`${funcCallPrefix} asset inHash: ${asset.inHash} confirming inflow...`)
                        const result = await this.oracleService.inConfirm(asset.inHash)
                        if (result.pending) {
                            this.logger.debug(`${funcCallPrefix} inHash: ${asset.inHash}. Asset couldn't be confirmed in, removing.`);
                            //use delete to make sure make sure expiration time or pending in didn't change in the time between starting cron job and now
                            const deleteResult = await this.prisma.asset.deleteMany({ where: { inHash: asset.inHash, inPending: true, outPending: false } })
                            this.logger.debug(`${funcCallPrefix} inHash: ${asset.inHash}. Delete result: ${deleteResult.count}`);
                            if (deleteResult?.count === 1) {
                                this.logger.debug(`${funcCallPrefix} inHash: ${asset.inHash}. Successfully deleted.`);
                            } else {
                                this.logger.debug(`${funcCallPrefix} inHash: ${asset.inHash}. Row must've changed so asset was not deleted.`);
                            }
                        }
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