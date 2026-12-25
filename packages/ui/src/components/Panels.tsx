/** @format */

// appkit-button and appkit-account-button are web components registered globally by createAppKit()
declare global {
  namespace JSX {
    interface IntrinsicElements {
      'appkit-button': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement>;
      'appkit-account-button': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement> & { balance?: boolean }, HTMLElement>;
    }
  }
}

import { Box, Button, HStack, Stack, VStack } from '@chakra-ui/react';
import { useAppKit } from '@reown/appkit/react';
import React from 'react';
import { useAccount } from 'wagmi';
import RoutingPanel from './RoutingPanel';
import SamaLogo from './SamaLogo';
import TransactionsPanel from './TransactionsPanel';

export type PanelsProps = React.FC<{}>;

const Panels: PanelsProps = ({}) => {
  const { isConnected } = useAccount();
  const { open: openConnectModal } = useAppKit();
  return (
    <VStack spacing="0" maxW="1200px" margin="auto" fontSize="16px" lineHeight="24px" fontWeight="400" paddingBottom="40px">
      <VStack spacing="0" w="100%">
        <HStack spacing="0" w="100%" paddingTop={{ base: '11px', md: '40px' }}>
          <Box flex="1"></Box>
          {isConnected ? (
            <appkit-account-button balance="hide" />
          ) : (
            <Button colorScheme="purple" onClick={() => openConnectModal({ view: 'Connect' })}>
              Connect Wallet
            </Button>
          )}
        </HStack>
        <Box h="100px"></Box>
        <SamaLogo width={24} height={24}></SamaLogo>
        <Box h="12px"></Box>
        <Box color="purple.200" fontSize="30px" lineHeight="120%" fontFamily="Orbitron" fontWeight="600">
          SAMA Router
        </Box>
        <Box h="16px"></Box>
        <Box maxW="600px" color="gray.400" fontFamily="Rubik">
          Select an amount and the destination chain where you want to send your SAMA. You have to claim the transaction on the destination side and pay for the gas. Gas price can be high.
        </Box>
        <Box h="48px"></Box>
      </VStack>
      <Stack align="start" direction={{ base: 'column', md: 'row' }} spacing="16px" w="100%">
        <RoutingPanel />
        <TransactionsPanel />
      </Stack>
    </VStack>
  );
};

export default Panels;
