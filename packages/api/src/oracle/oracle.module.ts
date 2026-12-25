import { Module } from '@nestjs/common';
import { CaptchaModule } from '../captcha/captcha.module';
import { NonceModule } from '../nonce/nonce.module';
import { PrismaModule } from '../prisma/prisma.module';
import { OracleController } from './oracle.controller';
import { OracleService } from './oracle.service';

@Module({
    imports: [
        NonceModule,
        CaptchaModule,
        PrismaModule,
    ],
    controllers: [OracleController],
    providers: [OracleService],
    exports: [OracleService]
})
export class OracleModule { }
