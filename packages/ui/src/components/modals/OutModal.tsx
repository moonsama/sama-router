/** @format */

import { Box, Button, Center, Link as ChakraLink, HStack, Spinner, useToast, VStack } from '@chakra-ui/react';
import React, { useEffect } from 'react';

import { useDispatch, useSelector } from 'react-redux';
import { ArrowsRightLeft, Checks } from 'tabler-icons-react';

import { useAppKit } from '@reown/appkit/react';
import { useMutation } from 'react-query';
import { useAccount, usePublicClient, useSwitchChain, useWalletClient } from 'wagmi';
import { ReduxModal } from '.';
import { StringAssetType } from '../../common/constants';
import { formatContractCallError, getTransactionLink, rtkQueryErrorFormatter, truncateAddress } from '../../common/helper';
import { assetOut } from '../../crypto/contract-calls/assetOut';
import { useCaptcha } from '../../hooks/useCaptcha';
import { useOracleConfig } from '../../hooks/useOracleConfig';
import { useOracleControllerOutStartMutation } from '../../state/api';
import { closeOutModal, selectOutModalAmount, selectOutModalInHash, selectOutModalInToken, selectOutModalOpen, selectOutModalOutToken } from '../../state/slices/outModalSlice';
import { setOutTransactionHash, updateOutTransactionPending } from '../../state/slices/transactionsSlice';
import ClickToCopy from '../ClickToCopy';

