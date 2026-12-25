import { createSlice, PayloadAction } from "@reduxjs/toolkit"
import { AppState } from ".."
import { TokenWithDecimalsDto } from "../api"

export interface OutModalSlice {
    modalOpen: boolean,
    inHash: string | null,
    inToken: TokenWithDecimalsDto | null,
    outToken: TokenWithDecimalsDto | null,
    amount: string | null,
}


const outModalSlice = createSlice({
    name: "outModalSlice",
    initialState: { modalOpen: false, inHash: null, inToken: null, outToken: null, amount: null } as OutModalSlice,
    reducers: {
        closeOutModal: (state) => {
            state.modalOpen = false
        },
        openOutModal: (state) => {
            state.modalOpen = true
        },
        setOutModalConfig: (state, action: PayloadAction<{ inHash: string, inToken: TokenWithDecimalsDto, outToken: TokenWithDecimalsDto, amount: string }>) => {
            console.log(`setOutModalConfig`, action.payload)
            state.inHash = action.payload.inHash
            state.inToken = action.payload.inToken
            state.outToken = action.payload.outToken
            state.amount = action.payload.amount
        }
    }
})

export const { closeOutModal, openOutModal, setOutModalConfig } = outModalSlice.actions
export default outModalSlice.reducer

export const selectOutModalOpen = (state: AppState) => state?.outModal?.modalOpen
export const selectOutModalInHash = (state: AppState) => state?.outModal?.inHash
export const selectOutModalInToken = (state: AppState) => state?.outModal?.inToken
export const selectOutModalOutToken = (state: AppState) => state?.outModal?.outToken
export const selectOutModalAmount = (state: AppState) => state?.outModal?.amount
