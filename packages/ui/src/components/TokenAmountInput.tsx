import { Button, FormControl, FormHelperText, FormLabel, Input, InputGroup, InputRightElement } from '@chakra-ui/react';
import React, { ChangeEvent, KeyboardEvent, useEffect, useState } from 'react';
import { formatUnits, parseUnits, removeTrailingZeros } from '../common/helper';

export interface TokenAmountInputProps {
  decimals: number;
  balance?: bigint;
  onSubmit: (value: bigint) => void;
  isDisabled: boolean;
  isDirty: boolean;
  gasAmount: bigint;
  isNative: boolean;
  label: string;
  onValidationChange: (isValid: boolean) => void;
  onAmountChange: (amount: bigint) => void;
  lastCleared: number;
}

const TokenAmountInput: React.FC<TokenAmountInputProps> = ({ decimals, balance, onSubmit, isDisabled, isDirty, gasAmount, isNative, label, onValidationChange, onAmountChange, lastCleared }) => {
  const [value, setValue] = useState('');
  const [amount, setAmount] = useState(BigInt(0));
  const [isValid, setIsValid] = useState(false);
  // This effect will be triggered when the parent component calls clearInput
  useEffect(() => {
    setValue('');
    setAmount(BigInt(0));
    setIsValid(false);
    onValidationChange(false);
  }, [lastCleared]);

  const validateInput = (val: string, amount: bigint): boolean => {
    // Remove leading zeros
    val = val.replace(/^0+/, '');

    // Check if value is numeric, has at most the specified number of decimals, is not exceeding the balance, and is not empty
    return val !== '' && new RegExp(`^\\d*\\.?\\d{0,${decimals}}$`).test(val) && (!balance || amount <= balance);
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value;

    // Remove invalid characters and restrict decimal places
    val = val.replace(/[^0-9.]/g, '').replace(new RegExp(`^(\\d*\\.\\d{0,${decimals}}).*`), '$1');

    setValue(val);
    const newAmount = parseUnits(val, decimals);
    setAmount(newAmount);
    const newValidity = validateInput(val, newAmount);
    setIsValid(newValidity);
    onAmountChange(newAmount);
    onValidationChange(newValidity);
  };

  const handleEnterPress = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && isValid) {
      onSubmit(amount);
    }
  };

  const handleMaxClick = () => {
    if (balance && !isDisabled) {
      const balanceWithoutGas = isNative ? parseUnits(formatUnits(balance - gasAmount, decimals), decimals) : balance;
      setValue(removeTrailingZeros(formatUnits(balanceWithoutGas, decimals)));
      setAmount(balanceWithoutGas);
      const newValidity = validateInput(formatUnits(balanceWithoutGas, decimals), balanceWithoutGas);
      setIsValid(newValidity);
      onAmountChange(balanceWithoutGas);
      onValidationChange(newValidity);
    }
  };

  const insufficientBalance = balance ? amount > balance : false;
  const remainingBalance = balance ? balance - amount : undefined;
  const showInvalidError = isDirty && !isValid; // Determine whether to show the invalid error

  return (
    <FormControl>
      <FormLabel>{label}</FormLabel>
      <InputGroup>
        <Input
          pr={isNative ? '95px' : '55px'}
          type="number"
          //number inputs accepts e dont allow it!!
          onKeyDown={(event) => {
            if (event.key === 'e' || event.key === 'E') event.preventDefault();
          }}
          onPaste={(event) => {
            // get pasted data
            const paste = event.clipboardData.getData('text');
            if (paste.toLowerCase().includes('e')) {
              event.preventDefault();
            }
          }}
          isDisabled={isDisabled}
          value={value}
          onChange={handleInputChange}
          onKeyUp={handleEnterPress as any}
          spellCheck="false"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
        />
        <InputRightElement>
          <Button onClick={handleMaxClick} color="purple.200" variant="ghost" h="24px" size="sm" minW={isNative ? '77px' : '37px'} mr={isNative ? '52px' : '12px'} isDisabled={!balance || isDisabled}>
            {isNative ? 'Max - Gas' : 'Max'}
          </Button>
        </InputRightElement>
      </InputGroup>

      {insufficientBalance ? ( // Show the invalid error if necessary
        <FormHelperText fontSize="12px" color="red">
          Insufficient balance.
        </FormHelperText>
      ) : showInvalidError ? (
        <FormHelperText fontSize="12px" color="red">
          Invalid amount.
        </FormHelperText>
      ) : (
        <FormHelperText fontSize="12px">{remainingBalance !== undefined ? `${removeTrailingZeros(formatUnits(remainingBalance, decimals))} remaining.` : '-- remaining.'}</FormHelperText>
      )}
    </FormControl>
  );
};

export default TokenAmountInput;