export function OutModal() {
  const oracleConfig = useOracleConfig();
  const { address, isConnected, chain } = useAccount();
  const { open: openConnectModal } = useAppKit();
  const { switchChainAsync, isPending: isSwitchingChain } = useSwitchChain();
  const toast = useToast();
  const publicClient = usePublicClient();
  const { data: walletClient, isError, isLoading } = useWalletClient();
  const dispatch = useDispatch();
  //const inTokens = useSelector(selectInModalTokens)
  const isOpen = useSelector(selectOutModalOpen);
  const inHash = useSelector(selectOutModalInHash);
  const inToken = useSelector(selectOutModalInToken);
  const outToken = useSelector(selectOutModalOutToken);
  const amount = useSelector(selectOutModalAmount);
  const { open: openChainModal } = useAppKit();

  const { executeCaptcha, resetCaptcha, setCaptchaVisible, isCaptchaLoading, isCaptchaError, isCaptchaSolved, captchaError, captchaSolution } = useCaptcha();

  const [setOut, { data: setOutData, error: setOutError, isUninitialized: isSetOutUninitialized, isLoading: isSetOutLoading, isSuccess: isSetOutSuccess, isError: isSetOutError, reset: setOutReset }] = useOracleControllerOutStartMutation();

  const outChain = oracleConfig.chains.find((c) => c.chainId === outToken?.chainId);

  // Switch straight to the destination chain via wagmi (wallet_switchEthereumChain) instead of
  // opening the Reown network selector, which intermittently reports "Switch declined". Falls back
  // to the manual selector only if the direct switch is rejected.
  const handleSwitchToDestination = async () => {
    if (!outToken?.chainId) return;
    try {
      await switchChainAsync({ chainId: outToken.chainId });
    } catch (err) {
      toast({
        status: 'error',
        title: 'Network switch failed',
        description: `Approve the switch to ${outChain?.name ?? 'the destination network'} in your wallet, or switch manually.`,
        duration: 6000,
        isClosable: true,
      });
      openChainModal({ view: 'Networks' });
    }
  };

  const contractAddress: string | null = React.useMemo(() => {
    if (!!oracleConfig && !!outToken) {
      const outChain = oracleConfig?.chains?.find?.((c) => c.chainId === outToken?.chainId);
      return outChain?.multiverseV3Address ?? null;
    }
    return null;
  }, [oracleConfig, outToken]);
  const assetOutTransactionStable = React.useCallback(() => assetOut(contractAddress!, address!, publicClient!, walletClient!, setOutData?.payload!, setOutData?.signature!), [contractAddress, address, publicClient, walletClient, setOutData]);

  const signTransactionMutation = useMutation(async () => {
    if (!amount || !inToken || !outToken || !publicClient || !walletClient || !address || !setOutData || !contractAddress) {
      throw new Error('Unable to call wallet for signature. Invalid configuration.');
    }

    if (inToken?.assetType === StringAssetType.NATIVE && !amount) {
      throw new Error('Amount must be set for staking a native token.');
    }

    const result = await assetOutTransactionStable();
    if (!!result && !!inHash) {
      dispatch(updateOutTransactionPending({ inHash, pending: true }));
      dispatch(setOutTransactionHash({ inHash, outTransactionHash: result }));
      // transaction tracked via Redux
    }
    return result;
  });

  React.useEffect(() => {
    if (isOpen && !!inToken && !!outToken && !!address && !!amount && !!inHash) {
      setOut({
        oracleOutStartRequestDto: {
          inHash,
        },
      });
    } else {
      if (!isOpen) {
        setOutReset();
        signTransactionMutation.reset();
      }
    }
  }, [isOpen, inToken, outToken, address, amount, inHash]);

  React.useEffect(() => {
    setCaptchaVisible(isOpen);
  }, [isOpen]);

  useEffect(() => {
    if (isCaptchaError && isOpen) {
      resetCaptcha();
    }
  }, [isCaptchaError, isOpen]);

  const baseProps = {
    title: 'Transfer',
    isOpenSelector: selectOutModalOpen,
    closeActionCreator: closeOutModal,
    iconBackgroundColor: 'teal.200',
    iconColor: 'var(--chakra-colors-gray-800)',
    closeOnOverlayClick: false,
    onBottomButtonClick: () => {
      dispatch(closeOutModal());
    },
  };

  if (!inToken) {
    return <ReduxModal {...baseProps} message="Error: No tokens were found to import!" bottomButtonText="Close"></ReduxModal>;
  } else if (!!!address) {
    return <ReduxModal {...baseProps} message="Error: Account not connected" bottomButtonText="Close"></ReduxModal>;
  } else if (!!setOutError) {
    return <ReduxModal {...baseProps} message={`Error: Unable to fetch outflow params. Please refresh and try again. ${rtkQueryErrorFormatter(setOutError)}`} bottomButtonText="Close"></ReduxModal>;
  } else if (isSetOutLoading) {
    return (
      <ReduxModal {...baseProps} message="Waiting for outflow parameters. Please wait a moment." bottomButtonText="Cancel">
        <Center h="100%">
          <Spinner></Spinner>
        </Center>
      </ReduxModal>
    );
  } else if (signTransactionMutation.isSuccess) {
    return (
      <ReduxModal {...baseProps} TablerIcon={Checks} message={`Confirming outflow...`}>
        <VStack spacing="0">
          <Box w="100%" h="48px" bg="whiteAlpha.100" borderRadius="8px">
            <HStack padding="12px" overflow="ellipsis" w="100%" whiteSpace="nowrap">
              <Box flex="1" color="whiteAlpha.700">
                Transaction
              </Box>
              <Box overflow="hidden" textOverflow="ellipsis">
                {!!signTransactionMutation.data && (
                  <HStack spacing="0">
                    <ChakraLink isExternal href={getTransactionLink(outChain?.explorerUrl!, signTransactionMutation.data)}>
                      {truncateAddress(signTransactionMutation?.data, 10)}
                    </ChakraLink>
                    <Box w="6px"></Box>
                    <ClickToCopy contents={signTransactionMutation?.data} sizeInPx={16}></ClickToCopy>
                  </HStack>
                )}
              </Box>
            </HStack>
          </Box>
          <Box w="100%" paddingTop="16px">
            <Button
              onClick={() => {
                dispatch(closeOutModal());
              }}
              leftIcon={<Checks />}
              w="100%"
            >
              GOT IT!
            </Button>
          </Box>
        </VStack>
      </ReduxModal>
    );
  } else if (signTransactionMutation.isError) {
    let errorMsg = `Unable to sign the transaction. ${formatContractCallError(signTransactionMutation.error)}`;

    return <ReduxModal {...baseProps} message={`Error: ${errorMsg}`}></ReduxModal>;
  } else if (!!chain?.id && chain?.id !== outToken?.chainId) {
    return (
      <ReduxModal {...baseProps} message={`Incorrect chain. You need to change your network.`}>
        <VStack spacing="0">
          <Box w="100%" paddingTop="16px">
            <Button onClick={handleSwitchToDestination} isLoading={isSwitchingChain} leftIcon={<ArrowsRightLeft />} w="100%">
              CHANGE NETWORK
            </Button>
          </Box>
        </VStack>
      </ReduxModal>
    );
  } else {
    return (
      <ReduxModal
        {...baseProps}
        message="You will need to sign a transaction to send the outflow."
        bottomButtonText="Cancel"
        // onBottomButtonClick={handleClose}
      >
        <VStack spacing="0">
          <Button
            w="100%"
            isLoading={signTransactionMutation.isLoading}
            leftIcon={<Checks />}
            onClick={() => {
              signTransactionMutation.mutate();
            }}
          >
            LET'S GO
          </Button>
        </VStack>
      </ReduxModal>
    );
  }
}
