import { PublicClient } from "viem"
import { StringAssetType } from "../../common/constants"
import { ERC1155_ABI } from "../abi/ERC1155"
import { ERC20_ABI } from "../abi/ERC20"
import { ERC721_ABI } from "../abi/ERC721"

export const getAssetBalance = async (assetType: StringAssetType, assetAddress: string, assetId: number, client: PublicClient, address: string): Promise<string> => {
    const lowerAssetAddress = assetAddress.toLowerCase() as `0x${string}`
    const lowerAddress = address.toLowerCase() as `0x${string}`
    if (assetType === StringAssetType.NATIVE) {
        const result = await client.getBalance({ address: lowerAddress })
        return result.toString()
    } else if (assetType === StringAssetType.ERC20) {
        const result = await client.readContract({
            address: lowerAssetAddress,
            abi: [...ERC20_ABI],
            functionName: 'balanceOf',
            args: [lowerAddress]
        })
        console.log(`returning result: `, result)
        return result.toString()
    } else if (assetType === StringAssetType.ERC721) {
        const owningAccount = await client.readContract({
            address: lowerAssetAddress,
            abi: [...ERC721_ABI],
            functionName: 'ownerOf',
            args: [BigInt(assetId)]
        })
        return (!!lowerAddress && (owningAccount?.toLowerCase() === lowerAddress)) ? "1" : "0"

    } else if (assetType === StringAssetType.ERC1155) {
        const result = await client.readContract({
            address: lowerAssetAddress,
            abi: [...ERC1155_ABI],
            functionName: 'balanceOf',
            args: [lowerAddress, BigInt(assetId)]
        })
        return result.toString()
    } else {
        throw new Error(`Unrecognized asset type ${assetType?.valueOf()}`)
    }
}
