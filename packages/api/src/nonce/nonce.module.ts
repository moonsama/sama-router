import { Module } from '@nestjs/common';
import { CaptchaModule } from '../captcha/captcha.module';
import { PrismaModule } from '../prisma/prisma.module';
import { NonceController } from './nonce.controller';
import { NonceService } from './nonce.service';

@Module({
  imports: [
    CaptchaModule,
    PrismaModule,
  ],
  controllers: [NonceController],
  providers: [NonceService],
  exports: [NonceService]
})
export class NonceModule { }
