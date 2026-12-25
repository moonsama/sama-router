-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- CreateEnum
CREATE TYPE "collection_entity_assettype_enum" AS ENUM ('NONE', 'NATIVE', 'ERC20', 'ERC721', 'ERC1155');

-- CreateTable
CREATE TABLE "asset_entity" (
    "inHash" VARCHAR NOT NULL,
    "amount" VARCHAR NOT NULL,
    "oracleDoesSummon" BOOLEAN NOT NULL,
    "inSalt" VARCHAR NOT NULL,
    "inPending" BOOLEAN NOT NULL,
    "inExpiration" TIMESTAMPTZ(6) NOT NULL,
    "inTransactionHash" VARCHAR,
    "inTransactionTime" TIMESTAMP(6),
    "outPending" BOOLEAN NOT NULL,
    "outConfirmed" BOOLEAN NOT NULL,
    "outExpiration" TIMESTAMPTZ(6),
    "outTransactionHash" VARCHAR,
    "outTransactionTime" TIMESTAMP(6),
    "outOracleSummonTransactionStatus" VARCHAR,
    "account" VARCHAR NOT NULL,
    "modifiedAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "inChainId" INTEGER NOT NULL,
    "inCollectionAddress" VARCHAR NOT NULL,
    "inTokenId" INTEGER NOT NULL,
    "outChainId" INTEGER,
    "outCollectionAddress" VARCHAR,
    "outTokenId" INTEGER,
    "inConfirmed" BOOLEAN NOT NULL,
    "inConfirmationsRequired" INTEGER NOT NULL DEFAULT 1,
    "inFailed" BOOLEAN NOT NULL,
    "outConfirmationsRequired" INTEGER NOT NULL,
    "outFailed" BOOLEAN NOT NULL,
    "inConfirmedBlocks" INTEGER,
    "outConfirmedBlocks" INTEGER,

    CONSTRAINT "PK_6e6c72468eaa6578356e77433be" PRIMARY KEY ("inHash")
);

-- CreateTable
CREATE TABLE "chain_entity" (
    "id" INTEGER NOT NULL,
    "name" VARCHAR NOT NULL,
    "indexerUrl" VARCHAR,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "oracleDoesSummon" BOOLEAN NOT NULL DEFAULT false,
    "multiverseV3Address" VARCHAR NOT NULL,
    "multiverseV3WarehouseAddress" VARCHAR NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmationsRequired" INTEGER NOT NULL,
    "iconUrl" VARCHAR,
    "symbol" VARCHAR,
    "explorerUrl" VARCHAR,
    "multicallAddress" VARCHAR,
    "publicRpcUrls" VARCHAR[] DEFAULT ARRAY[]::VARCHAR[],
    "privateRpcUrl" VARCHAR,
    "blockTimeSeconds" INTEGER NOT NULL DEFAULT 1,
    "coinGeckoId" VARCHAR,
    "nativeTokenUsdValue" DECIMAL(18,8),
    "currentGasPriceUpdatedAt" TIMESTAMPTZ(6),
    "nativeTokenUsdValueUpdatedAt" TIMESTAMPTZ(6),
    "currentGasPriceGwei" VARCHAR,

    CONSTRAINT "PK_727bd04fbc05cee615f89b07fd1" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "collection_entity" (
    "chainId" INTEGER NOT NULL,
    "address" VARCHAR NOT NULL,
    "assetType" "collection_entity_assettype_enum" NOT NULL,
    "name" VARCHAR NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "realAddress" VARCHAR,
    "summonAddress" VARCHAR NOT NULL,

    CONSTRAINT "PK_165a893f1707d0f9fb379d13e7e" PRIMARY KEY ("chainId","address")
);

-- CreateTable
CREATE TABLE "in_log_entity" (
    "uuid" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "inHash" VARCHAR NOT NULL,
    "inToken" VARCHAR NOT NULL,
    "outToken" VARCHAR NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PK_514fe6f35a39bc5c3fb6a19f654" PRIMARY KEY ("uuid")
);

-- CreateTable
CREATE TABLE "nonce_entity" (
    "account" VARCHAR NOT NULL,
    "nonce" VARCHAR,
    "expiry" TIMESTAMPTZ(6),

    CONSTRAINT "PK_bb45add81f5e225c809aad3b348" PRIMARY KEY ("account")
);

-- CreateTable
CREATE TABLE "out_log_entity" (
    "uuid" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "inHash" VARCHAR NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PK_614fdda32477e12ba8cc8e449f1" PRIMARY KEY ("uuid")
);

-- CreateTable
CREATE TABLE "route_entity" (
    "uuid" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "inChainId" INTEGER NOT NULL,
    "inCollectionAddress" VARCHAR NOT NULL,
    "inTokenId" INTEGER NOT NULL,
    "outChainId" INTEGER NOT NULL,
    "outCollectionAddress" VARCHAR NOT NULL,
    "outTokenId" INTEGER NOT NULL,

    CONSTRAINT "PK_f55c9e4b351538b8e2b29fdd064" PRIMARY KEY ("uuid")
);

-- CreateTable
CREATE TABLE "token_entity" (
    "chainId" INTEGER NOT NULL,
    "collectionAddress" VARCHAR NOT NULL,
    "tokenId" INTEGER NOT NULL,
    "decimals" INTEGER NOT NULL,
    "symbol" VARCHAR,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PK_e67bb54e5fd417910f02ce9a79d" PRIMARY KEY ("chainId","collectionAddress","tokenId")
);

-- CreateIndex
CREATE UNIQUE INDEX "UQ_fbc381bb8b60a13808258469a17" ON "asset_entity"("inSalt");

-- CreateIndex
CREATE UNIQUE INDEX "UQ_03635c9f866b72f828ae5fd964a" ON "chain_entity"("name");

-- CreateIndex
CREATE UNIQUE INDEX "UQ_0bf3c3aa50aaaa5bde832ba85dd" ON "chain_entity"("privateRpcUrl");

-- AddForeignKey
ALTER TABLE "asset_entity" ADD CONSTRAINT "FK_5ca1be18bdfd600611c68d82fdc" FOREIGN KEY ("outChainId", "outCollectionAddress", "outTokenId") REFERENCES "token_entity"("chainId", "collectionAddress", "tokenId") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "asset_entity" ADD CONSTRAINT "FK_b347cc4eed14592cd028b347a95" FOREIGN KEY ("inChainId", "inCollectionAddress", "inTokenId") REFERENCES "token_entity"("chainId", "collectionAddress", "tokenId") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "collection_entity" ADD CONSTRAINT "FK_b6a1f22888f2ae92ef77820e22b" FOREIGN KEY ("chainId") REFERENCES "chain_entity"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "route_entity" ADD CONSTRAINT "FK_5a8d76f19c568cf7baf575c7ab1" FOREIGN KEY ("inChainId", "inCollectionAddress", "inTokenId") REFERENCES "token_entity"("chainId", "collectionAddress", "tokenId") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "route_entity" ADD CONSTRAINT "FK_e1261344b34d8d41050d32d9f6b" FOREIGN KEY ("outChainId", "outCollectionAddress", "outTokenId") REFERENCES "token_entity"("chainId", "collectionAddress", "tokenId") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "token_entity" ADD CONSTRAINT "FK_e0dde044e411793cdf3407bde94" FOREIGN KEY ("chainId", "collectionAddress") REFERENCES "collection_entity"("chainId", "address") ON DELETE NO ACTION ON UPDATE NO ACTION;

