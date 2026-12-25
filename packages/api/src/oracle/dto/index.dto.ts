import { } from "@nestjs/common";
import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMinSize, IsArray, IsBoolean, IsEnum, IsEthereumAddress, IsInt, IsLowercase, IsNotEmpty, IsNumber, IsPositive, IsString, Min, ValidateNested } from "class-validator";
import { StringAssetType, TransactionStatus } from "../../common/constants";

export class TokenDto {
    @ApiProperty({ description: 'Chain ID', nullable: false, example: 2199 })
    @IsNumber()
    @IsPositive()
    @IsInt()
    @IsNotEmpty()
    chainId: number

    @ApiProperty({ description: 'Token Type', nullable: false, enum: StringAssetType, example: StringAssetType.NATIVE })
    @IsEnum(StringAssetType)
    @IsNotEmpty()
    assetType: StringAssetType

    @ApiProperty({ description: 'Token Address', nullable: false, example: "0x123456789ABCDEF" })
    @IsEthereumAddress()
    @IsNotEmpty()
    @IsLowercase()
    address: string

    @ApiProperty({ description: 'Token Id', nullable: false, example: 0 })
    @IsNumber()
    @IsInt()
    @Min(0)
    @IsNotEmpty()
    tokenId: number
}

export class TokenWithDecimalsDto extends TokenDto {
    @ApiProperty({ description: 'Decimals', nullable: false, example: 18 })
    @IsNumber()
    @IsInt()
    @Min(0)
    @IsNotEmpty()
    decimals: number
}



// ---------------------------------------------------------- //
// TRANSACTION HISTORY
// ---------------------------------------------------------- //
export class TransactionHistoryRequestDto {
    @ApiProperty({ description: 'Wallet address', nullable: false })
    @IsEthereumAddress()
    @IsNotEmpty()
    @IsLowercase()
    account: string
}

export class TransactionHistoryTransactionResponseDto {
    @ApiProperty({ description: 'In hash', nullable: false })
    @IsLowercase()
    inHash: string

    @ApiProperty({ description: 'In Token', nullable: false })
    inToken: TokenWithDecimalsDto

    @ApiProperty({ description: 'Out Token', nullable: false })
    outToken: TokenWithDecimalsDto

    @ApiProperty({ description: 'Oracle does summon', nullable: false })
    @IsBoolean()
    oracleDoesSummon: boolean

    @ApiProperty({ description: 'Amount', nullable: false })
    @IsString()
    amount: string

    @ApiProperty({ description: 'pending in', nullable: false })
    inPending: boolean

    @ApiProperty({ description: 'confirmed in', nullable: false })
    inConfirmed: boolean

    @ApiProperty({ description: '# confirmations blocks required for inflow', nullable: false })
    inConfirmationsRequired: number

    @ApiProperty({ description: '# confirmed blocks for inflow', nullable: true })
    inConfirmedBlocks: number | null

    @ApiProperty({ description: 'failed in', nullable: false })
    inFailed: boolean

    @ApiProperty({ description: 'In transaction hash', nullable: true })
    inTransactionHash: string | null

    @ApiProperty({ description: 'In transaction time', nullable: true })
    inTransactionTime: number | null

    @ApiProperty({ description: 'pending out', nullable: false })
    outPending: boolean

    @ApiProperty({ description: 'out confirmed', nullable: false })
    outConfirmed: boolean

    @ApiProperty({ description: '# confirmations blocks required for outflow', nullable: false })
    outConfirmationsRequired: number

    @ApiProperty({ description: '# confirmed blocks for outflow', nullable: true })
    outConfirmedBlocks: number | null

    @ApiProperty({ description: 'out summon txn status', nullable: true, enum: TransactionStatus })
    outOracleSummonTransactionStatus: TransactionStatus

    @ApiProperty({ description: 'failed out', nullable: false })
    outFailed: boolean

    @ApiProperty({ description: 'Out transaction hash', nullable: true })
    outTransactionHash: string | null

    @ApiProperty({ description: 'In transaction time', nullable: true })
    outTransactionTime: number | null

    @ApiProperty({ description: 'created at ms since epoch', nullable: false })
    createdAt: number
}

export class TransactionHistoryResponseDto {
    @ApiProperty({ type: [TransactionHistoryTransactionResponseDto], description: "transactions" })
    @IsArray()
    @ValidateNested({ each: true })
    @ArrayMinSize(0)
    @Type(() => TransactionHistoryTransactionResponseDto)
    transactions: TransactionHistoryTransactionResponseDto[];
}




// ---------------------------------------------------------- //
// ORACLE CONFIG
// ---------------------------------------------------------- //
export class OracleChainConfigResponseDto {
    @ApiProperty({ description: 'Chain ID', nullable: false, example: 2199 })
    @IsNumber()
    @IsPositive()
    @IsInt()
    @IsNotEmpty()
    chainId: number

    @ApiProperty({ description: 'Chain Name', nullable: false })
    @IsString()
    @IsNotEmpty()
    name: string

    @ApiProperty({ description: 'Multiverse v3 contract address', nullable: false })
    @IsEthereumAddress()
    @IsNotEmpty()
    @IsLowercase()
    multiverseV3Address: string

    @ApiProperty({ description: 'Multiverse v3 warehouse address', nullable: false })
    @IsEthereumAddress()
    @IsNotEmpty()
    @IsLowercase()
    multiverseV3WarehouseAddress: string

    @ApiProperty()
    iconUrl: string;

    @ApiProperty()
    symbol: string;

    @ApiProperty({ isArray: true })
    publicRpcUrls: string[];

    @ApiProperty()
    explorerUrl: string;

