import numeral from "numeral";
import { OracleConfigResponseDto } from "../state/api";

export const rtkQueryErrorFormatter = (error: any): string => {
    let strErr = ""
    if (!!error?.data?.message) {
        strErr = String(error?.data?.message)
    } else if (!!error?.data?.error) {
        strErr = String(error?.data?.error)
    } else if (!!error?.error) {
        strErr = String(error?.error)
    } else {
        strErr = String(error)
    }
    strErr = strErr.replace("BadRequestException: ", "")
    return strErr
}

export function numberFormatter(num: string, showZero?: boolean) {
    //if show zero is true, then it will show .00000 will be 0
    //needs to always be 6 digits!!
    //cant do 5 because of -10k no room for decimal place

    let tempFormat = numeral(num).format("0.00000a")

    if (tempFormat === "NaN") {
        return "<.0001"
    }
    //adds leading 0
    if (tempFormat.startsWith("0.")) {
        tempFormat = tempFormat.slice(1)
    }

    let numWithoutSignAndLetter = tempFormat
    let negative = false
    let letter = false
    if (tempFormat.includes("-")) {
        negative = true
        numWithoutSignAndLetter = numWithoutSignAndLetter.replace("-", "")
    }

    const lastChar = tempFormat.slice(-1)
    if (lastChar.toLowerCase() !== lastChar.toUpperCase()) {
        letter = true
        numWithoutSignAndLetter = numWithoutSignAndLetter.replace(lastChar, "")
    }

    let intDigits = numWithoutSignAndLetter
    if (intDigits.includes(".")) {
        intDigits = intDigits.split(".")[0]
    }

    const numIntDigits = intDigits.length

    //start with 4 because decimal takes 1 character
    let numDecimalDigits = 5 - numIntDigits
    if (negative) {
        numDecimalDigits--
    }
    if (letter) {
        numDecimalDigits--
    }
    numDecimalDigits = Math.max(0, numDecimalDigits)
    let result
    if (numDecimalDigits === 0) {
        result = numeral(num).format(`0a`)
    } else {
        result = numeral(num).format(`0.${"000000".slice(-1 * numDecimalDigits)}a`)
    }
    if (result.startsWith("0.")) {
        result = result.slice(1)
    }
    result = result.toUpperCase()

    if (showZero) {
        result = result.replace(".00000", "0")
    }
    return result
}

export function addTenPercentToBigInt(bigIntValue: bigint): bigint {
    // To get 10%, we multiply the number by 10 and divide by 100.
    // This is done because BigInt doesn't work well with float numbers.
    let tenPercent = bigIntValue * BigInt(10) / BigInt(100);

    // Add the original BigInt with 10% of its value.
    let result = bigIntValue + tenPercent;

    return result;
}

export function getExplorerLink(
    chainId: number,
    data: string,
    type: 'transaction' | 'token' | 'address' | 'block'
): string {
    if (!chainId) {
        return '';
    }
    const prefix = ``;
    //https://${EXPLORER_PREFIXES[chainId]}
    switch (type) {
        case 'transaction': {
            return `${prefix}/tx/${data}`;
        }
        case 'token': {
            return `${prefix}/token/${data}`;
        }
        case 'block': {
            return `${prefix}/blocks/${data}`;
        }
        case 'address':
        default: {
            return `${prefix}/address/${data}`;
        }
    }
}

