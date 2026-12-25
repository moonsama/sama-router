import { Body, Controller, HttpCode, Put } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CaptchaService } from "../captcha/captcha.service";
import { CreateNonceRequestDto, CreateNonceResponseDto } from "./dto/index.dto";
import { NonceService } from "./nonce.service";

@ApiTags('nonce')
@Controller('nonce')
export class NonceController {
    constructor(
        private readonly nonceService: NonceService,
        private readonly captchaService: CaptchaService,

    ) {

    }

    @Put('create-nonce')
    @HttpCode(200)
    @ApiOperation({ summary: 'Create nonce.' })
    @ApiOkResponse({
        description: 'CreateNonceResponseDto',
        type: CreateNonceResponseDto
    })
    async generateNonce(@Body() dto: CreateNonceRequestDto): Promise<CreateNonceResponseDto> {
        await this.captchaService.validateCaptcha(dto["g-recaptcha-response"]);
        return { nonce: await this.nonceService.createNonce(dto.account) }
    }
}