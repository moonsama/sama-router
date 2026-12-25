import { createContext, useContext } from 'react';
import { OracleConfigResponseDto } from '../state/api';

// Create the context
export const OracleConfigContext = createContext<OracleConfigResponseDto>({ chains: [], routes: [], nonceMessagePrefix: "" });

// Create a custom hook for easy access to the OracleConfig context
export const useOracleConfig = () => {
    const context = useContext(OracleConfigContext);
    if (!context) {
        throw new Error('useOracleConfig must be used within a OracleConfigProvider');
    }
    return context;
};