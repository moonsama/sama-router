import { ApolloClient, HttpLink, InMemoryCache, gql } from "@apollo/client/core";
import fetch from "cross-fetch";
import { formatUnits } from "ethers";
import type { Chain } from "../src/generated/prisma/client";
import { getSummonHash } from "../src/oracle/oracle.utils";
import { getPrismaClient } from "./common";

const PAGE_SIZE = 500;

type Op = {
    operationHash: string;
    operationType: "BURNSTAKE" | "SUMMON" | string;
    amount: string;
    owner: { address: string };
    transaction: { hash: string; time: string };
    portalContract: { address: string; chain: string };
    asset: {
        assetId: string;
        collection: { assetAddress: string; assetType: string };
    };
};

const prisma = getPrismaClient();

function buildClient(uri: string) {
    return new ApolloClient({
        link: new HttpLink({ uri, fetch }),
        cache: new InMemoryCache({ addTypename: false }),
        defaultOptions: { query: { fetchPolicy: "no-cache", errorPolicy: "all" } },
        ssrMode: false,
    });
}

function logGqlError(e: any, ctx: string) {
    console.error(`\n[${ctx}] GraphQL error:`);
    if (e?.networkError) {
        const ne: any = e.networkError;
        if (ne.statusCode) console.error(`  status: ${ne.statusCode}`);
        if (ne.result?.errors) {
            for (const err of ne.result.errors) console.error(`  ${JSON.stringify(err)}`);
        } else if (ne.bodyText) {
            console.error(`  body: ${ne.bodyText}`);
        }
    }
    if (e?.graphQLErrors?.length) {
        for (const err of e.graphQLErrors) console.error(`  ${JSON.stringify(err)}`);
    }
    if (!e?.networkError && !e?.graphQLErrors?.length) {
        console.error(`  ${e?.message ?? e}`);
    }
}

async function fetchAllOps(
    client: ReturnType<typeof buildClient>,
    chain: Chain,
    opType: "BURNSTAKE" | "SUMMON",
): Promise<Op[]> {
    const all: Op[] = [];
    let offset = 0;
    while (true) {
        let res;
        try {
            res = await client.query({
                query: gql`{
  portalOperations(
    where: {
      operationType_eq: ${opType},
      portalContract: {
        chain_eq: C${chain.id},
        address_eq: "${chain.multiverseV3Address}"
      }
    },
    limit: ${PAGE_SIZE},
    offset: ${offset},
    orderBy: id_ASC
  ) {
    operationHash
    operationType
    amount
    owner { address }
    transaction { hash time }
    portalContract { address chain }
    asset {
      assetId
      collection { assetAddress assetType }
    }
  }
}`,
            });
        } catch (e) {
            logGqlError(e, `${chain.name}(${chain.id}) ${opType} offset=${offset}`);
            throw e;
        }
        const page: Op[] = res?.data?.portalOperations ?? [];
        all.push(...page);
        if (page.length < PAGE_SIZE) break;
        offset += PAGE_SIZE;
    }
    return all;
}

function formatAmount(amount: bigint, assetType: string, decimals: number | null): string {
    if (assetType === "ERC721" || assetType === "ERC1155") {
        return `${amount.toString()} units`;
    }
    return formatUnits(amount, decimals ?? 18);
}

function decimalsKey(chainId: number, collectionAddress: string, tokenId: number): string {
    return `${chainId}:${collectionAddress.toLowerCase()}:${tokenId}`;
}

