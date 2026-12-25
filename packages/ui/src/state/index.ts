import { persistStore, persistReducer } from 'redux-persist';
import storage from 'redux-persist/lib/storage';
import { api } from './api';
import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import inModalSlice from './slices/inModalSlice';
import blockNumbersSlice from './slices/blockNumbersSlice';
import transactionsSlice from './slices/transactionsSlice';
import outModalSlice from './slices/outModalSlice';
import { 
  FLUSH, 
  REHYDRATE, 
  PAUSE, 
  PERSIST, 
  PURGE, 
  REGISTER 
} from 'redux-persist';

// Only persist transactions
const transactionsPersistConfig = {
  key: 'transactions',
  storage: storage,
};

const rootReducer = combineReducers({
  transactions: persistReducer(transactionsPersistConfig, transactionsSlice),
  inModal: inModalSlice,
  outModal: outModalSlice,
  blockNumbers: blockNumbersSlice,
  [api.reducerPath]: api.reducer,
});

// No need for a separate root persist config since we're only persisting transactions
// and that's handled by the specific config above
const store = configureStore({
  reducer: rootReducer, // Use rootReducer directly, not persisted at root level
  middleware: (getDefaultMiddleware) => 
    getDefaultMiddleware({
      serializableCheck: {
        // Ignore Redux Persist actions that contain non-serializable values
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
      },
    }).concat(api.middleware),
});

// Setup API listeners
setupListeners(store.dispatch);

export const persistor = persistStore(store);
export default store;

export type AppState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;