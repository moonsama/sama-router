import React, { useCallback } from 'react';
import { Link, useToast } from '@chakra-ui/react';
import { useAccount, useWalletClient } from 'wagmi';

interface AddTokenToWalletProps {
  chainId: number;
  address: string;
  decimals: number;
  label?: string
}

const AddTokenToWallet: React.FC<AddTokenToWalletProps> = ({ chainId, address, decimals, label }) => {
  const { data: walletClient, isError, isLoading } = useWalletClient();
  const { chain } = useAccount();
  const toast = useToast();

  const handleAddToken = useCallback(
    (event: React.MouseEvent<HTMLAnchorElement, MouseEvent>) => {
      event.preventDefault();

      if (isLoading) {
        toast({
          title: 'Loading',
          description: 'Please wait...',
          status: 'info',
          duration: 3000,
          isClosable: true,
        });
        return;
      }

      if (isError || !walletClient || !chain?.id) {
        toast({
          title: 'Error',
          description: 'You must connect a wallet.',
          status: 'error',
          duration: 5000,
          isClosable: true,
        });
        return;
      }

      if (chain.id !== chainId) {
        toast({
          title: 'Network Mismatch',
          description: 'You must change network.',
          status: 'warning',
          duration: 5000,
          isClosable: true,
        });
        return;
      }
      walletClient.watchAsset({
        type: 'ERC20',
        options: {
          address,
          decimals,
          symbol: 'SAMA',
          image: 'https://raw.githubusercontent.com/nico-ma1/Exosama-Network-Brand/main/sama-token.svg',
        },
      });
      // walletClient.
    },
    [isLoading, isError, walletClient, chain, chainId, toast]
  );

  return (
    <Link href="#" onClick={handleAddToken} whiteSpace="nowrap" w="100%" color="whiteAlpha.600" fontSize="12px" lineHeight="18px">
      Add $SAMA to wallet {label}
    </Link>
  );
};

export default AddTokenToWallet;
