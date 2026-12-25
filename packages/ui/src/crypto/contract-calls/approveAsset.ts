import { PublicClient, WalletClient } from "viem"
import { StringAssetType } from "../../common/constants"
import { addTenPercentToBigInt } from "../../common/helper"
import { ERC1155_ABI } from "../abi/ERC1155"
import { ERC20_ABI } from "../abi/ERC20"
import { ERC721_ABI } from "../abi/ERC721"

const MAXUINT256 = BigInt("0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF")
export const approveAsset = async (assetType: StringAssetType, assetAddress: string, account: string, publicClient: PublicClient, walletClient: WalletClient, operator: string): Promise<string> => {

    const lowerOperator = operator.toLowerCase() as `0x${string}`
    const lowerAssetAddress = assetAddress.toLowerCase() as `0x${string}`
    const lowerAccount = account.toLowerCase() as `0x${string}`

    let result
    if (assetType === StringAssetType.ERC20) {

        let gas
        try {
            gas = await publicClient.estimateContractGas({
                address: lowerAssetAddress,
                abi: [...ERC20_ABI],
                functionName: 'approve',
                account: lowerAccount,
                args: [lowerOperator, MAXUINT256]
            })
        } catch (e) {
            //TO DO: tokens who restrict approval amounts
            throw e
        }
        result = await walletClient.writeContract({
            address: lowerAssetAddress,
            abi: [...ERC20_ABI],
            functionName: 'approve',
            args: [lowerOperator, MAXUINT256],
            account: lowerAccount,
            gas: addTenPercentToBigInt(gas),
            chain: walletClient.chain
        })

    } else if (assetType === StringAssetType.ERC721) {
        let gas
        try {
            gas = await publicClient.estimateContractGas({
                address: lowerAssetAddress,
                abi: [...ERC721_ABI],
                functionName: 'setApprovalForAll',
                account: lowerAccount,
                args: [lowerOperator, true]
            })
        } catch (e) {
            //TO DO: tokens who restrict approval amounts
            throw e
        }
        result = await walletClient.writeContract({
            address: lowerAssetAddress,
            abi: [...ERC721_ABI],
            functionName: 'setApprovalForAll',
            account: lowerAccount,
            args: [lowerOperator, true],
            gas: addTenPercentToBigInt(gas),
            chain: walletClient.chain
        })

    } else if (assetType === StringAssetType.ERC1155) {
        let gas
        try {
            gas = await publicClient.estimateContractGas({
                address: lowerAssetAddress,
                abi: [...ERC721_ABI],
                functionName: 'setApprovalForAll',
                account: lowerAccount,
                args: [lowerOperator, true]
            })
        } catch (e) {
            //TO DO: tokens who restrict approval amounts
            throw e
        }
        result = await walletClient.writeContract({
            address: lowerAssetAddress,
            abi: [...ERC1155_ABI],
            functionName: 'setApprovalForAll',
            account: lowerAccount,
            args: [lowerOperator, true],
            gas: addTenPercentToBigInt(gas),
            chain: walletClient.chain
        })

    } else {
        throw new Error(`Unsupported asset type ${assetType.valueOf()}`)
    }

    return result
}

