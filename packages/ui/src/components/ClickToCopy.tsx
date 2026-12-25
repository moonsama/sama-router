/** @format */

import { Box, useClipboard, useToast } from '@chakra-ui/react';
import { useEffect } from 'react';
import { Copy } from 'tabler-icons-react';

export type ClickToCopyProps = React.FC<{
  contents: string;
  sizeInPx: number;
}>;

const ClickToCopy: ClickToCopyProps = ({ contents, sizeInPx }) => {
  const { onCopy, value, setValue, hasCopied } = useClipboard(contents);
  const toast = useToast();
  useEffect(() => {
    if (hasCopied) {
      // Close all existing toasts
      toast.closeAll();

      // Show a new toast
      toast({
        title: 'Copied',
        description: 'Contents have been copied to clipboard',
        status: 'success',
        duration: 3000,
        isClosable: true,
      });
    }
  }, [hasCopied, toast]);
  return (
    <Box onClick={onCopy} cursor="pointer">
      <Copy color="#BC90F9" size={`${sizeInPx}px`}></Copy>
    </Box>
  );
};
export default ClickToCopy;
