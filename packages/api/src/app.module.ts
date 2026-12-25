import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AwsKmsModule } from './aws-kms/aws-kms.module';
import { CaptchaModule } from './captcha/captcha.module';
import { loadAll } from './config/load';
import { envValidationSchema } from './config/schema';
import { CronModule } from './cron/cron.module';
import { NonceModule } from './nonce/nonce.module';
import { OracleModule } from './oracle/oracle.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath: ['.env', '.env.ci'],
      isGlobal: true,
      validationSchema: envValidationSchema(),
      load: [loadAll]
    }),
    AwsKmsModule,
    PrismaModule,
    OracleModule,
    CaptchaModule,
    CronModule,
    NonceModule
  ],
})
export class AppModule { }
