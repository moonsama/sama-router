/** @format */

import { Box, Button, Center, Link as ChakraLink, HStack, Spinner, VStack } from '@chakra-ui/react';
import React, { useEffect } from 'react';

import { useDispatch, useSelector } from 'react-redux';
import { Ballpen, Checks } from 'tabler-icons-react';

import { useAppKit } from '@reown/appkit/react';
import { useMutation, useQuery } from 'react-query';
import { useAccount, usePublicClient, useSignMessage, useWalletClient } from 'wagmi';
import { ReduxModal } from '.';
import { StringAssetType } from '../../common/constants';
import { formatContractCallError, getTransactionLink, rtkQueryErrorFormatter, truncateAddress } from '../../common/helper';
import { approveAsset } from '../../crypto/contract-calls/approveAsset';
import { assetIn } from '../../crypto/contract-calls/assetIn';
import { checkApproval } from '../../crypto/contract-calls/checkApproval';
import { useCaptcha } from '../../hooks/useCaptcha';
import { useOracleConfig } from '../../hooks/useOracleConfig';
import { useNonceControllerGenerateNonceMutation, useOracleControllerInStartMutation } from '../../state/api';
import { closeInModal, selectInModalAmount, selectInModalInToken, selectInModalOpen, selectInModalOutToken } from '../../state/slices/inModalSlice';
import { addRouterTransaction, RouterTransaction } from '../../state/slices/transactionsSlice';
import ClickToCopy from '../ClickToCopy';

