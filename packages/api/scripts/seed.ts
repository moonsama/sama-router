import { getPrismaClient } from "./common";

const CHAIN_ID = 2109;
const COLLECTION_ADDRESS = "0x17098f04db67fdcf216f488f4aec0da71c0fc132";
async function main() {
    const prisma = getPrismaClient();

    try {
        const totalChains = await prisma.chain.count();
        let chainExists = false;

        if (totalChains === 0) {
            await prisma.chain.create({
                data: {
                    id: CHAIN_ID,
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
                },
            });
            console.log("Inserted baseline chain");
            chainExists = true;
        } else {
            const existingChain = await prisma.chain.findUnique({ where: { id: CHAIN_ID } });
            chainExists = !!existingChain;
            if (chainExists) {
                console.log("Chain already exists, skipping");
            } else {
                console.log("Chains already exist and baseline chain is missing, skipping chain insert");
            }
        }

        if (!chainExists) {
            console.log("Skipping baseline collection/token/route because baseline chain is unavailable");
            return;
        }

        const existingCollection = await prisma.collection.findUnique({
            where: {
                chainId_address: {
                    chainId: CHAIN_ID,
                    address: COLLECTION_ADDRESS,
                },
            },
        });

        if (!existingCollection) {
            await prisma.collection.create({
                data: {
                    chainId: CHAIN_ID,
                    address: COLLECTION_ADDRESS,
                    assetType: "ERC20",
                    name: "Liquid Shit",
                    realAddress: null,
                    summonAddress: COLLECTION_ADDRESS,
                },
            });
            console.log("Inserted baseline collection");
        } else {
            console.log("Collection already exists, skipping");
        }

        const existingToken = await prisma.token.findUnique({
            where: {
                chainId_collectionAddress_tokenId: {
                    chainId: CHAIN_ID,
                    collectionAddress: COLLECTION_ADDRESS,
                    tokenId: 0,
                },
            },
        });

        if (!existingToken) {
            await prisma.token.create({
                data: {
                    chainId: CHAIN_ID,
                    collectionAddress: COLLECTION_ADDRESS,
                    tokenId: 0,
                    decimals: 18,
                    symbol: "LS",
                },
            });
            console.log("Inserted baseline token");
        } else {
            console.log("Token already exists, skipping");
        }

        const existingRoute = await prisma.route.findFirst({
            where: {
                inChainId: CHAIN_ID,
                inCollectionAddress: COLLECTION_ADDRESS,
                inTokenId: 0,
                outChainId: CHAIN_ID,
                outCollectionAddress: COLLECTION_ADDRESS,
                outTokenId: 0,
            },
        });

        if (!existingRoute) {
            await prisma.route.create({
                data: {
                    inChainId: CHAIN_ID,
                    inCollectionAddress: COLLECTION_ADDRESS,
                    inTokenId: 0,
                    outChainId: CHAIN_ID,
                    outCollectionAddress: COLLECTION_ADDRESS,
                    outTokenId: 0,
                },
            });
            console.log("Inserted baseline route");
        } else {
            console.log("Route already exists, skipping");
        }
    } finally {
        await prisma.$disconnect();
    }
}

main().catch((error) => {
    console.error("Seed failed", error);
    process.exit(1);
});