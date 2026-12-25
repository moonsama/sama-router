import { formatUnits } from "ethers";
import { getPrismaClient } from "./common";

const prisma = getPrismaClient();

async function loadHangingAssets() {
    return prisma.asset.findMany({
        where: {
            inConfirmed: true,
            inFailed: false,
            outConfirmed: false,
            outFailed: false,
        },
        include: {
            inToken: { include: { collection: { include: { chain: true } } } },
            outToken: { include: { collection: { include: { chain: true } } } },
        },
        orderBy: { createdAt: "asc" },
    });
}

type AssetWithRelations = Awaited<ReturnType<typeof loadHangingAssets>>[number];

type TokenStats = {
    symbol: string;
    assetType: string;
    decimals: number;
    collectionAddress: string;
    tokenId: number;
    transferCount: number;
    totalAmount: bigint;
    entries: { amount: bigint; account: string; inHash: string }[];
    uniqueRecipients: Set<string>;
};

type RouteStats = {
    inChainId: number;
    inChainName: string;
    outChainId: number;
    outChainName: string;
    transferCount: number;
    uniqueRecipients: Set<string>;
    oldestCreatedAt: Date;
    newestCreatedAt: Date;
    perToken: Map<string, TokenStats>;
};

function tokenKey(a: AssetWithRelations): string {
    return `${a.outChainId}:${a.outCollectionAddress}:${a.outTokenId}`;
}

function routeKey(a: AssetWithRelations): string {
    return `${a.inChainId}->${a.outChainId}`;
}

function formatAmount(amount: bigint, decimals: number, assetType: string): string {
    if (assetType === "ERC721" || assetType === "ERC1155") {
        return `${amount.toString()} units`;
    }
    return `${formatUnits(amount, decimals)}`;
}

function bigintMedian(sorted: bigint[]): bigint {
    const n = sorted.length;
    if (n === 0) return 0n;
    const mid = Math.floor(n / 2);
    if (n % 2 === 1) return sorted[mid];
    // Even-length: average of the two middles via bigint division (truncates).
    return (sorted[mid - 1] + sorted[mid]) / 2n;
}

async function main() {
    const assets = await loadHangingAssets();
    const generatedAt = new Date().toISOString();

    console.log("=== Hanging Routings Report ===");
    console.log(`Generated:     ${generatedAt}`);
    console.log(`Filter:        inConfirmed=true, outConfirmed=false, neither failed`);
    console.log(`Total hanging: ${assets.length}`);
    console.log("");

    if (assets.length === 0) {
        console.log("No hanging routings found.");
        return;
    }

    const routes = new Map<string, RouteStats>();
    const globalRecipients = new Set<string>();

    for (const a of assets) {
        const acct = a.account.toLowerCase();
        globalRecipients.add(acct);

        const rk = routeKey(a);
        let route = routes.get(rk);
        if (!route) {
            route = {
                inChainId: a.inChainId,
                inChainName: a.inToken.collection.chain.name,
                outChainId: a.outChainId!,
                outChainName: a.outToken!.collection.chain.name,
                transferCount: 0,
                uniqueRecipients: new Set(),
                oldestCreatedAt: a.createdAt,
                newestCreatedAt: a.createdAt,
                perToken: new Map(),
            };
            routes.set(rk, route);
        }

        route.transferCount++;
        route.uniqueRecipients.add(acct);
        if (a.createdAt < route.oldestCreatedAt) route.oldestCreatedAt = a.createdAt;
        if (a.createdAt > route.newestCreatedAt) route.newestCreatedAt = a.createdAt;

        const tk = tokenKey(a);
        let token = route.perToken.get(tk);
        if (!token) {
            token = {
                symbol: a.outToken!.symbol ?? "?",
                assetType: a.outToken!.collection.assetType,
                decimals: a.outToken!.decimals,
                collectionAddress: a.outToken!.collectionAddress,
                tokenId: a.outToken!.tokenId,
                transferCount: 0,
                totalAmount: 0n,
                entries: [],
                uniqueRecipients: new Set(),
            };
            route.perToken.set(tk, token);
        }
        const amt = BigInt(a.amount);
        token.transferCount++;
        token.totalAmount += amt;
        token.entries.push({ amount: amt, account: a.account, inHash: a.inHash });
        token.uniqueRecipients.add(acct);
    }

    const sortedRoutes = [...routes.values()].sort((a, b) => b.transferCount - a.transferCount);

    for (const route of sortedRoutes) {
        console.log("──────────────────────────────────────────────────────────");
        console.log(
            `Route: ${route.inChainName} (${route.inChainId}) -> ${route.outChainName} (${route.outChainId})`,
        );
        console.log(`  Total transfers:   ${route.transferCount}`);
        console.log(`  Unique recipients: ${route.uniqueRecipients.size}`);
        console.log(`  Oldest hanging:    ${route.oldestCreatedAt.toISOString()}`);
        console.log(`  Newest hanging:    ${route.newestCreatedAt.toISOString()}`);
        console.log(`  Per-token breakdown:`);

        const sortedTokens = [...route.perToken.values()].sort((a, b) => b.transferCount - a.transferCount);
        for (const t of sortedTokens) {
            const sortedEntries = [...t.entries].sort((a, b) =>
                a.amount < b.amount ? -1 : a.amount > b.amount ? 1 : 0,
            );
            const sortedAmounts = sortedEntries.map((e) => e.amount);
            const avgRaw = t.totalAmount / BigInt(t.transferCount);
            const medianRaw = bigintMedian(sortedAmounts);
            const minEntry = sortedEntries[0];
            const maxEntry = sortedEntries[sortedEntries.length - 1];

            console.log(
                `    - ${t.symbol} [${t.assetType}] ${t.collectionAddress} (tokenId=${t.tokenId})`,
            );
            console.log(
                `        total:      ${formatAmount(t.totalAmount, t.decimals, t.assetType)} ${t.symbol}  (raw: ${t.totalAmount.toString()})`,
            );
            console.log(
                `        average:    ${formatAmount(avgRaw, t.decimals, t.assetType)} ${t.symbol}`,
            );
            console.log(
                `        median:     ${formatAmount(medianRaw, t.decimals, t.assetType)} ${t.symbol}`,
            );
            console.log(
                `        max:        ${formatAmount(maxEntry.amount, t.decimals, t.assetType)} ${t.symbol}  by ${maxEntry.account}  (inHash=${maxEntry.inHash})`,
            );
            console.log(
                `        min:        ${formatAmount(minEntry.amount, t.decimals, t.assetType)} ${t.symbol}  by ${minEntry.account}  (inHash=${minEntry.inHash})`,
            );
            console.log(
                `        transfers:  ${t.transferCount}  unique recipients: ${t.uniqueRecipients.size}`,
            );
        }
        console.log("");
    }

    console.log("──────────────────────────────────────────────────────────");
    console.log("=== Grand totals ===");
    console.log(`Total hanging transfers:                 ${assets.length}`);
    console.log(`Total unique recipients across routes:   ${globalRecipients.size}`);
    console.log(`Distinct routes affected:                ${routes.size}`);
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
