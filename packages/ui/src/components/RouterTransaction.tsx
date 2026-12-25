import { Box, Link as ChakraLink, HStack, StackProps, VStack } from '@chakra-ui/react';
import React from 'react';
import { formatUnits } from 'viem';
import { getTransactionLink, numberFormatter, truncateAddress } from '../common/helper';
import { useOracleConfig } from '../hooks/useOracleConfig';
import { TransactionHistoryTransactionResponseDto } from '../state/api';
import ClickToCopy from './ClickToCopy';
import TokenOutflow from './TokenOutflow';

export const TRANSACTION_PROPS: StackProps = {
  whiteSpace: 'nowrap',
  w: '100%',
  color: 'whiteAlpha.600',
  fontSize: '12px',
  lineHeight: '18px',
};
export type RouterTransactionProps = React.FC<{
  transaction: TransactionHistoryTransactionResponseDto;
}>;
const RouterTransaction: RouterTransactionProps = ({ transaction }) => {
  const oracleConfig = useOracleConfig();
  const isLiquidShit: boolean = React.useMemo(() => {
    return transaction?.inToken?.address === '0x17098f04db67fdcf216f488f4aec0da71c0fc132';
  }, [transaction?.inToken?.address]);

  const inChain = oracleConfig.chains.find((chain) => chain.chainId === transaction.inToken.chainId);
  const outChain = oracleConfig.chains.find((chain) => chain.chainId === transaction.outToken.chainId);

  return (
    <VStack spacing="0" fontFamily="Rubik" fontWeight="400" w="100%" borderBottom="1px solid rgba(255, 255, 255, 0.16)" padding="8px 16px 8px 16px">
      <Box fontSize="16px" lineHeight="24px" color="#F3F4F7" textAlign="left" w="100%">
        {`${numberFormatter(formatUnits(BigInt(transaction.amount), transaction?.inToken?.decimals ?? 18), true)}  ${isLiquidShit ? '$LS' : '$SAMA'}`}
      </Box>
      <HStack spacing="0" {...TRANSACTION_PROPS}>
        <Box fontWeight="bold">{`${inChain?.name} → ${outChain?.name}`}</Box>
      </HStack>
      <HStack spacing="0" {...TRANSACTION_PROPS}>
        <Box>Router Hash:</Box>
        <Box w="8px"></Box>
        <Box>{truncateAddress(transaction.inHash, 10)}</Box>
        <Box w="6px"></Box>
        <ClickToCopy contents={transaction.inHash} sizeInPx={12}></ClickToCopy>
      </HStack>
      <HStack spacing="0" {...TRANSACTION_PROPS}>
        <Box>Burn Transaction Hash:</Box>
        <Box w="8px"></Box>
        {transaction.inTransactionHash ? (
          <HStack spacing="0">
            <ChakraLink isExternal href={getTransactionLink(inChain?.explorerUrl!, transaction.inTransactionHash)}>
              {truncateAddress(transaction.inTransactionHash, 10)}
            </ChakraLink>
            <Box w="6px"></Box>
            <ClickToCopy contents={transaction.inTransactionHash} sizeInPx={12}></ClickToCopy>
          </HStack>
        ) : (
          '--'
        )}{' '}
      </HStack>
      <HStack spacing="0" {...TRANSACTION_PROPS}>
        <Box>Mint Transaction Hash:</Box>
        <Box w="8px"></Box>
        <Box>
          {transaction.outTransactionHash ? (
            <HStack spacing="0">
              <ChakraLink isExternal href={getTransactionLink(outChain?.explorerUrl!, transaction.outTransactionHash)}>
                {truncateAddress(transaction.outTransactionHash, 10)}
              </ChakraLink>
              <Box w="6px"></Box>
              <ClickToCopy contents={transaction.outTransactionHash} sizeInPx={12}></ClickToCopy>
            </HStack>
          ) : (
            '--'
          )}
        </Box>
      </HStack>
      <HStack spacing="0" {...TRANSACTION_PROPS}>
        <Box>Initiated:</Box>
        <Box w="8px"></Box>
        <Box>{new Date(transaction.createdAt).toISOString().slice(0, 19)}</Box>
      </HStack>
      <TokenOutflow transaction={transaction} />
    </VStack>
  );
};
export default RouterTransaction;
