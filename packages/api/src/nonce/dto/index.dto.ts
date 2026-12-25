import { ApiProperty } from "@nestjs/swagger"
import { IsEthereumAddress, IsNotEmpty, IsLowercase, IsString, IsBoolean } from "class-validator"
import { TokenWithDecimalsDto } from "../../oracle/dto/index.dto"

export class CreateNonceRequestDto {
    @ApiProperty({ description: 'Wallet address', nullable: false })
    @IsEthereumAddress()
    @IsNotEmpty()
    @IsLowercase()
    @IsString()
    account: string

    @ApiProperty({ description: 'g-recaptcha-response', nullable: false })
    @IsNotEmpty()
    @IsString()
    "g-recaptcha-response": string
}

export class CreateNonceResponseDto {
    @ApiProperty({ description: 'Nonce', nullable: false })
    @IsNotEmpty()
    @IsString()
    nonce: string
}
