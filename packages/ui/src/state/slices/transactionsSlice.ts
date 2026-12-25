import { createSelector, createSlice, PayloadAction } from "@reduxjs/toolkit";
import { AppState } from "..";
import { TokenWithDecimalsDto } from "../api";

export type RouterTransaction = {
    inHash: string
    amount: string
    oracleDoesSummon: boolean

    inToken: TokenWithDecimalsDto
    inTransactionFailed: boolean
    inLastCheckedBlock: number | null
    inConfirmationsRequired: number
    inConfirmedBlocks: number | null
    inTransactionPending: boolean
    inTransactionConfirmed: boolean
    inConfirmedBlock: number | null //keep track of confirmed block of in/out so we can send request to backend to confirm a few extra blocks after it is confirmed because backend sometimes fetches stale blocks
    inTransactionHash: string

    outToken: TokenWithDecimalsDto
    outPreviousFailedTransactionHash: string | null
    outLastCheckedBlock: number | null
    outConfirmationsRequired: number
    outConfirmedBlocks: number | null
    outTransactionPending: boolean
    outTransactionConfirmed: boolean
    outConfirmedBlock: number | null
    outTransactionHash: string | null

    addedAt: number
}

export type TransactionsSlice = {
    routerTransactions: RouterTransaction[]
}

const initialState = { routerTransactions: [] } as TransactionsSlice
const transactionsSlice = createSlice({
    name: "transactionsSlice",
    initialState,
    reducers: {
        addRouterTransaction: (state, action: PayloadAction<RouterTransaction>) => {
            const payload = action.payload

            if (!state.routerTransactions.find(t => t.inHash === payload.inHash)) {
                state.routerTransactions.push(payload)
            }
        },
        updateInLastCheckedBlock: (state, action: PayloadAction<{ inHash: string, block: number }>) => {

            const payload = action.payload;

            const matchingTransaction = state.routerTransactions.find(t => t.inHash === payload.inHash)
            if (!!matchingTransaction) {
                matchingTransaction.inLastCheckedBlock = Math.max(matchingTransaction.inLastCheckedBlock ?? 0, payload.block)
            }
        },
        updateInConfirmedBlocks: (state, action: PayloadAction<{ inHash: string, confirmedBlocks: number }>) => {
            const payload = action.payload;
            const matchingTransaction = state.routerTransactions.find(t => t.inHash === payload.inHash)
            if (!!matchingTransaction && !matchingTransaction.inConfirmedBlock) { //we call out confirm after last block because backend can be behind make sure it cant keep getting set
                matchingTransaction.inConfirmedBlocks = payload.confirmedBlocks
                if (matchingTransaction.inConfirmedBlocks >= matchingTransaction.inConfirmationsRequired) {
                    matchingTransaction.inTransactionConfirmed = true
                    matchingTransaction.inConfirmedBlock = matchingTransaction.inLastCheckedBlock
                }
            }
        },
        setInTransactionFailed: (state, action: PayloadAction<{ inHash: string }>) => {
            const payload = action.payload;

            const matchingTransaction = state.routerTransactions.find(t => t.inHash === payload.inHash)
            if (!!matchingTransaction) {
                matchingTransaction.inTransactionFailed = true
                matchingTransaction.inLastCheckedBlock = null
                matchingTransaction.inConfirmedBlocks = null
                matchingTransaction.inTransactionPending = false
            }
        },
        updateOutLastCheckedBlock: (state, action: PayloadAction<{ inHash: string, block: number }>) => {

            const payload = action.payload;

            const matchingTransaction = state.routerTransactions.find(t => t.inHash === payload.inHash)
            if (!!matchingTransaction) {
                matchingTransaction.outLastCheckedBlock = Math.max(matchingTransaction.outLastCheckedBlock ?? 0, payload.block)
            }
        },
        updateOutConfirmedBlocks: (state, action: PayloadAction<{ inHash: string, confirmedBlocks: number }>) => {
            const payload = action.payload;
            const matchingTransaction = state.routerTransactions.find(t => t.inHash === payload.inHash)
            if (!!matchingTransaction && !matchingTransaction.outConfirmedBlock) { //we call out confirm after last block because backend can be behind make sure it cant keep getting set
                matchingTransaction.outConfirmedBlocks = payload.confirmedBlocks
                if (matchingTransaction.outConfirmedBlocks >= matchingTransaction.outConfirmationsRequired) {
                    matchingTransaction.outTransactionConfirmed = true
                    matchingTransaction.outConfirmedBlock = matchingTransaction.outLastCheckedBlock
                }
            }
        },
        setOutTransactionHash: (state, action: PayloadAction<{ inHash: string, outTransactionHash: string }>) => {
            const payload = action.payload;

            const matchingTransaction = state.routerTransactions.find(t => t.inHash === payload.inHash)
            if (!!matchingTransaction && !matchingTransaction.outTransactionHash) {
                matchingTransaction.outTransactionHash = payload.outTransactionHash
            }
        },
        setOutTransactionFailed: (state, action: PayloadAction<{ inHash: string, outTransactionHash: string }>) => {
            const payload = action.payload;

            const matchingTransaction = state.routerTransactions.find(t => t.inHash === payload.inHash && t.outTransactionHash === payload.outTransactionHash)
            if (!!matchingTransaction && !!payload.outTransactionHash) {
                matchingTransaction.outPreviousFailedTransactionHash = payload.outTransactionHash
                matchingTransaction.outLastCheckedBlock = null
                matchingTransaction.outConfirmedBlocks = null
                matchingTransaction.outTransactionPending = false
                matchingTransaction.outTransactionHash = null
            }
        },
        updateInTransactionPending: (state, action: PayloadAction<{ inHash: string, pending: boolean }>) => {

            const payload = action.payload;

            const matchingTransaction = state.routerTransactions.find(t => t.inHash === payload.inHash)
            if (!!matchingTransaction) {
                matchingTransaction.inTransactionPending = payload.pending
            }
        },
        updateOutTransactionPending: (state, action: PayloadAction<{ inHash: string, pending: boolean }>) => {

            const payload = action.payload;

            const matchingTransaction = state.routerTransactions.find(t => t.inHash === payload.inHash)
            if (!!matchingTransaction) {
                matchingTransaction.outTransactionPending = payload.pending
            }
        },
        clearAllTransactions: (state, action: PayloadAction<void>) => {
            for (const [transactionTypeString, transactions] of Object.entries(state)) {
                if (Array.isArray(transactions)) {
                    (state as any)[transactionTypeString] = []
                }
            }
        }
    }
})

