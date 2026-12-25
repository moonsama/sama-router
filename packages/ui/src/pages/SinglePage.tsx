/** @format */

import { Box, useToast } from '@chakra-ui/react';
import { useEffect, useRef } from 'react';
import { useDispatch } from 'react-redux';
import Panels from '../components/Panels';
import { useOracleControllerConfigQuery } from '../state/api';
import { clearAllTransactions } from '../state/slices/transactionsSlice';
const SinglePage = () => {
  const { data: configData, isLoading: isConfigLoading, error: configError } = useOracleControllerConfigQuery();
  const toast = useToast();
  const toastShown = useRef(false); // This ref will keep track of the toast's display status
  const dispatch = useDispatch();

  useEffect(() => {
    if (!toastShown.current) {
      // Check if the toast hasn't been shown yet
      try {
        // Attempt to parse the query string
        const searchParams = new URLSearchParams(window.location.search);
        const reset = searchParams.get('reset');

        if (reset === 'true') {
          dispatch(clearAllTransactions());

          toast({
            title: 'Router UI Reset',
            description: 'The router UI has been successfully reset.',
            status: 'info',
            duration: 5000,
            isClosable: true,
            position: 'top',
          });

          toastShown.current = true;
        }
      } catch (error) {
        console.error('Error parsing query parameters: ', error);
      }
    }
  }, []); // Empty dependency array means this effect runs once on mount
  return (
    <Box position="fixed" h="100%" w="100%" bgGradient="linear(to bottom, #1A202C, #442D72)">
      <Box position="relative" h="100%" overflowY="auto" paddingLeft={{ base: '11px', md: '40px' }} paddingRight={{ base: '11px', md: '40px' }}>
        <Panels></Panels>
      </Box>
    </Box>
  );
};

export default SinglePage;
