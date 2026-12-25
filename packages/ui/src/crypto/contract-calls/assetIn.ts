import { PublicClient, WalletClient } from "viem";
import { addTenPercentToBigInt } from "../../common/helper";
import { MULTIVERSE_V3_ABI } from "../abi/MultiverseV3";

export async function assetIn(contractAddress: string, account: string, publicClient: PublicClient, walletClient: WalletClient, payload: string, signature: string, nativeAmount: string): Promise<string> {
    const lowerContractAddress = contractAddress.toLowerCase() as `0x${string}`
    const lowerAccount = account.toLowerCase() as `0x${string}`

    let gas
    try {
        gas = await publicClient.estimateContractGas({
            address: lowerContractAddress,
            abi: [...MULTIVERSE_V3_ABI],
            functionName: 'stakeSig',
            account: lowerAccount,
            value: BigInt(nativeAmount),
            args: [payload as `0x${string}`, signature as `0x${string}`]
        })
    } catch (e) {
        //TO DO: tokens who restrict approval amounts
        throw e
    }
    const result = await walletClient.writeContract({
        address: lowerContractAddress,
        abi: [...MULTIVERSE_V3_ABI],
        functionName: 'stakeSig',
        account: lowerAccount,
        value: BigInt(nativeAmount),
        args: [payload as `0x${string}`, signature as `0x${string}`],
        gas: addTenPercentToBigInt(gas),
        chain: walletClient.chain
    })

    return result as string
}