export function formatContractCallError(error: any): string {
    if (!(!!error?.message)) {
        return String(error)
    }
    const errMsg = String(error.message)
    if (errMsg.includes("User denied transaction") || errMsg.includes("ser rejected transaction")) {
        return "Transaction rejected by user."
    } else if (errMsg.includes("Transaction was not mined within")) {
        return "Transaction timed out."
    } else if (errMsg.includes("Gas price supplied is too low")) {
        return "Gas price is too low."
    } else if (errMsg.includes("VM Exception while processing transaction: revert ")) {
        const startIdx = errMsg.indexOf("VM Exception while processing transaction: revert ")
        if (startIdx !== -1) {
            let reason = errMsg.substring(startIdx + 50)
            if (reason.includes(`","data":"`)) {
                reason = reason.split(`","data":"`)[0]
            }
            return `Transaction reverted with reason: ${reason}`
        }
    } else if (errMsg.includes("reverted without a reason string")) {
        return "Transaction reverted without a reason. Please try again."
    } else if (errMsg.includes("Transaction has been reverted")) {
        const startIdx = errMsg.indexOf("reverted with reason")
        if (startIdx !== -1) {
            const reason = errMsg.substring(startIdx + 21)
            return `Transaction reverted with reason: ${reason}`
        }
    }
    return `An unknown error occurred: ${errMsg}. Please try again.`
}


export function truncateAddress(address: string, length: number = 6): string {
    if (!address) return '';

    const prefixLength = Math.floor(length / 2);
    const suffixLength = length - prefixLength;

    const prefix = address.slice(0, prefixLength).toUpperCase();
    const suffix = address.slice(-suffixLength).toUpperCase();

    return replaceFirstOccurrence(`${prefix}...${suffix}`, "0X", "0x");
}
function replaceFirstOccurrence(inputString: string, searchValue: string, replaceValue: string) {
    const regex = new RegExp(`^${searchValue}`);
    return inputString.replace(regex, replaceValue);
}

export function getSourceChains(config: OracleConfigResponseDto): { name: string; chainId: number }[] {
    const srcs: { name: string; chainId: number }[] = [];
    if (!!config) {
        for (const route of config.routes) {
            const existingSrc = srcs.find((s) => s.chainId === route.inToken.chainId);
            if (!existingSrc) {
                const inChain = config.chains.find((c) => c.chainId === route.inToken.chainId);
                if (!!inChain) {
                    srcs.push({
                        name: inChain.name,
                        chainId: inChain.chainId,
                    });
                }
            }
        }
    }
    return srcs.sort((a, b) => a.chainId - b.chainId);
}

export function getDestinationChains(config: OracleConfigResponseDto): { name: string; chainId: number }[] {
    const dests: { name: string; chainId: number }[] = [];
    if (!!config) {
        for (const route of config.routes) {
            const existingDest = dests.find((d) => d.chainId === route.outToken.chainId);
            if (!existingDest) {
                const outChain = config.chains.find((c) => c.chainId === route.outToken.chainId);
                if (!!outChain) {
                    dests.push({
                        name: outChain.name,
                        chainId: outChain.chainId,
                    });
                }
            }
        }
    }
    return dests.sort((a, b) => a.chainId - b.chainId);
}


// Helper function to convert from token units to lowest denomination
export function parseUnits(value: string, decimals: number): bigint {
    const [whole, fraction = ""] = value.split(".");
    const base = BigInt(10 ** decimals);
    const wholeBigInt = BigInt(whole) * base;
    const fractionBigInt = BigInt(fraction.padEnd(decimals, "0"));
    return wholeBigInt + fractionBigInt;
}

// Helper function to convert from lowest denomination to token units
export function formatUnits(value: bigint, decimals: number): string {
    const base = BigInt(10 ** decimals);
    const whole = value / base;
    const fraction = String(value % base).padStart(decimals, "0");
    return `${whole}.${fraction}`;
}

export function removeTrailingZeros(str: string): string {
    // Split the number into whole and decimal part
    const [whole, decimal] = str.split('.');

    if (decimal) {
        // Remove trailing zeros from the decimal part
        const decimalWithoutZeros = decimal.replace(/0+$/, '');

        // If all digits were zeros, return the whole part only
        if (decimalWithoutZeros.length === 0) {
            return whole;
        }

        // Otherwise, return the whole and decimal part, joined by a dot
        return `${whole}.${decimalWithoutZeros}`;
    }

    // If there is no decimal part, return the whole part
    return whole;
}
export function getTransactionLink(explorerUrl: string, txnHash: string): string {
    return `${explorerUrl}/tx/${txnHash}`;
};