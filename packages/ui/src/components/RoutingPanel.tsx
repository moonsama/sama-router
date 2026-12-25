/** @format */

import { Box, Button, FormControl, FormLabel, HStack, Link, Select, Stack, useToast, VStack } from '@chakra-ui/react';
import { useAppKit } from '@reown/appkit/react';
import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from 'react-query';
import { useDispatch } from 'react-redux';
import { ChevronsDown, ChevronsRight, Wallet } from 'tabler-icons-react';
import { formatUnits } from 'viem';
import { useAccount, usePublicClient, useSwitchChain, useWalletClient } from 'wagmi';
import { StringAssetType } from '../common/constants';
import { getDestinationChains, getSourceChains, numberFormatter, truncateAddress } from '../common/helper';
import { getAssetBalance } from '../crypto/contract-calls/getAssetBalance';
import { useOracleConfig } from '../hooks/useOracleConfig';
import { TokenWithDecimalsDto } from '../state/api';
import { openInModal, setInModalConfig } from '../state/slices/inModalSlice';
import AddTokenToWallet from './AddTokenToWallet';
import { EstimatedGasPrice } from './EstimatedGasPrice';
import LiquidShitLogo from './LiquidShitLogo';
import { InModal } from './modals/InModal';
import PanelTopSection from './PanelTopSection';
import SamaLogo from './SamaLogo';
import { PANEL_BODY_PROPS, PANEL_PROPS, PANEL_TOP_PROPS } from './sharedProps';
import TokenAmountInput, { TokenAmountInputProps } from './TokenAmountInput';

export type RoutingPanelProps = React.FC<{}>;

