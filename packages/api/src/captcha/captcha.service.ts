import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
@Injectable()
export class CaptchaService {
    private logger: Logger;
    constructor(
        private configService: ConfigService,
    ) {
        this.logger = new Logger(this.constructor.name)
    }
    public async validateCaptcha(gRecaptchaResponse: string) {
        const recaptchaSecret = this.configService.get<string>('recaptcha.secret')

        if (recaptchaSecret === "6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe") {
            this.logger.warn(`validateCaptcha:: using test recaptcha secret! Don't use in production!`)
        }

        try {
            const url = new URL('https://www.google.com/recaptcha/api/siteverify');
            url.searchParams.set('secret', recaptchaSecret);
            url.searchParams.set('response', gRecaptchaResponse);
            const result = await fetch(url.toString(), { method: 'POST' });
            let data = (await result.json()) || {};

            //TO DO: check data.hostname
            if (data.success !== true) {
                this.logger.debug(`validateCaptcha:: captcha did verify success=false data: ${JSON.stringify(data)}`)
                throw new BadRequestException(`Invalid captcha`)
            }
        } catch (err) {
            this.logger.error(`validateCaptcha:: captcha did verify ${String(err)}`, err)
            throw new BadRequestException(`Invalid captcha`)
        }
    }
}
