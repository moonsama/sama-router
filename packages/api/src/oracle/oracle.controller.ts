import { Body, Controller, Get, HttpCode, Param, Put } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { NONCE_MESSAGE_PREFIX, StringAssetType, TransactionStatus } from '../common/constants';
import type { Collection, Token } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { OracleChainConfigResponseDto, OracleConfigResponseDto, OracleInConfirmRequestDto, OracleInConfirmResponseDto, OracleInStartRequestDto, OracleInStartResponseDto, OracleOutConfirmRequestDto, OracleOutConfirmResponseDto, OracleOutStartRequestDto, OracleOutStartResponseDto, OracleRouteConfigResponseDto, TokenWithDecimalsDto, TransactionHistoryRequestDto, TransactionHistoryResponseDto, TransactionHistoryTransactionResponseDto } from './dto/index.dto';
import { OracleService } from './oracle.service';

function tokenEntityToDto(token: Token & { collection: Collection }): TokenWithDecimalsDto {
    return {
        chainId: token.chainId,
        assetType: token.collection.assetType as unknown as StringAssetType,
        address: token.collectionAddress,
        tokenId: token.tokenId,
        decimals: token.decimals,
    };
}

@ApiTags('oracle')
@Controller('oracle')
export class OracleController {
    constructor(
        private readonly prisma: PrismaService,
        private readonly oracleService: OracleService,
    ) {

    }

    @Get('config')
    @HttpCode(200)
    @ApiOperation({ summary: 'Get oracle configuration.' })
    @ApiOkResponse({
        description: 'Oracle Config',
        type: OracleConfigResponseDto
    })
    async config(): Promise<OracleConfigResponseDto> {
        let chains: OracleChainConfigResponseDto[] = []
        let routes: OracleRouteConfigResponseDto[] = []

        const chainEntities = await this.prisma.chain.findMany({ orderBy: { id: 'asc' } })

        for (const chainEntity of chainEntities) {
            chains.push({
                chainId: chainEntity.id,
                name: chainEntity.name,
                multiverseV3Address: chainEntity.multiverseV3Address,
                multiverseV3WarehouseAddress: chainEntity.multiverseV3WarehouseAddress,
                iconUrl: chainEntity.iconUrl,
                symbol: chainEntity.symbol,
                publicRpcUrls: chainEntity.publicRpcUrls,
                explorerUrl: chainEntity.explorerUrl,
                multicallAddress: chainEntity.multicallAddress,
                nativeTokenUsdValue: chainEntity.nativeTokenUsdValue?.toString() ?? null,
                currentGasPriceUpdatedAt: chainEntity.currentGasPriceUpdatedAt ? chainEntity.currentGasPriceUpdatedAt.getTime() : null,
                nativeTokenUsdValueUpdatedAt: chainEntity.nativeTokenUsdValueUpdatedAt ? chainEntity.nativeTokenUsdValueUpdatedAt.getTime() : null,
                currentGasPriceGwei: chainEntity.currentGasPriceGwei,
                blockTimeSeconds: chainEntity.blockTimeSeconds,
                confirmationsRequired: chainEntity.confirmationsRequired
            })
        }



        const routeEntities = await this.prisma.route.findMany({
            include: {
                inToken: { include: { collection: true } },
                outToken: { include: { collection: true } },
            }
        })
        for (const routeEntity of routeEntities) {
            routes.push({
                inToken: tokenEntityToDto(routeEntity.inToken),
                outToken: tokenEntityToDto(routeEntity.outToken),
            })
        }

        return { chains, routes, nonceMessagePrefix: NONCE_MESSAGE_PREFIX }
    }

    @Get('transaction-history/:account')
    @HttpCode(200)
    @ApiOperation({ summary: 'Transaction history.' })
    @ApiOkResponse({
        description: 'TransactionHistoryResponseDto',
        type: TransactionHistoryResponseDto
    })
    async transactionHistory(@Param() params: TransactionHistoryRequestDto): Promise<TransactionHistoryResponseDto> {
        const transactions: TransactionHistoryTransactionResponseDto[] = []
        const assetEntities = await this.prisma.asset.findMany({
            where: { account: params.account, inPending: false },
            include: {
                inToken: { include: { collection: { include: { chain: true } } } },
                outToken: { include: { collection: { include: { chain: true } } } },
            }
        })
        for (const assetEntity of assetEntities) {
            const transaction: TransactionHistoryTransactionResponseDto = {
                inHash: assetEntity.inHash,
                inToken: tokenEntityToDto(assetEntity.inToken),
                outToken: assetEntity.outToken ? tokenEntityToDto(assetEntity.outToken) : null,
                oracleDoesSummon: assetEntity.oracleDoesSummon,
                amount: assetEntity.amount,
                inPending: assetEntity.inPending, //will always be false just do so we have this type to merge w redux in frontend
                inConfirmed: assetEntity.inConfirmed,
                inConfirmationsRequired: assetEntity.inConfirmationsRequired,
                inConfirmedBlocks: assetEntity.inConfirmedBlocks,
                inFailed: assetEntity.inFailed,
                inTransactionHash: assetEntity.inTransactionHash,
                inTransactionTime: assetEntity.inTransactionTime ? assetEntity.inTransactionTime.getTime() : null,
                outPending: assetEntity.outPending,
                outConfirmationsRequired: assetEntity.outConfirmationsRequired,
                outConfirmedBlocks: assetEntity.outConfirmedBlocks,
                outConfirmed: assetEntity.outConfirmed,
                outOracleSummonTransactionStatus: assetEntity.outOracleSummonTransactionStatus as TransactionStatus,
                outFailed: assetEntity.outFailed,
                outTransactionHash: assetEntity.outTransactionHash,
                outTransactionTime: assetEntity.outTransactionTime ? assetEntity.outTransactionTime.getTime() : null,
                createdAt: assetEntity.createdAt.getTime()
            }
            transactions.push(transaction)
        }
        return { transactions }
    }

    @Put('in-start')
    @HttpCode(200)
    @ApiOperation({ summary: 'Start inflow.' })
    @ApiOkResponse({
        description: 'OracleInStartResponseDto',
        type: OracleInStartResponseDto
    })
    async inStart(@Body() dto: OracleInStartRequestDto): Promise<OracleInStartResponseDto> {
        return await this.oracleService.inStart(dto)
    }

    @Put('in-confirm')
    @HttpCode(200)
    @ApiOperation({ summary: 'Confirm inflow.' })
    @ApiOkResponse({
        description: 'OracleInConfirmResponseDto',
        type: OracleInConfirmResponseDto
    })
    async inConfirm(@Body() dto: OracleInConfirmRequestDto): Promise<OracleInConfirmResponseDto> {
        return await this.oracleService.inConfirm(dto.inHash)
    }

    @Put('out-start')
    @HttpCode(200)
    @ApiOperation({ summary: 'Start outflow.' })
    @ApiOkResponse({
        description: 'OracleInStartResponseDto',
        type: OracleInStartResponseDto
    })
    async outStart(@Body() dto: OracleOutStartRequestDto): Promise<OracleOutStartResponseDto> {
        return await this.oracleService.outStart(dto.inHash)
    }

    @Put('out-confirm')
    @HttpCode(200)
    @ApiOperation({ summary: 'Confirm outflow.' })
    @ApiOkResponse({
        description: 'Oracle Config',
        type: OracleInConfirmResponseDto
    })
    async outConfirm(@Body() dto: OracleOutConfirmRequestDto): Promise<OracleOutConfirmResponseDto> {
        return await this.oracleService.outConfirm(dto.inHash)
    }
}
