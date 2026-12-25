/** @format */

import { Box, Button, HStack, VStack } from '@chakra-ui/react';
import { useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { TransactionHistoryTransactionResponseDto } from '../state/api';
import { openOutModal, setOutModalConfig } from '../state/slices/outModalSlice';
import { selectRouterTransactions } from '../state/slices/transactionsSlice';
import { TRANSACTION_PROPS } from './RouterTransaction';

type ClaimHStackProps = {
  color: string;
  message: string;
  status?: string | number;
};

const ClaimHStack: React.FC<ClaimHStackProps> = ({ color, message, status }) => (
  <HStack spacing="0" {...{ ...TRANSACTION_PROPS, color, whiteSpace: 'normal' }}>
    <Box alignSelf="flex-start">Claim:</Box>
    <Box w="8px"></Box>
    <Box>
      {message} {status}
    </Box>
  </HStack>
);

export type TokenOutflowProps = React.FC<{
  transaction: TransactionHistoryTransactionResponseDto;
}>;

const TokenOutflow: TokenOutflowProps = ({ transaction }) => {
  const dispatch = useDispatch();
  const routerTransactions = useSelector(selectRouterTransactions);
  const inHash = transaction.inHash;
  const matchingRouterTransaction = useMemo(() => routerTransactions.find((rt) => rt.inHash === inHash), [routerTransactions, inHash]);

  if (transaction.inPending) {
    return <ClaimHStack color="yellow.400" message="Confirming inflow..." />;
  } else if (!transaction.inConfirmed) {
    if (!!matchingRouterTransaction?.inConfirmedBlocks) {
      if (matchingRouterTransaction.inConfirmedBlocks >= transaction.inConfirmationsRequired) {
        return <ClaimHStack color="yellow.400" message="Waiting for server to confirm inflow block confirmations..." />;
      } else {
        return <ClaimHStack color="yellow.400" message={`Waiting inflow block confirmations`} status={`${matchingRouterTransaction.inConfirmedBlocks}/${transaction.inConfirmationsRequired}`} />;
      }
    } else {
      return <ClaimHStack color="yellow.400" message={`Waiting for ${transaction.inConfirmationsRequired} inflow block confirmations...`} />;
    }
  } else if (transaction.inConfirmed && !transaction.oracleDoesSummon && !transaction.outConfirmed && !transaction.outTransactionHash) {
    return (
      <VStack spacing="0" {...TRANSACTION_PROPS} w="100%">
        {!!matchingRouterTransaction?.outPreviousFailedTransactionHash && (
          <Box color="red.400" w="100%" textAlign="left">
            Previous claim failed. Try again.
          </Box>
        )}
        <Box color="yellow.400" w="100%" textAlign="left">
          Claim: Claim pending.
        </Box>
        <Box h="8px"></Box>
        <Button
          borderRadius="4px"
          h="32px"
          variant="outline"
          color="white"
          fontSize="12px"
          fontFamily="Orbitron"
          fontWeight="500"
          border="1px solid #BC90F9"
          alignSelf="flex-start"
          onClick={() => {
            dispatch(setOutModalConfig({ inHash: transaction.inHash, inToken: transaction.inToken, outToken: transaction.outToken, amount: transaction.amount }));
            dispatch(openOutModal());
          }}
        >
          CLAIM
        </Button>
        <Box h="8px"></Box>
      </VStack>
    );
  } else if (transaction.inConfirmed && transaction.oracleDoesSummon && !transaction.outConfirmed) {
    return <ClaimHStack color="yellow.400" message="Oracle will mint. Status:" status={transaction.outOracleSummonTransactionStatus ?? ''} />;
  } else if (!transaction.outConfirmed) {
    if (!!matchingRouterTransaction?.outConfirmedBlocks) {
      if (matchingRouterTransaction.outConfirmedBlocks >= transaction.outConfirmationsRequired) {
        return <ClaimHStack color="yellow.400" message="Waiting for server to confirm outflow block confirmations..." />;
      } else {
        return <ClaimHStack color="yellow.400" message="Waiting outflow block confirmations" status={`${matchingRouterTransaction.outConfirmedBlocks}/${transaction.outConfirmationsRequired}`} />;
      }
    } else {
      return <ClaimHStack color="yellow.400" message={`Waiting for ${transaction.outConfirmationsRequired} outflow block confirmations...`} />;
    }
  } else {
    return <ClaimHStack color="green.400" message={transaction.outTransactionTime ? new Date(transaction.outTransactionTime).toISOString().slice(0, 19) : 'fetching claim time...'} />;
  }
};

export default TokenOutflow;
