import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { OracleModule } from "../oracle/oracle.module";
import { CleanPatrolService } from "./clean-patrol.service";
import { ConfirmPatrolService } from "./confirm-patrol.service";
import { GasPriceUpdateService } from "./gas-price-update.service";

@Module({
    imports: [
        OracleModule,
        ScheduleModule.forRoot(),
    ],
    providers: [ConfirmPatrolService, CleanPatrolService, GasPriceUpdateService],
    exports: [ConfirmPatrolService, CleanPatrolService, GasPriceUpdateService],
    controllers: []
})
export class CronModule { }