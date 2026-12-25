import { StringAssetType } from '../common/constants';
import {
    calculateMetaAssetHash,
    getSalt,
    getSummonHash,
    standardizeToken,
    standardizeTokenWithAmountAndAccount,
} from './oracle.utils';

const SALT = '0x' + '11'.repeat(32);

const baseToken = {
    chainId: 2109,
    assetType: StringAssetType.ERC20,
    address: '0x17098f04db67fdcf216f488f4aec0da71c0fc132',
    tokenId: 0,
};

describe('oracle.utils', () => {
    describe('standardizeToken', () => {
        it('accepts a well-formed token', () => {
            expect(standardizeToken({ ...baseToken })).toEqual(baseToken);
        });

        it('rejects non-lowercase / malformed addresses', () => {
            expect(() => standardizeToken({ ...baseToken, address: '0xABC' } as any)).toThrow();
        });

        it('rejects a non-integer chainId (no silent coercion)', () => {
            expect(() => standardizeToken({ ...baseToken, chainId: '2109' } as any)).toThrow();
        });
    });

    describe('standardizeTokenWithAmountAndAccount', () => {
        const account = '0x1111111111111111111111111111111111111111';

        it('accepts a valid amount + account', () => {
            const r = standardizeTokenWithAmountAndAccount(baseToken, '1000', account);
            expect(r.amount).toBe('1000');
            expect(r.account).toBe(account);
        });

        it('rejects amount 0', () => {
            expect(() => standardizeTokenWithAmountAndAccount(baseToken, '0', account)).toThrow();
        });

        it('rejects amounts with leading zeros', () => {
            expect(() => standardizeTokenWithAmountAndAccount(baseToken, '01', account)).toThrow();
        });

        it('rejects non-numeric amounts', () => {
            expect(() => standardizeTokenWithAmountAndAccount(baseToken, '10e5', account)).toThrow();
        });
    });

    describe('hashing', () => {
        it('calculateMetaAssetHash is deterministic for identical inputs', () => {
            const t = standardizeTokenWithAmountAndAccount(baseToken, '1000', '0x1111111111111111111111111111111111111111');
            expect(calculateMetaAssetHash(t, SALT)).toBe(calculateMetaAssetHash(t, SALT));
        });

        it('calculateMetaAssetHash changes with the salt', () => {
            const t = standardizeTokenWithAmountAndAccount(baseToken, '1000', '0x1111111111111111111111111111111111111111');
            const other = '0x' + '22'.repeat(32);
            expect(calculateMetaAssetHash(t, SALT)).not.toBe(calculateMetaAssetHash(t, other));
        });

        it('getSummonHash returns a 32-byte hex digest derived from the inHash', () => {
            const h = getSummonHash('0xabc');
            expect(h).toMatch(/^0x[a-f0-9]{64}$/);
            expect(getSummonHash('0xabc')).toBe(h);
            expect(getSummonHash('0xabd')).not.toBe(h);
        });

        it('getSalt returns a fresh 32-byte hex value each call', () => {
            const a = getSalt();
            const b = getSalt();
            expect(a).toMatch(/^0x[a-f0-9]{64}$/);
            expect(a).not.toBe(b);
        });
    });
});
