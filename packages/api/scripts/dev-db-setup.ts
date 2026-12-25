// packages/api/scripts/dev-db-setup.ts
import { AssetType } from "../src/generated/prisma/enums";
import { getPrismaClient } from "./common";

async function main() {
    const prisma = getPrismaClient();

    //add chain and set to dev contract
    const id = 2109;
    const initial = {
        id,
        name: "Exosama Network",
        confirmationsRequired: 5,
        publicRpcUrls: ["https://rpc.exosama.com"],
        privateRpcUrl: "https://rpc.exosama.com",
        indexerUrl: "https://moonsama2.squids.live/moonsama-bridge/graphql",
        iconUrl: "https://static.moonsama.com/networks/2109.svg",
        symbol: "SAMA",
        explorerUrl: "https://explorer.exosama.com",
        multicallAddress: "0x2fefc828e2fefde0c9f7740919c6a9139f886067",
        enabled: true,
        oracleDoesSummon: true,
        multiverseV3Address: "0x79b36e2f25dd566387a6e8d7d38c590f5013c9f9",
        multiverseV3WarehouseAddress: "0x7d61b7db8cd00a938dba1f97b74924c10c44bac9",
    };
    const updates = {
        multiverseV3Address: initial.multiverseV3Address,
        multiverseV3WarehouseAddress: initial.multiverseV3WarehouseAddress,
        privateRpcUrl: "https://rpc.exosama.com" //use public rpc in dev
    };

    const existing = await prisma.chain.findUnique({ where: { id } });

    if (!existing) {
        await prisma.chain.create({ data: initial });
        console.log(`Inserted new Chain with id=${id}`);
    } else {
        await prisma.chain.update({ where: { id }, data: updates });
        console.log(`Updated Chain id=${id} with new V3 addresses`);
    }

    //Add liquid shit collection
    const liquidShitAddress = "0x17098f04db67fdcf216f488f4aec0da71c0fc132"
    const liquidShitCollection = {
        chainId: 2109,
        address: liquidShitAddress,
        assetType: AssetType.ERC20,
        name: "Liquid Shit",
        realAddress: null,
        summonAddress: "0x17098f04db67fdcf216f488f4aec0da71c0fc132"
    };

    const existingCollection = await prisma.collection.findUnique({
        where: {
            chainId_address: {
                chainId: liquidShitCollection.chainId,
                address: liquidShitCollection.address
            }
        }
    });

    if (!existingCollection) {
        await prisma.collection.create({ data: liquidShitCollection });
        console.log(`Inserted Liquid Shit collection on chain ${liquidShitCollection.chainId}`);
    } else {
        console.log(`Liquid Shit collection already exists on chain ${liquidShitCollection.chainId}`);
    }

    //Add liquid shit token
    const liquidShitToken = {
        chainId: 2109,
        collectionAddress: liquidShitAddress,
        tokenId: 0,
        decimals: 18,
        symbol: "LS",
    };

    const existingToken = await prisma.token.findUnique({
        where: {
            chainId_collectionAddress_tokenId: {
                chainId: liquidShitToken.chainId,
                collectionAddress: liquidShitToken.collectionAddress,
                tokenId: liquidShitToken.tokenId
            }
        }
    });

    if (!existingToken) {
        await prisma.token.create({ data: liquidShitToken });
        console.log(`Inserted Liquid Shit token on chain ${liquidShitToken.chainId}`);
    } else {
        console.log(`Liquid Shit token already exists on chain ${liquidShitToken.chainId}`);
    }

    const token = existingToken ?? await prisma.token.findUnique({
        where: {
            chainId_collectionAddress_tokenId: {
                chainId: liquidShitToken.chainId,
                collectionAddress: liquidShitToken.collectionAddress,
                tokenId: liquidShitToken.tokenId
            }
        }
    });

    //LIQUID SHIT ROUTE
    const existingRoute = await prisma.route.findFirst({
        where: {
            inChainId: 2109,
            inCollectionAddress: liquidShitAddress,
            outChainId: 2109,
            outCollectionAddress: liquidShitAddress,
        }
    });

    if (!existingRoute) {
        await prisma.route.create({
            data: {
                inChainId: token!.chainId,
                inCollectionAddress: token!.collectionAddress,
                inTokenId: token!.tokenId,
                outChainId: token!.chainId,
                outCollectionAddress: token!.collectionAddress,
                outTokenId: token!.tokenId,
            }
        });
        console.log(`Inserted Liquid Shit route on chain ${token!.chainId}`);
    } else {
        console.log(`Liquid Shit route already exists`);
    }

    await prisma.$disconnect();
}
main()