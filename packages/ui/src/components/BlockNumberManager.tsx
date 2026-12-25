/** @format */

import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { WatchBlockNumberReturnType, createPublicClient, http } from 'viem';
import { Chain } from 'wagmi/chains';
import store from '../state';
import { api } from '../state/api';
import { setBlockNumber } from '../state/slices/blockNumbersSlice';
import { selectAllRouterTransactionsFromLastDay, setOutTransactionFailed, shouldCheckInConfirmationsOnBlock, shouldCheckInReceiptOnBlock, shouldCheckOutConfirmationsOnBlock, shouldCheckOutReceiptOnBlock, updateInConfirmedBlocks, updateInLastCheckedBlock, updateInTransactionPending, updateOutConfirmedBlocks, updateOutLastCheckedBlock, updateOutTransactionPending } from '../state/slices/transactionsSlice';

const DEBUG = true;

export type BlockNumberManagerProps = React.FC<{
  chains: Chain[];
}>;
export const BlockNumberManager: BlockNumberManagerProps = ({ chains }) => {
  const dispatch = useDispatch();

  useEffect(() => {
    const unwatchers: WatchBlockNumberReturnType[] = [];
    if (DEBUG) console.log('BlockNumberManager:: MOUNT');
    if (DEBUG) console.log(`BlockNumberManager:: adding block listeners...`);
    for (const chain of chains) {
      const rpcUrl = chain?.rpcUrls?.default?.http?.[0];
      if (!rpcUrl) {
        continue;
      }
      const client = createPublicClient({
        chain: chain,
        transport: http(rpcUrl),
      });
      client
        .getBlockNumber()
        .then((block) => {
          setBlockNumber({ chainId: chain.id, blockNumber: Number(block) });
          const unwatch = client.watchBlockNumber({
            onBlockNumber: (blockNumber) => {
              if (DEBUG) console.log(`BlockNumberManager:: chain.id: ${chain.id} blockNumber: ${blockNumber}`);
              const allTransactionFromLastDay = selectAllRouterTransactionsFromLastDay(store.getState());
              try {
                allTransactionFromLastDay.map(async (transaction) => {
                  try {
                    if (transaction.inToken.chainId === chain.id) {
                      const doInReceiptCheck = shouldCheckInReceiptOnBlock(transaction, Number(blockNumber));
                      const doInConfirmationsCheck = shouldCheckInConfirmationsOnBlock(transaction, Number(blockNumber));

                      const doOutReceiptCheck = shouldCheckOutReceiptOnBlock(transaction, Number(blockNumber));
                      const doOutConfirmationsCheck = shouldCheckOutConfirmationsOnBlock(transaction, Number(blockNumber));
                      if (DEBUG) console.log(`BlockNumberManager:: inHash: ${transaction.inHash} doInReceiptCheck: ${doInReceiptCheck} doInConfirmationsCheck: ${doInConfirmationsCheck} doOutReceiptCheck: ${doOutReceiptCheck} doOutConfirmationsCheck: ${doOutConfirmationsCheck}`);
                      if (doInReceiptCheck) {
                        dispatch(updateInLastCheckedBlock({ inHash: transaction.inHash, block: Number(blockNumber) }));
                        if (DEBUG) console.log(`BlockNumberManager:: doInReceiptCheck inHash: ${transaction.inHash} inPending, getting receipt...`);
                        let receipt;
                        try {
                          receipt = await client.getTransactionReceipt({ hash: transaction.inTransactionHash as `0x${string}` });
                        } catch (e) {}
                        //status === reverted
                        if (receipt?.status === 'success') {
                          if (DEBUG) console.log(`BlockNumberManager:: doInReceiptCheck inHash: ${transaction.inHash} got receipt for inflow`, receipt);
                          dispatch(updateInTransactionPending({ inHash: transaction.inHash, pending: false }));
                          store.dispatch(api.endpoints.oracleControllerInConfirm.initiate({ oracleInConfirmRequestDto: { inHash: transaction.inHash } }) as any);
                        } else if (receipt?.status === 'reverted') {
                          if (DEBUG) console.log(`BlockNumberManager:: doInReceiptCheck inHash: ${transaction.inHash} got receipt for inflow REVERTED`, receipt);

                          //  dispatch(updateInTransactionPending({ inHash: transaction.inHash, pending: false }));
                        } else {
                          if (DEBUG) console.log(`BlockNumberManager:: doInReceiptCheck inHash: ${transaction.inHash} DIDNT get receipt for inflow`, receipt);
                        }
                      }

                      if (doInConfirmationsCheck) {
                        dispatch(updateInLastCheckedBlock({ inHash: transaction.inHash, block: Number(blockNumber) }));
                        if (DEBUG) console.log(`BlockNumberManager:: doInConfirmationsCheck inHash: ${transaction.inHash} getting # confirmations...`);
                        let confirmations: bigint;
                        try {
                          confirmations = await client.getTransactionConfirmations({ hash: transaction.inTransactionHash as `0x${string}` });
                          let confirmationsNum = Number(confirmations);

                          if (DEBUG) console.log(`BlockNumberManager:: doInConfirmationsCheck inHash: ${transaction.inHash} confirmations: ${confirmationsNum}`);
                          dispatch(updateInConfirmedBlocks({ inHash: transaction.inHash, confirmedBlocks: confirmationsNum }));
                          if (confirmationsNum >= transaction.inConfirmationsRequired) {
                            if (DEBUG) console.log(`BlockNumberManager:: doInConfirmationsCheck inHash: ${transaction.inHash} got ${confirmationsNum} confirmations, sending to oracle for check...`);
                            store.dispatch(api.endpoints.oracleControllerInConfirm.initiate({ oracleInConfirmRequestDto: { inHash: transaction.inHash } }) as any);
                          }
                        } catch (e) {}
                      }

                      if (doOutReceiptCheck) {
                        dispatch(updateOutLastCheckedBlock({ inHash: transaction.inHash, block: Number(blockNumber) }));
                        let receipt;
                        try {
                          receipt = await client.getTransactionReceipt({ hash: transaction.outTransactionHash as `0x${string}` });
                        } catch (e) {}
                        if (receipt?.status === 'success') {
                          if (DEBUG) console.log(`BlockNumberManager:: doOutReceiptCheck inHash: ${transaction.inHash} got receipt for outflow`, receipt);
                          dispatch(updateOutTransactionPending({ inHash: transaction.inHash, pending: false }));
                          store.dispatch(api.endpoints.oracleControllerOutConfirm.initiate({ oracleOutConfirmRequestDto: { inHash: transaction.inHash } }) as any);
                        } else if (receipt?.status === 'reverted') {
                          if (DEBUG) console.log(`BlockNumberManager:: doOutReceiptCheck inHash: ${transaction.inHash} got receipt for outflow REVERTED`, receipt);
                          if (!!transaction.outTransactionHash) {
                            dispatch(setOutTransactionFailed({ inHash: transaction.inHash, outTransactionHash: transaction.outTransactionHash }));
                          }
                        } else {
                          if (DEBUG) console.log(`BlockNumberManager:: doOutReceiptCheck inHash: ${transaction.inHash} DIDNT get receipt for outflow`, receipt);
                        }
                      }

                      if (doOutConfirmationsCheck) {
                        dispatch(updateOutLastCheckedBlock({ inHash: transaction.inHash, block: Number(blockNumber) }));
                        if (DEBUG) console.log(`BlockNumberManager:: doOutConfirmationsCheck inHash: ${transaction.inHash} getting # confirmations...`);
                        let confirmations: bigint;
                        try {
                          confirmations = await client.getTransactionConfirmations({ hash: transaction.outTransactionHash as `0x${string}` });
                          let confirmationsNum = Number(confirmations);
                          if (DEBUG) console.log(`BlockNumberManager:: doOutConfirmationsCheck inHash: ${transaction.inHash} confirmations: ${confirmationsNum}`);
                          dispatch(updateOutConfirmedBlocks({ inHash: transaction.inHash, confirmedBlocks: confirmationsNum }));
                          if (confirmationsNum >= transaction.inConfirmationsRequired) {
                            if (DEBUG) console.log(`BlockNumberManager:: doOutConfirmationsCheck inHash: ${transaction.inHash} got ${confirmationsNum} confirmations, sending to oracle for check...`);
                            store.dispatch(api.endpoints.oracleControllerOutConfirm.initiate({ oracleOutConfirmRequestDto: { inHash: transaction.inHash } }) as any);
                          }
                        } catch (e) {}
                      }
                    }
                  } catch (e) {
                    if (DEBUG) console.log('BlockNumberManager:: Error 2', e);
                  }
                });
              } catch (e) {
                if (DEBUG) console.log('BlockNumberManager:: Error 1', e);
              }
            },
          });
          unwatchers.push(unwatch);
        })
        .catch((e) => {
          if (DEBUG) console.log("BlockNumberManager:: couldn't get first block", e);
        });
    }
    //only start listening to blocks if connect wallet or login

    //(!!accessToken || !!account) && windowVisible

    return () => {
      if (DEBUG) console.log('BlockNumberManager:: UNMOUNT');
      unwatchers?.map((unw) => unw?.());
    };
  }, []); //accessToken, windowVisible, account
  return null;
};
