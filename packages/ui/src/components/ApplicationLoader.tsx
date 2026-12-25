import { Alert, AlertDescription, AlertIcon, AlertTitle, Box, Fade, Spinner } from '@chakra-ui/react';
import { WagmiAdapter } from '@reown/appkit-adapter-wagmi';
import { defineChain, type AppKitNetwork } from '@reown/appkit/networks';
import { createAppKit } from '@reown/appkit/react';
import { QueryClient as TanQueryClient, QueryClientProvider as TanQueryClientProvider } from '@tanstack/react-query';
import React, { ReactNode, useEffect, useMemo, useState } from 'react';
import { WagmiProvider, type Config } from 'wagmi';
import { rtkQueryErrorFormatter } from '../common/helper';
import { OracleConfigContext } from '../hooks/useOracleConfig';
import { OracleChainConfigResponseDto, useOracleControllerConfigQuery } from '../state/api';
import { BlockNumberManager } from './BlockNumberManager';

const PROJECT_ID = 'b1e89f73c773f15a194b56fb221dee0d';

export function chainDtoToViemChain(c: OracleChainConfigResponseDto): AppKitNetwork {
  return defineChain({
    id: c.chainId,
    caipNetworkId: `eip155:${c.chainId}`,
    chainNamespace: 'eip155',
    name: c.name,
    nativeCurrency: {
      decimals: 18,
      name: c.name,
      symbol: c.symbol ?? '',
    },
    rpcUrls: {
      default: { http: [c?.publicRpcUrls?.[0] ?? 'https://rpc.exosama.com'] },
    },
    blockExplorers: {
      default: { name: 'Block Explorer', url: c?.explorerUrl ?? 'https://explorer.exosama.com' },
    },
    contracts: {},
  });
}

interface ApplicationLoaderProps {
  children: ReactNode;
}
const tanQueryClient = new TanQueryClient();

// Inner component - only mounted once chains are guaranteed, so createAppKit runs once.
const WagmiReownSetup: React.FC<{ chains: AppKitNetwork[]; defaultNetwork?: AppKitNetwork; chainImages: Record<number, string>; children: ReactNode }> = ({ chains, defaultNetwork, chainImages, children }) => {
  const [wagmiConfig] = useState(() => {
    const wagmiAdapter = new WagmiAdapter({
      projectId: PROJECT_ID,
      networks: chains as [AppKitNetwork, ...AppKitNetwork[]],
    });

    createAppKit({
      adapters: [wagmiAdapter],
      networks: chains as [AppKitNetwork, ...AppKitNetwork[]],
      defaultNetwork,
      projectId: PROJECT_ID,
      chainImages,
      themeMode: 'dark',
      themeVariables: {
        '--w3m-accent': '#6E0DF2',
        '--w3m-color-mix': '#1A202C',
        '--w3m-color-mix-strength': 25,
        '--w3m-border-radius-master': '2px',
        '--w3m-font-family': 'Rubik',
        '--w3m-z-index': 1500,
      },
      features: {
        analytics: false,
        email: false,
        socials: false,
        onramp: false,
        swaps: false,
        send: false,
      },
    });
    return wagmiAdapter.wagmiConfig;
  });

  return (
    <WagmiProvider config={wagmiConfig as unknown as Config}>
      <TanQueryClientProvider client={tanQueryClient}>{children}</TanQueryClientProvider>
    </WagmiProvider>
  );
};

