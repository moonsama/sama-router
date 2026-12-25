import { Box, HStack, Spinner, VStack } from '@chakra-ui/react';
import { ReactNode } from 'react';

export type PanelTopSectionProps = React.FC<{
  isLoading: boolean;
  error: string | undefined;
  topText: string;
  bottomText: string;
  showRightDivider: boolean;
  children: ReactNode; //serves as icon
}>;

const PanelTopSection: PanelTopSectionProps = ({ isLoading, error, topText, bottomText, showRightDivider, children }) => {
  return (
    <HStack spacing="0">
      <Box>{children}</Box>
      <Box w="8px"></Box>
      <VStack spacing="0" paddingRight="12px" borderRight={showRightDivider ? '1px solid rgba(255, 255, 255, 0.24)' : 'none'}>
        <Box w="100%" textAlign="left" fontFamily="Orbitron" fontSize="12px" lineHeight="120%" color="white" fontWeight="500" h="16px">
          {isLoading && <Spinner h="15px" w="15px" color="purple.200" size="xs" />}
          {!!error && <>Error</>}
          {!!!error && !isLoading && <>{topText}</>}
        </Box>
        <Box w="100%" textAlign="left" fontFamily="Rubik" fontSize="12px" lineHeight="16px" color="gray.400" letterSpacing="0.025em" fontWeight="500">
          {bottomText}
        </Box>
      </VStack>
    </HStack>
  );
};
export default PanelTopSection;
