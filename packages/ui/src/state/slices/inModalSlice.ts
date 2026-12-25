import { createSlice, PayloadAction } from "@reduxjs/toolkit"
import { AppState } from ".."
import { TokenWithDecimalsDto } from "../api"

export interface InModalSlice {
    modalOpen: boolean,
    inToken: TokenWithDecimalsDto | null,
    outToken: TokenWithDecimalsDto | null,
    amount: string | null,
}


const inModalSlice = createSlice({
    name: "inModalSlice",
    initialState: { modalOpen: false, inToken: null, outToken: null, amount: null } as InModalSlice,
    reducers: {
        closeInModal: (state) => {
            state.modalOpen = false
        },
        openInModal: (state) => {
            state.modalOpen = true
        },
        setInModalConfig: (state, action: PayloadAction<{ inToken: TokenWithDecimalsDto, outToken: TokenWithDecimalsDto, amount: string }>) => {
            state.inToken = action.payload.inToken
            state.outToken = action.payload.outToken
            state.amount = action.payload.amount
        }
    }
})

export const { closeInModal, openInModal, setInModalConfig } = inModalSlice.actions
export default inModalSlice.reducer

export const selectInModalOpen = (state: AppState) => state?.inModal?.modalOpen
export const selectInModalInToken = (state: AppState) => state?.inModal?.inToken
export const selectInModalOutToken = (state: AppState) => state?.inModal?.outToken
export const selectInModalAmount = (state: AppState) => state?.inModal?.amount