export function InModal() {
  const { address, isConnected } = useAccount();
  const { chain } = useAccount();
  const { open: openConnectModal } = useAppKit();
  const publicClient = usePublicClient();
  const { data: walletClient, isError, isLoading } = useWalletClient();
  const dispatch = useDispatch();
  const isOpen = useSelector(selectInModalOpen);
  const inToken = useSelector(selectInModalInToken);
  const outToken = useSelector(selectInModalOutToken);
  const amount = useSelector(selectInModalAmount);
  const { data: signMessageData, isSuccess: isSignMessageSuccess, isError: isSignMessageError, error: signMessageError, status: signMessageStatus, signMessage, signMessageAsync, variables, reset: resetSignMessage } = useSignMessage();

  const { executeCaptcha, resetCaptcha, setCaptchaVisible, isCaptchaLoading, isCaptchaError, isCaptchaSolved, captchaError, captchaSolution } = useCaptcha();

  const [setIn, { data: setInData, error: setInError, isUninitialized: isSetInUninitialized, isLoading: isSetInLoading, isSuccess: isSetInSuccess, isError: isSetInError, reset: setInReset }] = useOracleControllerInStartMutation();
  const [generateNonce, { data: generateNonceData, error: generateNonceError, isUninitialized: isGenerateNonceUninitialized, isLoading: isGenerateNonceLoading, isSuccess: isGenerateNonceSuccess, isError: isGenerateNonceError, reset: resetGenerateNonce }] = useNonceControllerGenerateNonceMutation();

  const oracleConfig = useOracleConfig();
  const warehouseAddress: string | null = React.useMemo(() => {
    if (!!oracleConfig && !!inToken) {
      const inChain = oracleConfig?.chains?.find?.((c) => c.chainId === inToken?.chainId);
      return inChain?.multiverseV3WarehouseAddress ?? null;
    }
    return null;
  }, [oracleConfig, inToken]);

  const contractAddress: string | null = React.useMemo(() => {
    if (!!oracleConfig && !!inToken) {
      const inChain = oracleConfig?.chains?.find?.((c) => c.chainId === inToken?.chainId);
      return inChain?.multiverseV3Address ?? null;
    }
    return null;
  }, [oracleConfig, inToken]);

  const inChain = oracleConfig.chains.find((c) => c.chainId === inToken?.chainId);
  const assetInTransactionStable = React.useCallback(() => assetIn(contractAddress!, address!, publicClient!, walletClient!, setInData?.payload!, setInData?.signature!, inToken?.assetType === 'NATIVE' ? amount ?? '0' : '0'), [amount, contractAddress, address, publicClient, walletClient, setInData]);

  const signTransactionMutation = useMutation(async () => {
    if (!amount || !inToken || !outToken || !publicClient || !walletClient || !address || !setInData || !contractAddress) {
      throw new Error('Unable to call wallet for signature. Invalid configuration.');
    }

    if (inToken?.assetType === StringAssetType.NATIVE && !amount) {
      throw new Error('Amount must be set for staking a native token.');
    }

    const result = await assetInTransactionStable();
    if (!!result) {
      const routerTransaction: RouterTransaction = {
        inHash: setInData.inHash,
        amount,
        oracleDoesSummon: setInData.oracleDoesSummon,
        inToken,
        inTransactionFailed: false,
        inLastCheckedBlock: null,
        inConfirmationsRequired: setInData.inConfirmationsRequired,
        inConfirmedBlocks: null,
        inTransactionPending: true,
        inTransactionConfirmed: false,
        inConfirmedBlock: null,
        inTransactionHash: result.toLowerCase(),
        outToken,
        outPreviousFailedTransactionHash: null,
        outLastCheckedBlock: null,
        outConfirmationsRequired: setInData.outConfirmationsRequired,
        outConfirmedBlocks: null,
        outTransactionPending: false,
        outTransactionConfirmed: false,
        outConfirmedBlock: null,
        outTransactionHash: null,
        addedAt: new Date().getTime(),
      };
      dispatch(addRouterTransaction(routerTransaction));
    }
    return result;
  });

  const approveAssetStable = React.useCallback(() => approveAsset(inToken?.assetType! as StringAssetType, inToken?.address!, address!, publicClient!, walletClient!, warehouseAddress!), [inToken, address, publicClient, walletClient, warehouseAddress]);

  const approveMutation = useMutation(
    async () => {
      if (!inToken || !address || !publicClient || !walletClient || !warehouseAddress) {
        throw new Error('Unable to approve token. Invalid configuration.');
      }
      const result = await approveAssetStable();
      if (!!result) {
        // transaction tracked via Redux
      }
    },
    {
      onSuccess: () => {},
    }
  );

  const {
    isLoading: isCheckApprovalLoading,
    isFetching: isCheckApprovalFetching,
    data: checkApprovalData,
    refetch: refetchCheckApproval,
    error: checkApprovalError,
  } = useQuery(['checkApproval', inToken?.address, inToken?.assetType, address, warehouseAddress], () => checkApproval(inToken?.assetType! as StringAssetType, inToken?.address!, publicClient!, address!, warehouseAddress!), {
    enabled: !!publicClient && !!address && !!inToken && isOpen && !!warehouseAddress && !!inToken?.assetType,
  });

  React.useEffect(() => {
    setCaptchaVisible(isOpen);
  }, [isOpen]);

  React.useEffect(() => {
    if (isOpen && !!inToken && !!outToken && !!address && !!amount) {
      if (!!warehouseAddress) {
        refetchCheckApproval();
      }
    } else {
      if (!isOpen) {
        setInReset();
        signTransactionMutation.reset();
        approveMutation.reset();
        resetSignMessage();
        resetGenerateNonce();
      }
    }
  }, [isOpen, inToken, outToken, address, amount, warehouseAddress]);

  useEffect(() => {
    if (isSignMessageSuccess && isOpen) {
      if (isOpen && !!inToken && !!outToken && !!address && !!amount && !!signMessageData) {
        setIn({
          oracleInStartRequestDto: {
            inToken,
            outToken,
            amount,
            account: address?.toLowerCase(),
            signedMessage: signMessageData,
          },
        });
      }
    }
  }, [isSignMessageSuccess, isOpen]);

  useEffect(() => {
    if (isCaptchaSolved && !!captchaSolution && isOpen && !!address) {
      generateNonce({
        createNonceRequestDto: {
          account: address.toLowerCase(),
          'g-recaptcha-response': captchaSolution,
        },
      });
    }
  }, [isCaptchaSolved, isOpen, address]);

  useEffect(() => {
    if (isOpen && !!generateNonceData && !!oracleConfig?.nonceMessagePrefix) {
      signMessage({
        message: oracleConfig.nonceMessagePrefix + generateNonceData.nonce,
      });
    }
  }, [isGenerateNonceSuccess, isOpen]);

  React.useEffect(() => {
    if (isOpen && approveMutation?.isSuccess === true && checkApprovalData?.toString() === '0' && !isCheckApprovalFetching && warehouseAddress) {
      refetchCheckApproval();
    }
  }, [approveMutation?.isSuccess, checkApprovalData, isCheckApprovalFetching, isOpen, warehouseAddress]);

  const baseProps = {
    title: 'Transfer',
    isOpenSelector: selectInModalOpen,
    closeActionCreator: closeInModal,
    iconBackgroundColor: 'purple.200',
    iconColor: 'var(--chakra-colors-gray-800)',
    closeOnOverlayClick: false,
    onBottomButtonClick: () => {
      dispatch(closeInModal());
    },
  };

  if (!inToken) {
    return <ReduxModal {...baseProps} message="Error: No tokens were found to import!" bottomButtonText="Close"></ReduxModal>;
  } else if (!!!address) {
    return <ReduxModal {...baseProps} message="Error: Account not connected" bottomButtonText="Close"></ReduxModal>;
  } else if (!!checkApprovalError) {
    return <ReduxModal {...baseProps} message="Error: Unable to check to check for token approval. Please refresh and try again." bottomButtonText="Close"></ReduxModal>;
  } else if (!!setInError) {
    return <ReduxModal {...baseProps} message={`Error: Unable to fetch import params. Please refresh and try again. ${rtkQueryErrorFormatter(setInError)}`} bottomButtonText="Close"></ReduxModal>;
  } else if (!!generateNonceError) {
    return <ReduxModal {...baseProps} message={`Error: Cannot generate nonce. ${rtkQueryErrorFormatter(generateNonceError)}`} bottomButtonText="Close"></ReduxModal>;
  } else if (approveMutation.isError) {
    return <ReduxModal {...baseProps} message={`Error: Unable to approve token. Please refresh and try again. ${formatContractCallError(approveMutation.error)}`} bottomButtonText="Close"></ReduxModal>;
  } else if (isCaptchaError) {
    return <ReduxModal {...baseProps} message={`Captcha Error`} bottomButtonText="Close"></ReduxModal>;
  } else if (isSignMessageError) {
    return <ReduxModal {...baseProps} message={`Sign Message Error`} bottomButtonText="Close"></ReduxModal>;
  } else if (isCheckApprovalLoading || isSetInLoading) {
    return (
      <ReduxModal {...baseProps} message="Checking for token approval and/or waiting for inflow parameters. Please wait a moment." bottomButtonText="Cancel">
        <Center h="100%">
          <Spinner></Spinner>
        </Center>
      </ReduxModal>
    );
  } else if (checkApprovalData?.toString() === '0' || (typeof checkApprovalData === 'bigint' && checkApprovalData < BigInt(amount ?? '0'))) {
    return (
      <ReduxModal {...baseProps} message="Token approval required. You must approve this token/collection to be moved into the Moonsama warehouse. Wallet action required." bottomButtonText="Cancel">
        <Button
          w="100%"
          //will keep refreshing until approval is recognized
          isLoading={approveMutation.isLoading || approveMutation.isSuccess}
          leftIcon={<Checks></Checks>}
          onClick={() => {
            approveMutation.mutate();
          }}
        >
          APPROVE
        </Button>
      </ReduxModal>
    );
  } else if (!isSignMessageSuccess && !!oracleConfig?.nonceMessagePrefix) {
    return (
      <ReduxModal
        {...baseProps}
        message={`You will need to sign a message to verify your wallet before you can send the transaction. There is no gas associated with doing this.`}
        bottomButtonText="Cancel"
        // onBottomButtonClick={handleClose}
      >
        <VStack spacing="0">
          <Button
            w="100%"
            isLoading={signMessageStatus === 'pending' || isGenerateNonceLoading || isCaptchaLoading}
            leftIcon={<Ballpen />}
            onClick={() => {
              executeCaptcha();
            }}
          >
            Sign
          </Button>
        </VStack>
      </ReduxModal>
    );
  } else if (signTransactionMutation.isSuccess) {
    return (
      <ReduxModal {...baseProps} TablerIcon={Checks} message={`Confirming inflow...`}>
        <VStack spacing="0">
          <Box w="100%" h="48px" bg="whiteAlpha.100" borderRadius="8px">
            <HStack padding="12px" overflow="ellipsis" w="100%" whiteSpace="nowrap">
              <Box flex="1" color="whiteAlpha.700">
                Transaction
              </Box>
              <Box overflow="hidden" textOverflow="ellipsis">
                {!!signTransactionMutation.data && (
                  <HStack spacing="0">
                    <ChakraLink isExternal href={getTransactionLink(inChain?.explorerUrl!, signTransactionMutation.data)}>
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
                dispatch(closeInModal());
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
  } else {
    return (
      <ReduxModal
        {...baseProps}
        message="You will need to sign a transaction to send the inflow."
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
