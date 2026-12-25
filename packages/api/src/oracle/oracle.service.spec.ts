import { OracleService } from './oracle.service';

// Mock only the network-touching ethers exports; keep the real crypto/encoding helpers.
jest.mock('ethers', () => {
    const actual = jest.requireActual('ethers');
    return {
        ...actual,
        JsonRpcProvider: jest.fn(),
        Contract: jest.fn(),
    };
});

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { JsonRpcProvider, Contract } = require('ethers');

/**
 * PoC / regression test for the unchecked `getTransactionReceipt` dereference.
 *
 * `provider.getTransactionReceipt(hash)` resolves to `null` when the queried RPC
 * node does not (yet) have the receipt — common when the indexer reports a tx
 * hash slightly before the node the API polls has it, or after a reorg. The old
 * code read `receipt.status` unconditionally, throwing `TypeError: Cannot read
 * properties of null`, which aborted the confirm flow (and spammed the cron).
 *
 * The service now returns a not-yet-confirmed result instead of throwing.
 */
describe('OracleService confirm receipt handling', () => {
    const chain = {
        id: 2109,
        privateRpcUrl: 'https://rpc.example.invalid',
        multiverseV3Address: '0x79b36e2f25dd566387a6e8d7d38c590f5013c9f9',
        enabled: true,
    };

    beforeEach(() => {
        (JsonRpcProvider as jest.Mock).mockImplementation(() => ({
            getBlockNumber: jest.fn().mockResolvedValue(1000),
            // The node does not have the receipt yet.
            getTransactionReceipt: jest.fn().mockResolvedValue(null),
        }));
        (Contract as jest.Mock).mockImplementation(() => ({
            operationType: jest.fn(),
        }));
    });

    afterEach(() => jest.clearAllMocks());

    it('inConfirm does not throw when the RPC receipt is not yet available', async () => {
        const asset = {
            inHash: '0xabc',
            inPending: false,
            inConfirmed: false,
            inFailed: false,
            inTransactionHash: '0xdeadbeef',
            inConfirmationsRequired: 5,
            inToken: { collection: { chain } },
            outToken: { collection: { chain } },
        };
        const prisma = { asset: { findUnique: jest.fn().mockResolvedValue(asset) } } as any;

        const service = new OracleService(prisma, {} as any, {} as any);

        await expect(service.inConfirm('0xabc')).resolves.toEqual({ pending: false, confirmed: false });
    });

    it('outConfirm does not throw when the RPC receipt is not yet available', async () => {
        const asset = {
            inHash: '0xabc',
            oracleDoesSummon: false,
            outConfirmed: false,
            outPending: false,
            outFailed: false,
            outTransactionHash: '0xdeadbeef',
            outConfirmationsRequired: 5,
            outToken: { collection: { chain } },
        };
        const prisma = { asset: { findUnique: jest.fn().mockResolvedValue(asset) } } as any;

        const service = new OracleService(prisma, {} as any, {} as any);

        await expect(service.outConfirm('0xabc')).resolves.toEqual({ pending: false, confirmed: false });
    });
});