const RoutingPanel: RoutingPanelProps = ({}) => {
  const oracleConfigData = useOracleConfig();

  const dispatch = useDispatch();
  const { address, isConnected, chain } = useAccount();
  const { switchChainAsync, isPending: isSwitchingChain } = useSwitchChain();
  const toast = useToast();
  const { open: openConnectModal } = useAppKit();
  const publicClient = usePublicClient();
  const walletClient = useWalletClient();
  const [selectedDestinationChain, setSelectedDestinationChain] = useState<number | null>(null);

  const sources: { name: string; chainId: number }[] = React.useMemo(() => getSourceChains(oracleConfigData), [oracleConfigData]);
  const destinations: { name: string; chainId: number }[] = React.useMemo(() => getDestinationChains(oracleConfigData), [oracleConfigData]);
  const [filteredDestinations, setFilteredDestinations] = React.useState(destinations);
  const [lastCleared, setLastCleared] = useState(Date.now());
  React.useEffect(() => {
    if (chain?.id) {
      const filteredDests = destinations.filter((dest) => dest.chainId === 1 && oracleConfigData.routes.some((route) => route.inToken.chainId === chain?.id && route.outToken.chainId === dest.chainId));
      setFilteredDestinations(filteredDests);

      // Set the default value for selectedDestinationChain
      if (filteredDests.length > 0 && selectedDestinationChain === null) {
        setSelectedDestinationChain(filteredDests[0].chainId);
      }
    } else {
      setFilteredDestinations(destinations);
      // Reset the default value when chain changes
      setSelectedDestinationChain(null);
    }
  }, [oracleConfigData, destinations, chain]);

  const noRoutes = React.useMemo(() => {
    const hasSource = sources.some((source) => source.chainId === chain?.id);
    const hasDestination = filteredDestinations.length > 0;
    return !!chain?.id && (!hasSource || !hasDestination);
  }, [chain, sources, filteredDestinations]);

  // Source chain options come straight from the oracle config (route inTokens). If the wallet is on
  // a chain that isn't a configured source, surface it too so the <select> value stays valid and the
  // user can switch away from it.
  const sourceOptions: { name: string; chainId: number }[] = React.useMemo(() => {
    const opts = [...sources];
    if (!!chain?.id && !opts.some((s) => s.chainId === chain.id)) {
      opts.push({ name: chain.name ?? `Chain ${chain.id}`, chainId: chain.id });
    }
    return opts;
  }, [sources, chain]);

  // Switching the source chain triggers a real wallet network switch (wallet_switchEthereumChain).
  // This also re-syncs wagmi/AppKit to the wallet's actual network when they've drifted apart.
  const handleSourceChainChange = async (event: React.ChangeEvent<HTMLSelectElement>) => {
    const nextChainId = parseInt(event.target.value, 10);
    if (!nextChainId || nextChainId === chain?.id) return;
    try {
      await switchChainAsync({ chainId: nextChainId });
    } catch (err) {
      toast({
        status: 'error',
        title: 'Network switch failed',
        description: 'Approve the network switch in your wallet, or switch networks there manually.',
        duration: 5000,
        isClosable: true,
      });
    }
  };

  const inToken: TokenWithDecimalsDto | undefined = React.useMemo(() => {
    if (!!oracleConfigData && !!chain?.id && !!address) {
      let route = oracleConfigData.routes.find((route) => route.inToken.chainId === chain.id);
      //this makes liquid shit work if there are other exn routes
      if (!!selectedDestinationChain) {
        route = oracleConfigData.routes.find((route) => route.inToken.chainId === chain.id && route.outToken.chainId === selectedDestinationChain);
      }
      return route?.inToken;
    }
    return undefined;
  }, [oracleConfigData, chain, address, selectedDestinationChain]);

  const outToken: TokenWithDecimalsDto | undefined = React.useMemo(() => {
    if (!!oracleConfigData && selectedDestinationChain) {
      const route = oracleConfigData.routes.find((route) => route.outToken.chainId === selectedDestinationChain && route.inToken.chainId === chain?.id);
      return route?.outToken;
    }
    return undefined;
  }, [oracleConfigData, selectedDestinationChain, chain]);

  const {
    isLoading: isBalanceLoading,
    data: balanceData,
    refetch: refetchBalance,
  } = useQuery(['getAssetBalance', inToken, address], () => getAssetBalance(inToken!.assetType as StringAssetType, inToken!.address, inToken!.tokenId, publicClient!, address!), {
    enabled: !!publicClient && !!address && !!oracleConfigData && !!inToken,
  });

  useEffect(() => {
    const intervalId = setInterval(() => {
      if (!!publicClient && !!address && !!oracleConfigData && !!inToken) {
        refetchBalance();
      }
    }, 5000); // 5000 milliseconds = 5 seconds

    // Clear interval on component unmount
    return () => clearInterval(intervalId);
  }, [publicClient, address, oracleConfigData, inToken]);

  const [amount, setAmount] = React.useState<bigint>(0n);
  const [amountInputValid, setAmountInputValid] = React.useState<boolean>(false);
  const [isDirty, setIsDirty] = useState(false);
  //<LiquidShitLogo width={30} height={30}></LiquidShitLogo>
  const isLiquidShit: boolean = React.useMemo(() => {
    console.log(`InToken address: ${inToken?.address}`);
    return inToken?.address === '0x17098f04db67fdcf216f488f4aec0da71c0fc132';
  }, [inToken?.address]);

  const inTokenIsNative: boolean = useMemo(() => {
    return inToken?.assetType === StringAssetType.NATIVE;
  }, [inToken?.assetType]);

  const inFlowValid: boolean = useMemo(() => {
    if (!!inToken && !!outToken && !!amount && amountInputValid) {
      return true;
    }
    return false;
  }, [inToken, outToken, amount, amountInputValid]);

  const handleSubmit = () => {
    setIsDirty(true);
    if (inFlowValid) {
      dispatch(setInModalConfig({ inToken: inToken!, outToken: outToken!, amount: amount.toString() }));
      dispatch(openInModal());
      setIsDirty(false);
      setLastCleared(Date.now());
    }
  };

  const tokenAmountInputProps: TokenAmountInputProps = {
    decimals: inToken?.decimals ?? 18,
    balance: balanceData ? BigInt(balanceData) : undefined,
    onSubmit: (value: bigint) => {
      setAmount(value);
      handleSubmit();
    },
    isDisabled: noRoutes || !address,
    isDirty,
    gasAmount: 1000000000000000000n,
    isNative: inTokenIsNative,
    label: 'SAMA amount to transfer',
    onValidationChange: (isValid: boolean) => {
      setAmountInputValid(isValid);
    },
    onAmountChange: (value: bigint) => {
      setAmount(value);
    },
    lastCleared,
  };
  return (
    <>
      <VStack {...PANEL_PROPS}>
        <HStack {...PANEL_TOP_PROPS} background="gray.700" w="100%">
          <PanelTopSection isLoading={false} error={undefined} topText={address ? truncateAddress(address as string, 8) : '--'} bottomText="connected wallet" showRightDivider={true}>
            <Wallet size={16} color="#BC90F9"></Wallet>
          </PanelTopSection>
          <PanelTopSection isLoading={isBalanceLoading} error={undefined} topText={!!balanceData ? numberFormatter(formatUnits(BigInt(balanceData), inToken?.decimals ?? 18), true) : '--'} bottomText="balance" showRightDivider={false}>
            {isLiquidShit ? <LiquidShitLogo width={30} height={30}></LiquidShitLogo> : <SamaLogo width={20} height={20}></SamaLogo>}
          </PanelTopSection>
        </HStack>
        <VStack {...PANEL_BODY_PROPS}>
          <TokenAmountInput {...tokenAmountInputProps} />
          <Box h="16px"></Box>
          <Stack direction={{ base: 'column', md: 'row' }} w="100%">
            <Box flex="1">
              <FormControl>
                <FormLabel>Source Chain</FormLabel>
                <Select isDisabled={!address || isSwitchingChain} value={chain?.id ?? ''} onChange={handleSourceChainChange}>
                  {sourceOptions.map((source) => (
                    <option value={source.chainId} key={source.chainId}>
                      {source.name}
                    </option>
                  ))}
                </Select>
              </FormControl>
            </Box>
            <VStack spacing="0">
              <Box h={{ base: '0px', md: '20px' }}></Box>
              <Box flex="1"></Box>
              <Box padding="8px" display={{ base: 'none', md: 'block' }}>
                <Box display={{ base: 'block', md: 'none' }}>
                  <ChevronsDown size={24} color="#BC90F9"></ChevronsDown>
                </Box>
                <Box display={{ base: 'none', md: 'block' }}>
                  <ChevronsRight size={24} color="#BC90F9"></ChevronsRight>
                </Box>
              </Box>
              <Box flex="1"></Box>
            </VStack>
            <Box flex="1">
              <FormControl>
                <FormLabel>Destination Chain</FormLabel>
                <Select isDisabled onChange={(e) => setSelectedDestinationChain(parseInt(e.target.value))}>
                  {filteredDestinations.map((destination) => (
                    <option value={destination.chainId} key={destination.chainId}>
                      {destination.name}
                    </option>
                  ))}
                </Select>
              </FormControl>
            </Box>
          </Stack>
          <Box h="18px"></Box>
          <HStack spacing="0">
            <Box flex="1"></Box>
            <VStack spacing="0" alignContent="center">
              <EstimatedGasPrice inToken={inToken} outToken={outToken}></EstimatedGasPrice>
              <AddTokenToWallet address="0xe04f47ff45576249bc5083dfdf987e03d0550113" decimals={18} chainId={1} label="ETH"></AddTokenToWallet>
              <AddTokenToWallet address="0x0650c20d8b536da43818578071d43cddd8ffe854" decimals={18} chainId={4337} label="BEAM"></AddTokenToWallet>
              <AddTokenToWallet address="0x63228048121877a9e0f52020834a135074e8207c" decimals={18} chainId={8453} label="BASE"></AddTokenToWallet>

              <Link whiteSpace="nowrap" w="100%" color="whiteAlpha.600" fontSize="12px" lineHeight="18px" target="_blank" href="https://faucet.onbeam.com/">
                BEAM Faucet
              </Link>
            </VStack>
            <Box flex="1"></Box>
          </HStack>
          <Box h="28px"></Box>
          {isConnected ? (
            noRoutes ? (
              <Button isDisabled={true} w="100%">
                NO ROUTES
              </Button>
            ) : (
              <Button w="100%" onClick={handleSubmit} isDisabled={!inFlowValid && isDirty}>
                TRANSFER
              </Button>
            )
          ) : (
            <Button w="100%" leftIcon={<Wallet></Wallet>} onClick={() => openConnectModal({ view: 'Connect' })}>
              CONNECT
            </Button>
          )}
        </VStack>
      </VStack>
      <InModal />
    </>
  );
};
export default RoutingPanel;
