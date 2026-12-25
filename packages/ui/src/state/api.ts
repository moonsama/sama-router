import { emptyApi as api } from './emptyApi';
const injectedRtkApi = api.injectEndpoints({
  endpoints: (build) => ({
    oracleControllerConfig: build.query<OracleControllerConfigApiResponse, OracleControllerConfigApiArg>({
      query: () => ({ url: `/api/v1/oracle/config` }),
    }),
    oracleControllerTransactionHistory: build.query<OracleControllerTransactionHistoryApiResponse, OracleControllerTransactionHistoryApiArg>({
      query: (queryArg) => ({ url: `/api/v1/oracle/transaction-history/${queryArg.account}` }),
    }),
    oracleControllerInStart: build.mutation<OracleControllerInStartApiResponse, OracleControllerInStartApiArg>({
      query: (queryArg) => ({ url: `/api/v1/oracle/in-start`, method: 'PUT', body: queryArg.oracleInStartRequestDto }),
    }),
    oracleControllerInConfirm: build.mutation<OracleControllerInConfirmApiResponse, OracleControllerInConfirmApiArg>({
      query: (queryArg) => ({ url: `/api/v1/oracle/in-confirm`, method: 'PUT', body: queryArg.oracleInConfirmRequestDto }),
    }),
    oracleControllerOutStart: build.mutation<OracleControllerOutStartApiResponse, OracleControllerOutStartApiArg>({
      query: (queryArg) => ({ url: `/api/v1/oracle/out-start`, method: 'PUT', body: queryArg.oracleOutStartRequestDto }),
    }),
    oracleControllerOutConfirm: build.mutation<OracleControllerOutConfirmApiResponse, OracleControllerOutConfirmApiArg>({
      query: (queryArg) => ({ url: `/api/v1/oracle/out-confirm`, method: 'PUT', body: queryArg.oracleOutConfirmRequestDto }),
    }),
    nonceControllerGenerateNonce: build.mutation<NonceControllerGenerateNonceApiResponse, NonceControllerGenerateNonceApiArg>({
      query: (queryArg) => ({ url: `/api/v1/nonce/create-nonce`, method: 'PUT', body: queryArg.createNonceRequestDto }),
    }),
  }),
  overrideExisting: false,
});
export { injectedRtkApi as api };
export type OracleControllerConfigApiResponse = /** status 200 Oracle Config */ OracleConfigResponseDto;
export type OracleControllerConfigApiArg = void;
export type OracleControllerTransactionHistoryApiResponse = /** status 200 TransactionHistoryResponseDto */ TransactionHistoryResponseDto;
export type OracleControllerTransactionHistoryApiArg = {
  /** Wallet address */
  account: string;
};
export type OracleControllerInStartApiResponse = /** status 200 OracleInStartResponseDto */ OracleInStartResponseDto;
export type OracleControllerInStartApiArg = {
  oracleInStartRequestDto: OracleInStartRequestDto;
};
export type OracleControllerInConfirmApiResponse = /** status 200 OracleInConfirmResponseDto */ OracleInConfirmResponseDto;
export type OracleControllerInConfirmApiArg = {
  oracleInConfirmRequestDto: OracleInConfirmRequestDto;
};
export type OracleControllerOutStartApiResponse = /** status 200 OracleInStartResponseDto */ OracleInStartResponseDto;
export type OracleControllerOutStartApiArg = {
  oracleOutStartRequestDto: OracleOutStartRequestDto;
};
export type OracleControllerOutConfirmApiResponse = /** status 200 Oracle Config */ OracleInConfirmResponseDto;
export type OracleControllerOutConfirmApiArg = {
  oracleOutConfirmRequestDto: OracleOutConfirmRequestDto;
};
export type NonceControllerGenerateNonceApiResponse = /** status 200 CreateNonceResponseDto */ CreateNonceResponseDto;
export type NonceControllerGenerateNonceApiArg = {
  createNonceRequestDto: CreateNonceRequestDto;
};
export type OracleChainConfigResponseDto = {
  chainId: number;
  name: string;
  multiverseV3Address: string;
  multiverseV3WarehouseAddress: string;
  iconUrl: string;
  symbol: string;
  publicRpcUrls: any[];
  explorerUrl: string;
  multicallAddress: string | null;
  nativeTokenUsdValue: string | null;
  currentGasPriceUpdatedAt: number | null;
  nativeTokenUsdValueUpdatedAt: number | null;
  currentGasPriceGwei: string | null;
  blockTimeSeconds: number;
  confirmationsRequired: number;
};
export type TokenWithDecimalsDto = {
  chainId: number;
  assetType: 'NONE' | 'NATIVE' | 'ERC20' | 'ERC721' | 'ERC1155';
  address: string;
  tokenId: number;
  decimals: number;
};
export type OracleRouteConfigResponseDto = {
  inToken: TokenWithDecimalsDto;
  outToken: TokenWithDecimalsDto;
};
export type OracleConfigResponseDto = {
  chains: OracleChainConfigResponseDto[];
  routes: OracleRouteConfigResponseDto[];
  nonceMessagePrefix: string;
};
export type TransactionHistoryTransactionResponseDto = {
  inHash: string;
  inToken: TokenWithDecimalsDto;
  outToken: TokenWithDecimalsDto;
  oracleDoesSummon: boolean;
  amount: string;
  inPending: boolean;
  inConfirmed: boolean;
  inConfirmationsRequired: number;
  inConfirmedBlocks: number | null;
  inFailed: boolean;
  inTransactionHash: string | null;
  inTransactionTime: number | null;
  outPending: boolean;
  outConfirmed: boolean;
  outConfirmationsRequired: number;
  outConfirmedBlocks: number | null;
  outOracleSummonTransactionStatus: ('QUEUED' | 'ERROR' | 'IN_PROGRESS' | 'SUCCESS') | null;
  outFailed: boolean;
  outTransactionHash: string | null;
  outTransactionTime: number | null;
  createdAt: number;
};
export type TransactionHistoryResponseDto = {
  transactions: TransactionHistoryTransactionResponseDto[];
};
export type OracleInStartResponseDto = {
  inHash: string;
  payload: string;
  signature: string;
  inConfirmationsRequired: number;
  outConfirmationsRequired: number;
  oracleDoesSummon: boolean;
};
export type TokenDto = {
  chainId: number;
  assetType: 'NONE' | 'NATIVE' | 'ERC20' | 'ERC721' | 'ERC1155';
  address: string;
  tokenId: number;
};
export type OracleInStartRequestDto = {
  inToken: TokenDto;
  outToken: TokenDto;
  amount: string;
  account: string;
  signedMessage: string;
};
export type OracleInConfirmResponseDto = {
  pending: boolean;
  confirmed: boolean;
};
export type OracleInConfirmRequestDto = {
  inHash: string;
};
export type OracleOutStartRequestDto = {
  inHash: string;
};
export type OracleOutConfirmRequestDto = {
  inHash: string;
};
export type CreateNonceResponseDto = {
  nonce: string;
};
export type CreateNonceRequestDto = {
  account: string;
  'g-recaptcha-response': string;
};
export const { useOracleControllerConfigQuery, useOracleControllerTransactionHistoryQuery, useOracleControllerInStartMutation, useOracleControllerInConfirmMutation, useOracleControllerOutStartMutation, useOracleControllerOutConfirmMutation, useNonceControllerGenerateNonceMutation } = injectedRtkApi;
