import { Contract, JsonRpcProvider, formatUnits } from "ethers";
import { MULTIVERSE_V3_ABI } from "../src/common/abi/MultiverseV3";
import { TransactionStatus } from "../src/common/constants";
import { lookupHashFromIndexer } from "../src/common/utils";
import { getSummonHash } from "../src/oracle/oracle.utils";
import { getPrismaClient } from "./common";

// Top-level safety. When true, the script never writes to the DB, no
// matter what FIX_DRIFT says. Flip to false only after you've reviewed
// the dry-run output and trust the bucketing.
const DRY_RUN = false;

// When true (and DRY_RUN=false), DB-drift rows (out=4 on-chain but
// outConfirmed=false in DB) are reconciled the same way the eject script's
// already-on-chain branch does: indexer fill of outTransactionHash/Time,
// then guarded updateMany + modifiedAt + status=SUCCESS + OutLog.
// INCONSISTENT and TRULY_HANGING rows are never written to.
const FIX_DRIFT = true;

const OP_BURNSTAKE = 2n;
const OP_SUMMON = 4n;

type Bucket = "TRULY_HANGING" | "DB_DRIFT" | "INCONSISTENT" | "RPC_ERROR";

const prisma = getPrismaClient();

const ASSET_INCLUDE = {
    inToken: { include: { collection: { include: { chain: true } } } },
    outToken: { include: { collection: { include: { chain: true } } } },
} as const;

type HangingAsset = Awaited<ReturnType<typeof loadHanging>>[number];
type OutChain = NonNullable<HangingAsset["outToken"]>["collection"]["chain"];

async function loadHanging() {
    return prisma.asset.findMany({
        where: {
            inConfirmed: true,
            inFailed: false,
            outConfirmed: false,
            outFailed: false,
        },
        include: ASSET_INCLUDE,
        orderBy: { createdAt: "asc" },
    });
}

type Result = {
    bucket: Bucket;
    inHash: string;
    account: string;
    amount: bigint;
    amountHuman: string;
    symbol: string;
    decimals: number;
    assetType: string;
    inChainName: string;
    outChainName: string;
    inChainId: number;
    outChainId: number;
    inOpType?: bigint;
    outOpType?: bigint;
    error?: string;
};

async function main() {
    const assets = await loadHanging();

    console.log("=== Hanging Routings Verification ===");
    console.log(`Generated:  ${new Date().toISOString()}`);
    console.log(`DRY_RUN:    ${DRY_RUN}${DRY_RUN ? "  (no DB writes will happen)" : ""}`);
    console.log(`FIX_DRIFT:  ${FIX_DRIFT}`);
    console.log(`Candidates: ${assets.length}`);
    console.log("");

    if (assets.length === 0) return;

    const providers = new Map<number, JsonRpcProvider>();
    const getProvider = (chainId: number, rpcUrl: string) => {
        let p = providers.get(chainId);
        if (!p) {
            p = new JsonRpcProvider(rpcUrl, chainId);
            providers.set(chainId, p);
        }
        return p;
    };

    const results: Result[] = [];

    for (let i = 0; i < assets.length; i++) {
        const a = assets[i];
        const tag = `[${i + 1}/${assets.length}] ${a.inHash}`;
        const inChain = a.inToken.collection.chain;
        const outChain = a.outToken?.collection.chain;

        if (!outChain) {
            console.log(`${tag} INCONSISTENT: missing outToken/chain`);
            results.push(buildSkeleton(a, "INCONSISTENT", "missing outToken"));
            continue;
        }

        const inProvider = getProvider(inChain.id, inChain.privateRpcUrl!);
        const outProvider = getProvider(outChain.id, outChain.privateRpcUrl!);
        const inContract = new Contract(inChain.multiverseV3Address, MULTIVERSE_V3_ABI, inProvider);
        const outContract = new Contract(outChain.multiverseV3Address, MULTIVERSE_V3_ABI, outProvider);
        const summonHash = getSummonHash(a.inHash);

        let inOp: bigint;
        let outOp: bigint;
        try {
            [inOp, outOp] = await Promise.all([
                inContract.operationType(a.inHash) as Promise<bigint>,
                outContract.operationType(summonHash) as Promise<bigint>,
            ]);
        } catch (e) {
            console.log(`${tag} RPC_ERROR: ${(e as Error).message}`);
            results.push(buildSkeleton(a, "RPC_ERROR", (e as Error).message));
            continue;
        }

        let bucket: Bucket;
        if (inOp !== OP_BURNSTAKE) {
            bucket = "INCONSISTENT";
        } else if (outOp === OP_SUMMON) {
            bucket = "DB_DRIFT";
        } else {
            bucket = "TRULY_HANGING";
        }

        const r = buildSkeleton(a, bucket);
        r.inOpType = inOp;
        r.outOpType = outOp;
        results.push(r);

        console.log(`${tag} ${bucket} (in=${inOp} out=${outOp})`);

        if (bucket === "DB_DRIFT" && FIX_DRIFT && !DRY_RUN) {
            await reconcileDrift(a, outChain, summonHash, tag);
        }
    }

    console.log("");
    printBucketSummary(results);
}