export const { addRouterTransaction, updateInLastCheckedBlock, updateOutLastCheckedBlock, setOutTransactionHash, setOutTransactionFailed, clearAllTransactions, updateInTransactionPending, updateOutTransactionPending, updateInConfirmedBlocks, updateOutConfirmedBlocks } = transactionsSlice.actions
export default transactionsSlice.reducer
export const selectRouterTransactions = (state: AppState) => state?.transactions?.routerTransactions
export const selectAllRouterTransactionsFromLastDay: (state: AppState) => RouterTransaction[] = createSelector([selectRouterTransactions], (transactions) => {
    const time = new Date().getTime()
    return transactions.filter(t => ((time - t.addedAt) < 1000 * 60 * 60 * 24))
})




export const shouldCheckInReceiptOnBlock = (transaction: RouterTransaction, latestBlock: number): boolean => {
    if (transaction.inTransactionFailed) {
        return false
    }

    if (!transaction.inTransactionPending) {
        return false
    }

    const blocksSinceCheck = latestBlock - (transaction.inLastCheckedBlock ?? 0)
    const minutesPending = (new Date().getTime() - transaction.addedAt) / 1000 / 60;

    return shouldCheck(minutesPending, blocksSinceCheck)
}

export const shouldCheckOutReceiptOnBlock = (transaction: RouterTransaction, latestBlock: number): boolean => {

    if (!transaction.outTransactionPending) {
        return false
    }
    const blocksSinceCheck = latestBlock - (transaction.outLastCheckedBlock ?? 0)
    const minutesPending = (new Date().getTime() - transaction.addedAt) / 1000 / 60;

    return shouldCheck(minutesPending, blocksSinceCheck)
}

export const shouldCheckInConfirmationsOnBlock = (transaction: RouterTransaction, latestBlock: number): boolean => {
    //do this because backend fetches stale blocks sometimes ??
    if (!!transaction.inConfirmedBlock) {
        const blocksSinceConfirm = latestBlock - transaction.inConfirmedBlock
        return blocksSinceConfirm < 5 && blocksSinceConfirm > 0
    }
    if (transaction.inTransactionPending) {
        return false
    }
    if (transaction.inTransactionConfirmed) {
        return false
    }
    const blocksSinceCheck = latestBlock - (transaction.inLastCheckedBlock ?? 0)
    const minutesPending = (new Date().getTime() - transaction.addedAt) / 1000 / 60;

    return shouldCheck(minutesPending, blocksSinceCheck)
}

export const shouldCheckOutConfirmationsOnBlock = (transaction: RouterTransaction, latestBlock: number): boolean => {
    //do this because backend fetches stale blocks sometimes ??
    if (!!transaction.outConfirmedBlock) {
        const blocksSinceConfirm = latestBlock - transaction.outConfirmedBlock
        return blocksSinceConfirm < 5 && blocksSinceConfirm > 0
    }

    if (!transaction.outTransactionHash) {
        return false
    }
    if (transaction.outTransactionPending) {
        return false
    }
    if (transaction.outTransactionConfirmed) {
        return false
    }
    const blocksSinceCheck = latestBlock - (transaction.outLastCheckedBlock ?? 0)
    const minutesPending = (new Date().getTime() - transaction.addedAt) / 1000 / 60;

    return shouldCheck(minutesPending, blocksSinceCheck)
}

function shouldCheck(minutesPending: number, blocksSinceCheck: number): boolean {
    if (blocksSinceCheck < 1) return false;
    if (minutesPending > 60 * 24) {
        // every 100 blocks if pending for longer than a day
        return blocksSinceCheck > 100;
    } else if (minutesPending > 60) {
        // every 10 blocks if pending for longer than an hour
        return blocksSinceCheck > 10;
    } else if (minutesPending > 5) {
        // every 3 blocks if pending more than 5 minutes
        return blocksSinceCheck > 2;
    } else {
        // otherwise every block
        return true;
    }
}