const ApplicationLoader: React.FC<ApplicationLoaderProps> = ({ children }) => {
  const [imagesLoaded, setImagesLoaded] = useState(false);
  const oracleConfigQuery = useOracleControllerConfigQuery();
  // const servicesQuery = useGetServicesQuery();

  const essentialQueries = [oracleConfigQuery];
  //TO DO add services menu
  //  const optionalQueries = [servicesQuery];

  const isErrorInEssentials = essentialQueries.some((query) => query.isError);
  const isLoadingEssential = essentialQueries.some((query) => query.isLoading);
  const isLoadingOptional = false;

  const imageUrls: string[] = useMemo(() => {
    let results: string[] = [];
    if (!!oracleConfigQuery.data) {
      results = [...results, ...oracleConfigQuery.data.chains.map((c) => c.iconUrl).filter((icon): icon is string => Boolean(icon))];
    }

    return results;
  }, [isLoadingEssential, isLoadingOptional]);

  useEffect(() => {
    if (!isLoadingEssential && !isLoadingOptional) {
      const imageLoadPromises = imageUrls.map((url) => {
        return new Promise((resolve) => {
          const img = new Image();
          img.src = url;
          img.onload = () => resolve(true);
          img.onerror = () => resolve(false);
        });
      });
      Promise.allSettled(imageLoadPromises).then(() => {
        setImagesLoaded(true);
      });
    }
  }, [isLoadingEssential, isLoadingOptional]);

  // Show an error if there's a problem with essential queries
  if (isErrorInEssentials) {
    const errorQuery = essentialQueries.find((query) => query.isError);
    return (
      <Alert status="error" variant="subtle" flexDirection="column" alignItems="center" justifyContent="center" textAlign="center" marginTop={{ base: '11px', md: '40px' }}>
        <AlertIcon boxSize="40px" mr={0} />
        <AlertTitle mt={4} mb={1} fontSize="lg">
          An error occurred!
        </AlertTitle>
        <AlertDescription maxWidth="sm">There was an error loading the router configuration. Please refresh and try again. {rtkQueryErrorFormatter(errorQuery!.error)}</AlertDescription>
      </Alert>
    );
  }

  // If essential queries are still loading or the optional query (servicesQuery) is still loading, show the loader
  if (isLoadingEssential || isLoadingOptional || !!!oracleConfigQuery.data || !imagesLoaded) {
    return (
      <Box display="flex" alignItems="center" justifyContent="center" height="100vh">
        <Spinner size="xl" />
      </Box>
    );
  }

  const chainInputs: AppKitNetwork[] = [];
  const chainImages: Record<number, string> = {};
  for (const c of oracleConfigQuery.data.chains) {
    chainInputs.push(chainDtoToViemChain(c));
    if (c.iconUrl) chainImages[c.chainId] = c.iconUrl;
  }

  //type guard for non empty array to match rainbowkit type
  if (!isNonEmptyArray(chainInputs)) {
    return (
      <Alert status="error" variant="subtle" flexDirection="column" alignItems="center" justifyContent="center" textAlign="center" marginTop={{ base: '100px', md: '100px' }}>
        <AlertIcon boxSize="40px" mr={0} />
        <AlertTitle mt={4} mb={1} fontSize="lg">
          An error occurred!
        </AlertTitle>
        <AlertDescription maxWidth="sm">No chains configured.</AlertDescription>
      </Alert>
    );
  }

  // Default AppKit's active network to the first source chain (smallest chainId among route
  // inTokens) instead of relying on the chains array order, which otherwise picks an arbitrary
  // network (e.g. a destination-only chain) and desyncs the displayed source chain from the wallet.
  const sourceChainIds = oracleConfigQuery.data.routes.map((r) => r.inToken.chainId);
  const defaultSourceChainId = sourceChainIds.length > 0 ? Math.min(...sourceChainIds) : undefined;
  const defaultNetwork = defaultSourceChainId != null ? chainInputs.find((c) => Number(c.id) === defaultSourceChainId) : undefined;

  return (
    <WagmiReownSetup chains={chainInputs} defaultNetwork={defaultNetwork} chainImages={chainImages}>
      <>
        {/* Render images off-screen */}
        <Box style={{ position: 'absolute', left: '-9999px', height: '1px', overflow: 'hidden' }}>
          {imageUrls.map((url) => (
            <img key={url} src={url} alt="" />
          ))}
        </Box>

        {/* Your main component content */}
      </>
      <OracleConfigContext.Provider value={oracleConfigQuery.data}>
        <BlockNumberManager chains={chainInputs as any}></BlockNumberManager>

        <Fade in={true} transition={{ enter: { duration: 0.2 } }}>
          {children}
        </Fade>
      </OracleConfigContext.Provider>
    </WagmiReownSetup>
  );
};

export default ApplicationLoader;
function isNonEmptyArray<T>(array: T[]): array is [T, ...T[]] {
  return array.length > 0;
}