    @ApiProperty({ description: 'Multicall address', nullable: true, type: String })
    multicallAddress: String | null;

    @ApiProperty({ description: 'Native token USD value', nullable: true })
    nativeTokenUsdValue: string | null;

    @ApiProperty({ description: 'Current gas price updated at (ms since epoch)', nullable: true })
    currentGasPriceUpdatedAt: number | null;

    @ApiProperty({ description: 'Native token USD value updated at (ms since epoch)', nullable: true })
    nativeTokenUsdValueUpdatedAt: number | null;

    @ApiProperty({ description: 'Current gas price in Gwei', nullable: true })
    currentGasPriceGwei: string | null;

    @ApiProperty({ description: 'Block time in seconds', nullable: false })
    blockTimeSeconds: number;

    @ApiProperty({ description: 'Number of confirmations required', nullable: false })
    confirmationsRequired: number;
}

export class OracleRouteConfigResponseDto {
    @ApiProperty({ description: 'In Token', nullable: false })
    inToken: TokenWithDecimalsDto

    @ApiProperty({ description: 'Out Token', nullable: false })
    outToken: TokenWithDecimalsDto
}

export class OracleConfigResponseDto {
    @ApiProperty({ type: [OracleChainConfigResponseDto], description: "chains" })
    @IsArray()
    @ValidateNested({ each: true })
    @ArrayMinSize(0)
    @Type(() => OracleChainConfigResponseDto)
    chains: OracleChainConfigResponseDto[];

    @ApiProperty({ type: [OracleRouteConfigResponseDto], description: "routes" })
    @IsArray()
    @ValidateNested({ each: true })
    @ArrayMinSize(0)
    @Type(() => OracleRouteConfigResponseDto)
    routes: OracleRouteConfigResponseDto[];

    @ApiProperty({ description: "nonce message prefix" })
    @IsString()
    nonceMessagePrefix: string;
}


// ---------------------------------------------------------- //
// IN START
// ---------------------------------------------------------- //
export class OracleInStartRequestDto {
    @ApiProperty({ description: 'In Token', nullable: false })
    @IsNotEmpty()
    inToken: TokenDto

    @ApiProperty({ description: 'Out Token', nullable: false })
    @IsNotEmpty()
    outToken: TokenDto

    @ApiProperty({ description: 'Amount in wei', nullable: false })
    @IsNotEmpty()
    @IsString()
    amount: string

    @ApiProperty({ description: 'Wallet', nullable: false })
    @IsNotEmpty()
    @IsString()
    @IsLowercase()
    @IsEthereumAddress()
    account: string

    @ApiProperty({ description: 'Wallet signed message', nullable: false })
    @IsNotEmpty()
    @IsString()
    signedMessage: string
}

export class OracleInStartResponseDto {
    @ApiProperty({ description: 'In Hash', nullable: false })
    @IsNotEmpty()
    @IsString()
    @IsLowercase()
    inHash: string

    @ApiProperty({ description: 'In Payload', nullable: false })
    @IsNotEmpty()
    @IsString()
    payload: string

    @ApiProperty({ description: 'In Signature', nullable: false })
    @IsNotEmpty()
    @IsString()
    signature: string

    @ApiProperty({ description: 'In Confirmations Required', nullable: false })
    @IsNotEmpty()
    @IsNumber()
    inConfirmationsRequired: number

    @ApiProperty({ description: 'In Confirmations Required', nullable: false })
    @IsNotEmpty()
    @IsNumber()
    outConfirmationsRequired: number

    @ApiProperty({ description: 'Oracle does summon', nullable: false })
    @IsNotEmpty()
    @IsBoolean()
    oracleDoesSummon: boolean
}


// ---------------------------------------------------------- //
// IN CONFIRM
// ---------------------------------------------------------- //
export class OracleInConfirmRequestDto {
    @ApiProperty({ description: 'In Hash', nullable: false })
    @IsNotEmpty()
    @IsString()
    inHash: string
}

export class OracleInConfirmResponseDto {
    @ApiProperty({ description: 'inflow pending', nullable: false })
    @IsNotEmpty()
    @IsBoolean()
    pending: boolean

    @ApiProperty({ description: 'inflow confirmed', nullable: false })
    @IsNotEmpty()
    @IsBoolean()
    confirmed: boolean
}


// ---------------------------------------------------------- //
// OUT START
// ---------------------------------------------------------- //
export class OracleOutStartRequestDto {
    @ApiProperty({ description: 'In Hash', nullable: false })
    @IsNotEmpty()
    @IsString()
    @IsLowercase()
    inHash: string
}

export class OracleOutStartResponseDto {
    @ApiProperty({ description: 'In Hash', nullable: false })
    @IsNotEmpty()
    @IsString()
    @IsLowercase()
    inHash: string

    @ApiProperty({ description: 'Out Payload', nullable: false })
    @IsNotEmpty()
    @IsString()
    payload: string

    @ApiProperty({ description: 'Out Payload', nullable: false })
    @IsNotEmpty()
    @IsString()
    signature: string
}


// ---------------------------------------------------------- //
// OUT CONFIRM
// ---------------------------------------------------------- //
export class OracleOutConfirmRequestDto {
    @ApiProperty({ description: 'In Hash', nullable: false })
    @IsNotEmpty()
    @IsString()
    @IsLowercase()
    inHash: string
}

export class OracleOutConfirmResponseDto {
    @ApiProperty({ description: 'outflow pending', nullable: false })
    @IsNotEmpty()
    @IsBoolean()
    pending: boolean

    @ApiProperty({ description: 'outflow confirmed', nullable: false })
    @IsNotEmpty()
    @IsBoolean()
    confirmed: boolean
}
