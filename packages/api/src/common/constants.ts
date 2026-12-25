export enum StringAssetType {
    NONE = 'NONE',
    NATIVE = 'NATIVE',
    ERC20 = 'ERC20',
    ERC721 = 'ERC721',
    ERC1155 = 'ERC1155'
}

export enum AssetType {
    NONE = 0,
    NATIVE = 1,
    ERC20 = 2,
    ERC721 = 3,
    ERC1155 = 4
}

export enum TransactionStatus {
    QUEUED = 'QUEUED',
    ERROR = 'ERROR',
    IN_PROGRESS = 'IN_PROGRESS',
    SUCCESS = 'SUCCESS',
}

export const CALLDATA_EXPIRATION_MS = 1000 * 60 * 5; // 5 minutes
export const NONCE_VALIDITY_PERIOD_MS = 1000 * 60 * 1; // 1 minutes
export const NONCE_MESSAGE_PREFIX = "Sign this message to confirm your wallet. Nonce: "