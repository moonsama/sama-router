import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { JsonRpcProvider } from 'ethers';
import { makeid } from '../common/helper';
import type { Chain } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

interface CoinGeckoResponse {
    [key: string]: {
        usd: number;
    };
}

@Injectable()
export class GasPriceUpdateService {
    private readonly logger = new Logger(GasPriceUpdateService.name);
    private isRunning = false;
    private disabled = false;

    constructor(
        private readonly prisma: PrismaService,
    ) { }

    @Cron(CronExpression.EVERY_HOUR)
    async updateGasPricesAndTokenValues() {
        if (this.disabled) {
            return;
        }
        const funcCallPrefix = `[${makeid(5)}] updateGasPricesAndTokenValues::`;
        if (this.isRunning) {
            this.logger.debug(`${funcCallPrefix} Previous job is still running. Skipping...`);
            return;
        }
        this.isRunning = true;

        try {
            this.logger.debug(`${funcCallPrefix} START`);

            // Get all enabled chains
            const chains = await this.prisma.chain.findMany({
                where: { enabled: true }
            });

            this.logger.debug(`${funcCallPrefix} found ${chains.length} enabled chains to update`);

            // Update gas prices
            await this.updateGasPrices(chains, funcCallPrefix);

            // Update native token USD values individually
            await this.updateNativeTokenUsdValues(chains, funcCallPrefix);

            this.logger.debug(`${funcCallPrefix} COMPLETED successfully`);
        } catch (error) {
            this.logger.error(`${funcCallPrefix} ERROR:`, error);
        } finally {
            this.isRunning = false;
        }
    }

    private async updateGasPrices(chains: Chain[], funcCallPrefix: string) {
        this.logger.debug(`${funcCallPrefix} Updating gas prices for ${chains.length} chains`);

        for (const chain of chains) {
            try {
                if (!chain.privateRpcUrl) {
                    this.logger.warn(`${funcCallPrefix} No RPC URL configured for chain ${chain.id} (${chain.name})`);
                    continue;
                }
                // pass chain id to skip the initial eth_chainId rpc call, we already know it from the db
                const provider = new JsonRpcProvider(chain.privateRpcUrl, chain.id);
                const feeData = await provider.getFeeData();

                let gasPrice: string | null = null;

                // Use EIP-1559 gas price if available, otherwise fall back to legacy gas price
                if (feeData.maxFeePerGas) {
                    gasPrice = feeData.maxFeePerGas.toString();
                } else if (feeData.gasPrice) {
                    gasPrice = feeData.gasPrice.toString();
                }

                if (gasPrice) {
                    await this.prisma.chain.update({
                        where: { id: chain.id },
                        data: {
                            currentGasPriceGwei: gasPrice,
                            currentGasPriceUpdatedAt: new Date()
                        }
                    });
                    this.logger.debug(`${funcCallPrefix} Updated gas price for chain ${chain.id} (${chain.name}): ${gasPrice} gwei`);
                } else {
                    this.logger.warn(`${funcCallPrefix} Could not retrieve gas price for chain ${chain.id} (${chain.name})`);
                }
            } catch (error) {
                this.logger.error(`${funcCallPrefix} Error updating gas price for chain ${chain.id} (${chain.name}):`, error);
            }
        }
    }

    private async updateNativeTokenUsdValues(chains: Chain[], funcCallPrefix: string) {
        this.logger.debug(`${funcCallPrefix} Updating native token USD values for ${chains.length} chains`);

        // Process each chain individually to avoid batch failures
        for (const chain of chains) {
            try {
                const coinId = chain.coinGeckoId;
                if (!coinId) {
                    this.logger.debug(`${funcCallPrefix} No CoinGecko ID configured for chain ${chain.id} (${chain.name})`);
                    continue;
                }

                // Fetch price from CoinGecko for this specific chain
                const coingeckoUrl = `https://api.coingecko.com/api/v3/simple/price?ids=${coinId}&vs_currencies=usd`;
                const response = await fetch(coingeckoUrl);

                if (!response.ok) {
                    throw new Error(`CoinGecko API request failed: ${response.status} ${response.statusText}`);
                }

                const priceData: CoinGeckoResponse = await response.json();
                this.logger.debug(`${funcCallPrefix} Fetched price data for chain ${chain.id} (${chain.name}): ${JSON.stringify(priceData)}`);

                if (priceData[coinId]?.usd) {
                    const usdValue = priceData[coinId].usd.toString();

                    await this.prisma.chain.update({
                        where: { id: chain.id },
                        data: {
                            nativeTokenUsdValue: usdValue,
                            nativeTokenUsdValueUpdatedAt: new Date()
                        }
                    });

                    this.logger.debug(`${funcCallPrefix} Updated USD value for chain ${chain.id} (${chain.name}): $${usdValue}`);
                } else {
                    this.logger.warn(`${funcCallPrefix} No USD value returned for chain ${chain.id} (${chain.name}) coinId: ${coinId}`);
                }
            } catch (error) {
                this.logger.error(`${funcCallPrefix} Error updating USD value for chain ${chain.id} (${chain.name}):`, error);
                // Continue with other chains even if one fails
            }
        }
    }

    // Manual trigger method for testing/admin purposes
    async manualUpdate() {
        const funcCallPrefix = `[${makeid(5)}] manualUpdate::`;
        this.logger.debug(`${funcCallPrefix} Manual gas price and token value update triggered`);

        if (this.isRunning) {
            this.logger.warn(`${funcCallPrefix} Update already in progress, skipping manual trigger`);
            return;
        }

        await this.updateGasPricesAndTokenValues();
    }
}
