/** @vitest-environment happy-dom */
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEffect, useState } from 'react';
import { formatPrice } from '@utils/common';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('i18next', () => ({
  t: (key: string) => key,
}));

interface PriceInputProps {
  initialPrice: number;
  onPriceChange: (price: number) => void;
}

function PriceInputTestWrapper({ initialPrice, onPriceChange }: PriceInputProps) {
  const [priceDisplayValue, setPriceDisplayValue] = useState('');
  const [isEditingPrice, setIsEditingPrice] = useState(false);
  const [adjustedPrice, setAdjustedPrice] = useState(initialPrice);

  const parsePrice = (str: string): number => {
    return parseFloat(str.replace(/[^\d.-]/g, '')) || 0;
  };

  // This is the fixed version: only update display when NOT editing
  // The bug was having a second useEffect that ran unconditionally
  useEffect(() => {
    if (!isEditingPrice) {
      setPriceDisplayValue(formatPrice(adjustedPrice));
    }
  }, [adjustedPrice, isEditingPrice]);

  const handlePriceChange = (value: string) => {
    if (/^[\d,]*\.?\d*$/.test(value)) {
      setPriceDisplayValue(value);
      const newPrice = parsePrice(value);
      setAdjustedPrice(newPrice);
      onPriceChange(newPrice);
    }
  };

  const handlePriceInputFocus = () => {
    setIsEditingPrice(true);
    setPriceDisplayValue(adjustedPrice.toString());
  };

  const handlePriceInputBlur = () => {
    setIsEditingPrice(false);
  };

  return (
    <input
      data-testid="price-input"
      className="price-input"
      type="text"
      value={priceDisplayValue}
      onFocus={handlePriceInputFocus}
      onBlur={handlePriceInputBlur}
      onChange={(e) => handlePriceChange(e.target.value)}
    />
  );
}

describe('Price input focus/type/blur behavior', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const getInput = () => container.querySelector('[data-testid="price-input"]') as HTMLInputElement;

  const focusInput = async () => {
    await act(async () => {
      const input = getInput();
      input.focus();
    });
  };

  const blurInput = async () => {
    await act(async () => {
      const input = getInput();
      input.blur();
    });
  };

  const typeValue = async (value: string) => {
    await act(async () => {
      const input = getInput();
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value'
      )?.set;
      nativeInputValueSetter?.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  };

  it('displays formatted price when not focused', async () => {
    const onPriceChange = vi.fn();

    await act(async () => {
      root.render(<PriceInputTestWrapper initialPrice={15000} onPriceChange={onPriceChange} />);
    });

    const input = getInput();
    expect(input.value).toBe(formatPrice(15000));
    expect(input.value).toMatch(/Rp/);
  });

  it('shows raw numeric value on focus', async () => {
    const onPriceChange = vi.fn();

    await act(async () => {
      root.render(<PriceInputTestWrapper initialPrice={15000} onPriceChange={onPriceChange} />);
    });

    await focusInput();
    const input = getInput();
    expect(input.value).toBe('15000');
    expect(input.value).not.toMatch(/Rp/);
  });

  it('allows typing new numeric values while focused', async () => {
    const onPriceChange = vi.fn();

    await act(async () => {
      root.render(<PriceInputTestWrapper initialPrice={15000} onPriceChange={onPriceChange} />);
    });

    await focusInput();
    await typeValue('12345');

    const input = getInput();
    expect(input.value).toBe('12345');
    expect(onPriceChange).toHaveBeenCalledWith(12345);
  });

  it('allows typing 0 as a valid price', async () => {
    const onPriceChange = vi.fn();

    await act(async () => {
      root.render(<PriceInputTestWrapper initialPrice={15000} onPriceChange={onPriceChange} />);
    });

    await focusInput();
    await typeValue('0');

    const input = getInput();
    expect(input.value).toBe('0');
    expect(onPriceChange).toHaveBeenCalledWith(0);
  });

  it('allows backspacing to empty (which parses as 0)', async () => {
    const onPriceChange = vi.fn();

    await act(async () => {
      root.render(<PriceInputTestWrapper initialPrice={15000} onPriceChange={onPriceChange} />);
    });

    await focusInput();
    await typeValue('');

    const input = getInput();
    expect(input.value).toBe('');
    expect(onPriceChange).toHaveBeenCalledWith(0);
  });

  it('formats price on blur', async () => {
    const onPriceChange = vi.fn();

    await act(async () => {
      root.render(<PriceInputTestWrapper initialPrice={15000} onPriceChange={onPriceChange} />);
    });

    await focusInput();
    await typeValue('25000');
    await blurInput();

    const input = getInput();
    expect(input.value).toBe(formatPrice(25000));
    expect(input.value).toMatch(/Rp/);
  });

  it('preserves Rp 0 formatting on blur after editing to 0', async () => {
    const onPriceChange = vi.fn();

    await act(async () => {
      root.render(<PriceInputTestWrapper initialPrice={15000} onPriceChange={onPriceChange} />);
    });

    await focusInput();
    await typeValue('0');
    await blurInput();

    const input = getInput();
    expect(input.value).toBe(formatPrice(0));
    expect(onPriceChange).toHaveBeenCalledWith(0);
  });

  it('rejects non-numeric characters', async () => {
    const onPriceChange = vi.fn();

    await act(async () => {
      root.render(<PriceInputTestWrapper initialPrice={15000} onPriceChange={onPriceChange} />);
    });

    await focusInput();
    const input = getInput();
    const valueBefore = input.value;

    // Try to type "Rp 15000" which should be rejected
    await typeValue('Rp 15000');

    // The value should not have changed because it contains non-numeric chars
    expect(input.value).toBe(valueBefore);
  });

  it('allows decimal point in value', async () => {
    const onPriceChange = vi.fn();

    await act(async () => {
      root.render(<PriceInputTestWrapper initialPrice={15000} onPriceChange={onPriceChange} />);
    });

    await focusInput();
    await typeValue('150.50');

    const input = getInput();
    expect(input.value).toBe('150.50');
    expect(onPriceChange).toHaveBeenCalledWith(150.5);
  });
});
