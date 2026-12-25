import { PublicClient } from "viem"
import { StringAssetType } from "../../common/constants"
import { ERC1155_ABI } from "../abi/ERC1155"
import { ERC20_ABI } from "../abi/ERC20"
import { ERC721_ABI } from "../abi/ERC721"

const MAXUINT256 = BigInt("0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF")
export const checkApproval = async (assetType: StringAssetType, assetAddress: string, client: PublicClient, account: string, spender: string): Promise<bigint> => {
    const lowerAccount = account.toLowerCase() as `0x${string}`
    const lowerSpender = spender.toLowerCase() as `0x${string}`
    const lowerAssetAddress = assetAddress.toLowerCase() as `0x${string}`
    if (assetType === StringAssetType.NATIVE) {
        return MAXUINT256
    } else if (assetType === StringAssetType.ERC20) {
        return await client.readContract({
            address: lowerAssetAddress,
            abi: [...ERC20_ABI],
            functionName: 'allowance',
            args: [lowerAccount, lowerSpender]
        })
    } else if (assetType === StringAssetType.ERC721) {
        const approved = await client.readContract({
            address: lowerAssetAddress,
            abi: [...ERC721_ABI],
            functionName: 'isApprovedForAll',
            args: [lowerAccount, lowerSpender]
        })
        return approved ? MAXUINT256 : 0n

    } else if (assetType === StringAssetType.ERC1155) {
        const approved = await client.readContract({
            address: lowerAssetAddress,
            abi: [...ERC1155_ABI],
            functionName: 'isApprovedForAll',
            args: [lowerAccount, lowerSpender]
        })
        return approved ? MAXUINT256 : 0n


    } else {
        throw new Error(`Unsupported asset type ${assetType.valueOf()}`)
    }
}