function buildSkeleton(a: HangingAsset, bucket: Bucket, error?: string): Result {
    const decimals = a.outToken?.decimals ?? 18;
    const assetType = a.outToken?.collection.assetType ?? "?";
    const symbol = a.outToken?.symbol ?? "?";
    const amount = BigInt(a.amount);
    const amountHuman =
        assetType === "ERC721" || assetType === "ERC1155"
            ? `${amount.toString()} units`
            : formatUnits(amount, decimals);

    return {
        bucket,
        inHash: a.inHash,
        account: a.account,
        amount,
        amountHuman,
        symbol,
        decimals,
        assetType,
        inChainName: a.inToken.collection.chain.name,
        outChainName: a.outToken?.collection.chain.name ?? "?",
        inChainId: a.inChainId,
        outChainId: a.outChainId ?? -1,
        error,
    };
}

// Mirrors eject-hanging.ts ALREADY-ON-CHAIN reconcile path, which itself
// mirrors oracle.service.ts outConfirm success path (lines 580-624).
async function reconcileDrift(
    asset: HangingAsset,
    outChain: OutChain,
    summonHash: string,
    tag: string,
) {
    if (!asset.outTransactionHash) {
        try {
            const lookupResult = await lookupHashFromIndexer(outChain, summonHash);
            if (lookupResult) {
                console.log(`${tag} indexer fill: tx=${lookupResult.transactionHash}`);
                await prisma.asset.update({
                    where: { inHash: asset.inHash },
                    data: {
                        outTransactionHash: lookupResult.transactionHash,
                        outTransactionTime: lookupResult.transactionTime,
                    },
                });
            } else {
                console.log(`${tag} indexer lookup: not found`);
            }
        } catch (e) {
            console.log(`${tag} indexer lookup error: ${(e as Error).message}`);
        }
    }

    const updateResult = await prisma.asset.updateMany({
        where: { inHash: asset.inHash, outConfirmed: false },
        data: { outConfirmed: true },
    });
    if (updateResult.count === 1) {
        await prisma.asset.update({
            where: { inHash: asset.inHash },
            data: {
                modifiedAt: new Date(),
                outOracleSummonTransactionStatus: TransactionStatus.SUCCESS,
            },
        });
        await prisma.outLog.create({ data: { inHash: asset.inHash, createdAt: new Date() } });
        console.log(`${tag} reconciled DB`);
    } else {
        console.log(`${tag} reconcile noop (state changed under us)`);
    }
}

function printBucketSummary(results: Array<ReturnType<typeof buildSkeleton>>) {
    const buckets: Record<Bucket, typeof results> = {
        TRULY_HANGING: [],
        DB_DRIFT: [],
        INCONSISTENT: [],
        RPC_ERROR: [],
    };
    for (const r of results) buckets[r.bucket].push(r);

    console.log("==========================================================");
    console.log("=== Bucket summary ===");
    console.log(`TRULY_HANGING: ${buckets.TRULY_HANGING.length}  (real backlog, safe to eject)`);
    console.log(`DB_DRIFT:      ${buckets.DB_DRIFT.length}  (already on-chain, DB just needs reconcile)`);
    console.log(`INCONSISTENT:  ${buckets.INCONSISTENT.length}  (inConfirmed=true but source chain disagrees — investigate)`);
    console.log(`RPC_ERROR:     ${buckets.RPC_ERROR.length}  (verification call failed — re-run)`);
    console.log("");

    for (const bucket of ["DB_DRIFT", "INCONSISTENT", "RPC_ERROR", "TRULY_HANGING"] as const) {
        const rows = buckets[bucket];
        if (rows.length === 0) continue;
        console.log("──────────────────────────────────────────────────────────");
        console.log(`${bucket} (${rows.length})`);
        const totalsByToken = new Map<string, { sum: bigint; decimals: number; assetType: string; symbol: string; count: number }>();
        for (const r of rows) {
            const key = `${r.outChainId}:${r.symbol}`;
            const t = totalsByToken.get(key) ?? { sum: 0n, decimals: r.decimals, assetType: r.assetType, symbol: r.symbol, count: 0 };
            t.sum += r.amount;
            t.count++;
            totalsByToken.set(key, t);
        }
        for (const [key, t] of totalsByToken) {
            const human =
                t.assetType === "ERC721" || t.assetType === "ERC1155"
                    ? `${t.sum.toString()} units`
                    : formatUnits(t.sum, t.decimals);
            console.log(`  ${key}: ${human} ${t.symbol}  across ${t.count} transfers`);
        }
        console.log("");
        // Per-row detail for the small/surprising buckets only.
        if (bucket !== "TRULY_HANGING") {
            for (const r of rows) {
                const opInfo =
                    r.inOpType !== undefined
                        ? ` in=${r.inOpType} out=${r.outOpType}`
                        : r.error
                            ? ` err="${r.error}"`
                            : "";
                console.log(
                    `  ${r.inChainName}(${r.inChainId})->${r.outChainName}(${r.outChainId})  ` +
                    `${r.amountHuman} ${r.symbol}  by ${r.account}  inHash=${r.inHash}${opInfo}`,
                );
            }
            console.log("");
        }
    }

    if (buckets.DB_DRIFT.length > 0) {
        if (DRY_RUN) {
            console.log(
                `DRY_RUN=true: ${buckets.DB_DRIFT.length} DB_DRIFT row(s) detected but NOT reconciled. ` +
                `Flip DRY_RUN=false (and FIX_DRIFT=true) to apply the fix.`,
            );
        } else if (FIX_DRIFT) {
            console.log(`${buckets.DB_DRIFT.length} DB_DRIFT row(s) have been reconciled.`);
        } else {
            console.log(
                `${buckets.DB_DRIFT.length} DB_DRIFT row(s) detected. FIX_DRIFT=false, so nothing was reconciled.`,
            );
        }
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
