/** @format */

import { Box, Button, HStack, VStack } from '@chakra-ui/react';
import { useEffect, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { FileSpreadsheet, History } from 'tabler-icons-react';
import { useAccount } from 'wagmi';
import { exportToExcel } from '../common/excel-export';
import { TransactionHistoryTransactionResponseDto, useOracleControllerTransactionHistoryQuery } from '../state/api';
import { selectRouterTransactions } from '../state/slices/transactionsSlice';
import { OutModal } from './modals/OutModal';
import PanelTopSection from './PanelTopSection';
import RouterTransaction from './RouterTransaction';
import { PANEL_BODY_PROPS, PANEL_PROPS, PANEL_TOP_PROPS } from './sharedProps';

const TransactionsPanel = () => {
  const { address, isConnected } = useAccount();

  const { data: transactionHistoryData, isError: isTransactionHistoryError, isLoading: isTransactionHistoryLoading, refetch: refetchTransactionHistory } = useOracleControllerTransactionHistoryQuery({ account: address?.toLowerCase()! }, { skip: !address });
  const routerTransactions = useSelector(selectRouterTransactions);

  useEffect(() => {
    const intervalId = setInterval(() => {
      if (!!address) {
        refetchTransactionHistory();
      }
    }, 5000); // 5000 milliseconds = 5 seconds

    // Clear interval on component unmount
    return () => clearInterval(intervalId);
  }, [address]); // Empty dependency array means this effect runs once on mount and clean up on unmount

  const transactions: TransactionHistoryTransactionResponseDto[] = useMemo(() => {
    let results: TransactionHistoryTransactionResponseDto[] = [];
    if (!!address && !!transactionHistoryData && Array.isArray(routerTransactions) && Array.isArray(transactionHistoryData?.transactions)) {
      const mappedRouterTransactions: TransactionHistoryTransactionResponseDto[] = routerTransactions.map((routerTransaction) => ({
        inHash: routerTransaction.inHash,
        inToken: routerTransaction.inToken,
        outToken: routerTransaction.outToken,
        oracleDoesSummon: routerTransaction.oracleDoesSummon, //do something about this
        amount: routerTransaction.amount,
        inPending: true,
        inConfirmed: false,
        inConfirmationsRequired: routerTransaction.inConfirmationsRequired,
        inFailed: routerTransaction.inTransactionFailed,
        inTransactionHash: routerTransaction.inTransactionHash,
        inTransactionTime: null,
        outPending: false,
        outConfirmed: false,
        outConfirmationsRequired: routerTransaction.outConfirmationsRequired,
        outOracleSummonTransactionStatus: null,
        outFailed: false,
        outTransactionHash: null,
        outTransactionTime: null,
        createdAt: routerTransaction.addedAt,

        inConfirmedBlocks: routerTransaction.inConfirmedBlocks,
        outConfirmedBlocks: routerTransaction.outConfirmedBlocks,
      }));

      const transactionHistoriesInHashes = new Set(transactionHistoryData.transactions.map((th) => th.inHash));
      const uniqueRouterTransactions = mappedRouterTransactions.filter((rt) => !transactionHistoriesInHashes.has(rt.inHash));
      results = [...JSON.parse(JSON.stringify(uniqueRouterTransactions)), ...JSON.parse(JSON.stringify(transactionHistoryData.transactions))];
      for (const result of results) {
        const reduxTxn = routerTransactions?.find((rt) => rt.inHash === result.inHash);
        const serverTxn = transactionHistoryData?.transactions?.find((st) => st.inHash === result.inHash);
        //frontend gets txn hashes first
        if (reduxTxn && serverTxn) {
          if (!!reduxTxn.inTransactionHash && !serverTxn.inTransactionHash) {
            result.inTransactionHash = reduxTxn.inTransactionHash;
          }

          if (!!reduxTxn.outTransactionHash && !serverTxn.outTransactionHash) {
            result.outTransactionHash = reduxTxn.outTransactionHash;
          }
        }
      }
      results = results.sort((a, b) => b.createdAt - a.createdAt);
    }

    return results;
  }, [routerTransactions, transactionHistoryData, address]);
  return (
    <>
      <VStack {...{ ...PANEL_PROPS }}>
        <HStack {...PANEL_TOP_PROPS} background="gray.700" w="100%">
          <PanelTopSection isLoading={false} error={undefined} topText="Transaction History" bottomText="my transactions" showRightDivider={false}>
            <History size={16} color="#BC90F9"></History>
          </PanelTopSection>
        </HStack>
        <VStack {...{ ...PANEL_BODY_PROPS, padding: '0px', minHeight: '300px', maxHeight: '600px', overflowY: 'auto' }}>
          {transactions.length > 0 ? (
            transactions.map((transaction) => <RouterTransaction transaction={transaction} key={transaction.inHash} />)
          ) : (
            <Box padding="16px" fontFamily="Rubik" fontSize="12px" lineHeight="16px" color="gray.400" letterSpacing="0.025em" fontWeight="500">
              No transactions found.
            </Box>
          )}
        </VStack>
        <Box w="100%" padding="16px">
          <Button w="100%" isDisabled={!transactions?.length} onClick={() => exportToExcel(transactions)} leftIcon={<FileSpreadsheet></FileSpreadsheet>}>
            DOWNLOAD XLSX
          </Button>
        </Box>
      </VStack>
      <OutModal></OutModal>
    </>
  );
};
export default TransactionsPanel;
