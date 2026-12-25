import { Box, Text, VStack } from '@chakra-ui/react';
import numeral from 'numeral';
import { useMemo, useState } from 'react';
import { GasStation } from 'tabler-icons-react';
import { formatEther } from 'viem';
import { numberFormatter } from '../common/helper';
import { useOracleConfig } from '../hooks/useOracleConfig';
import { TokenWithDecimalsDto } from '../state/api';

type EstimatedGasPriceProps = {
  inToken?: TokenWithDecimalsDto;
  outToken?: TokenWithDecimalsDto;
};

interface GasEstimateResponse {
  gasGwei: string;
  gasUsd: string;
  gasEther: string;
}

export function EstimatedGasPrice({ inToken, outToken }: EstimatedGasPriceProps) {
  const oracleConfig = useOracleConfig();

  //just show gas price on eth, ignore in and out tokens for now
  const ethereumChain = oracleConfig.chains.find((chain) => chain.chainId === 1);

  const estimate: GasEstimateResponse = useMemo(() => {
    if (!ethereumChain || ethereumChain.currentGasPriceGwei == null || ethereumChain.nativeTokenUsdValue == null) {
      return {
        gasGwei: '--',
        gasUsd: '--',
        gasEther: '--',
      };
    }

    const gasUnits = 150_000n;
    const gasPriceWei = BigInt(ethereumChain.currentGasPriceGwei);
    const gasPriceGwei = gasPriceWei / 1_000_000_000n;
    const gasGweiString = numeral(gasPriceGwei.toString()).format('0.00');
    const gasCostWei = gasPriceWei * gasUnits;
    const gasCostEth = formatEther(gasCostWei);
    const ethUsdPrice = numeral(ethereumChain.nativeTokenUsdValue);
    const gasUsdValue = numeral(gasCostEth).multiply(ethUsdPrice.value());

    const gasUsdValueNumber = gasUsdValue.value();

    if (!gasUsdValueNumber || gasUsdValueNumber <= 0) {
      return {
        gasGwei: numberFormatter(gasGweiString),
        gasUsd: '--',
        gasEther: numberFormatter(gasCostEth),
      };
    }

    return {
      gasGwei: numberFormatter(gasGweiString),
      gasUsd: gasUsdValue.format('0.00'),
      gasEther: numberFormatter(gasCostEth),
    };
  }, [ethereumChain, inToken, outToken]);

  return <GasPriceDisplay estimate={estimate} />;
}

function GasPriceDisplay({ estimate }: { estimate: GasEstimateResponse }) {
  const [showUsd, setShowUsd] = useState(true);
  const display = showUsd ? `$${estimate.gasUsd}` : `${estimate.gasEther} ETH`;

  return (
    <Box display="flex" alignItems="center" cursor="pointer" onClick={() => setShowUsd((b) => !b)}>
      <GasStation size={24} color="#BC90F9" />
      <VStack spacing={0} pl="4px" align="start">
        <Text fontFamily="Orbitron" fontSize="12px" fontWeight={500} lineHeight="120%">
          {display}
        </Text>
        <Text color="#A0AEC0" fontFamily="Rubik" fontSize="12px" fontWeight={500} lineHeight="16px">
          estimated gas price
        </Text>
      </VStack>
    </Box>
  );
}