async function main() {
    const chains = await prisma.chain.findMany({
        where: { enabled: true, indexerUrl: { not: null } },
        orderBy: { id: "asc" },
    });

    const tokens = await prisma.token.findMany({
        select: { chainId: true, collectionAddress: true, tokenId: true, decimals: true },
    });
    const decimalsByToken = new Map<string, number>();
    for (const t of tokens) {
        decimalsByToken.set(decimalsKey(t.chainId, t.collectionAddress, t.tokenId), t.decimals);
    }
    const lookupDecimals = (chainId: number, collectionAddress: string, assetId: string): number =>
        decimalsByToken.get(decimalsKey(chainId, collectionAddress, parseInt(assetId))) ?? 18;

    console.log("=== Reconcile (phantom-summon audit) ===");
    console.log(`Generated: ${new Date().toISOString()}`);
    console.log(`Chains:    ${chains.map((c) => `${c.name}(${c.id})`).join(", ")}`);
    console.log("");

    type SummonRow = { chain: Chain; op: Op };
    const expectedSummonHashes = new Set<string>();
    const summons: SummonRow[] = [];
    let totalBurns = 0;
    let totalSummons = 0;

    for (const chain of chains) {
        const client = buildClient(chain.indexerUrl!);
        const [burns, chainSummons] = await Promise.all([
            fetchAllOps(client, chain, "BURNSTAKE"),
            fetchAllOps(client, chain, "SUMMON"),
        ]);
        console.log(`${chain.name}(${chain.id}): burns=${burns.length}  summons=${chainSummons.length}`);
        for (const burn of burns) {
            expectedSummonHashes.add(getSummonHash(burn.operationHash));
        }
        for (const op of chainSummons) summons.push({ chain, op });
        totalBurns += burns.length;
        totalSummons += chainSummons.length;
    }

    console.log("");
    console.log(`Total burns:   ${totalBurns}`);
    console.log(`Total summons: ${totalSummons}`);
    console.log("");

    const unmatched: SummonRow[] = summons.filter(
        ({ op }) => !expectedSummonHashes.has(op.operationHash),
    );

    if (unmatched.length === 0) {
        console.log("No phantom summons. Every summon has a matching burn.");
        return;
    }

    console.log("==========================================================");
    console.log(`PHANTOM SUMMONS: ${unmatched.length} (summon on dest with no matching burn anywhere)`);
    console.log("");

    type Bucket = {
        chainId: number;
        chainName: string;
        assetType: string;
        assetAddress: string;
        assetId: string;
        decimals: number | null;
        sum: bigint;
        count: number;
    };
    const byToken = new Map<string, Bucket>();

    for (const { chain, op } of unmatched) {
        const key = `${chain.id}:${op.asset.collection.assetType}:${op.asset.collection.assetAddress}:${op.asset.assetId}`;
        let b = byToken.get(key);
        if (!b) {
            b = {
                chainId: chain.id,
                chainName: chain.name,
                assetType: op.asset.collection.assetType,
                assetAddress: op.asset.collection.assetAddress,
                assetId: op.asset.assetId,
                decimals: lookupDecimals(chain.id, op.asset.collection.assetAddress, op.asset.assetId),
                sum: 0n,
                count: 0,
            };
            byToken.set(key, b);
        }
        b.sum += BigInt(op.amount);
        b.count++;
    }

    for (const b of byToken.values()) {
        const human = formatAmount(b.sum, b.assetType, b.decimals);
        console.log(
            `  ${b.chainName}(${b.chainId})  ${b.assetType} ${b.assetAddress} id=${b.assetId}: ${human}  across ${b.count} summon(s)`,
        );
    }

    console.log("");
    console.log("Per-row detail:");
    for (const { chain, op } of unmatched) {
        const t = new Date(Number(op.transaction.time)).toISOString();
        const human = formatAmount(
            BigInt(op.amount),
            op.asset.collection.assetType,
            lookupDecimals(chain.id, op.asset.collection.assetAddress, op.asset.assetId),
        );
        console.log(
            `  ${t}  ${chain.name}(${chain.id})  owner=${op.owner.address}  ${op.asset.collection.assetType} ${op.asset.collection.assetAddress} id=${op.asset.assetId}  amount=${human}  txHash=${op.transaction.hash}  opHash=${op.operationHash}`,
        );
    }
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
