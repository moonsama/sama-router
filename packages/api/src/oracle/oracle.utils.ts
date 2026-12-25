import { AssetType, StringAssetType } from '../common/constants';
import { ethers, isAddress, AbiCoder, keccak256, solidityPacked, encodeBytes32String } from 'ethers';
import { TokenDto } from './dto/index.dto';
import { stringAssetTypeToAssetType } from '../common/helper';
import { createHash, randomBytes } from 'crypto';
import * as Joi from "joi"
export type StandardizedTokenType = {
    chainId: number,
    assetType: StringAssetType,
    address: string,
    tokenId: number
}

export type StandardizedTokenWithAmountAndAccountType = StandardizedTokenType & {
    amount: string,
    account: string
}

export type StandardizedTokenWithAmountAndAccountAndSummonAddressType = StandardizedTokenWithAmountAndAccountType & {
    summonAddress: string,
}

export function standardizeToken(token: TokenDto): StandardizedTokenType {
    const result = {
        chainId: token?.chainId,
        assetType: token?.assetType,
        address: token?.address,
        tokenId: token?.tokenId,
    }

    const schema = Joi.object({
        chainId: Joi.number().integer().positive().prefs({ convert: false }).required(),
        assetType: Joi.string().alphanum().valid(...Object.values(StringAssetType)).required(),
        address: Joi.string().alphanum().lowercase().regex(/^0x[a-f0-9]{40}$/).required(),
        tokenId: Joi.number().integer().min(0).prefs({ convert: false }).required(),
    })
    Joi.assert(result, schema)

    return result
}

export function standardizeTokenWithAmountAndAccount(token: TokenDto, amount: string, account: string): StandardizedTokenWithAmountAndAccountType {
    const standardizedToken = standardizeToken(token)
    const partialResult = {
        amount,
        account
    }

    const schema = Joi.object({
        amount: Joi.string().regex(/^\d+$/).required(),
        account: Joi.string().alphanum().lowercase().regex(/^0x[a-f0-9]{40}$/).required(),
    })

    Joi.assert(partialResult, schema)

    if (BigInt(partialResult.amount).toString() !== partialResult.amount) {
        throw new Error("invalid amount int string")
    }

    if (!(parseInt(partialResult.amount) >= 1)) {
        throw new Error("amount must be greater than or equal to 1")
    }
    return { ...standardizedToken, ...partialResult }
}

export function standardizeTokenWithAmountAndAccountAndSummonAddress(token: TokenDto, amount: string, account: string, summonAddress: string): StandardizedTokenWithAmountAndAccountAndSummonAddressType {
    const standardizedToken = standardizeTokenWithAmountAndAccount(token, amount, account)
    const partialResult = {
        summonAddress,
    }

    const schema = Joi.object({
        summonAddress: Joi.string().alphanum().lowercase().regex(/^0x[a-f0-9]{40}$/).required(),
    })

    Joi.assert(partialResult, schema)

    return { ...standardizedToken, ...partialResult }
}

export function tokenToString(token: StandardizedTokenType | StandardizedTokenWithAmountAndAccountType) {
    if ('amount' in token && 'account' in token) {
        return `${token.chainId}~${token.assetType}~${token.address}~${token.tokenId}~${token.amount}~${token.account}`
    }
    return `${token.chainId}~${token.assetType}~${token.address}~${token.tokenId}`
}

export function getSalt(): string {
    const b = "0x" + randomBytes(32).toString('hex')
    return b
}

export function getSummonHash(inHash: string): string {
    let hash = createHash('sha256').update(inHash).digest('hex');
    return '0x' + hash;
}

export function calculateMetaAssetHash(a: StandardizedTokenWithAmountAndAccountType, salt: string) {
    return keccak256(solidityPacked(
        ['address', 'uint256', 'uint256', 'uint256', 'address', 'bytes32'],
        [a.address, stringAssetTypeToAssetType(a.assetType), a.tokenId, a.amount, a.account, salt]
    ))
}

export function encodeEnraptureWithSigDataV3(a: StandardizedTokenWithAmountAndAccountType, salt: string, expiration: Date) {

    return AbiCoder.defaultAbiCoder().encode(
        ['address', 'uint256', 'address', 'uint256[]', 'uint256[]', 'bytes32[]', 'uint256', 'bool'],
        [a.address, stringAssetTypeToAssetType(a.assetType), a.account, [a.tokenId], [a.amount], [salt], Math.floor(expiration.getTime() / 1000).toString(), true])
}


export function encodeSummonWithSigDataV3(a: StandardizedTokenWithAmountAndAccountAndSummonAddressType, summonHash: string, expiration: Date) {
    const _data = encodeBytes32String("")

    const expiry = Math.floor(expiration.getTime() / 1000).toString()
    return AbiCoder.defaultAbiCoder().encode(
        ['uint256', 'bytes32', 'address', 'address', 'uint256[]', 'uint256[]', 'bytes'],
        [expiry, summonHash, a.account, a.summonAddress, [a.tokenId], [a.amount], _data]
    )
}


export function bytesHexStringToMessageToSign(bytesHexString: string): Buffer {
    return Buffer.from(keccak256(bytesHexString).slice(2), 'hex')
}
export async function getSignature(signer: ethers.Signer, data: string): Promise<string> {
    const sig = await signer.signMessage(bytesHexStringToMessageToSign(data))
    return sig
}