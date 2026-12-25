import { createSlice, PayloadAction } from "@reduxjs/toolkit"
import { AppState } from ".."

export type BlockNumberForChain = { chainId: number, blockNumber: number }
export type BlockNumbersSlice = BlockNumberForChain[]

const blockNumbersSlice = createSlice({
  name: "blockNumbersSlice",
  initialState: [] as BlockNumbersSlice,
  reducers: {
    setBlockNumber: (state, action: PayloadAction<{ chainId: number, blockNumber: number }>) => {
      const { chainId, blockNumber } = action.payload
      const existingChain = state.find(chain => chain.chainId === chainId)

      if (!!existingChain) {
        // ChainId found, update blockNumber
        existingChain.blockNumber = blockNumber
      } else {
        // ChainId not found, add new object
        state.push({ chainId, blockNumber })
      }
    }
  }
})

export const { setBlockNumber } = blockNumbersSlice.actions
export default blockNumbersSlice.reducer

export const selectBlockNumbers = (state: AppState) => state?.blockNumbers
