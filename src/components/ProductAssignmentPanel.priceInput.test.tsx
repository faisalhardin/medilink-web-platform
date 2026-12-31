/** @vitest-environment happy-dom */
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState, useCallback } from 'react';
import { formatPrice } from '@utils/common';
import { ProductQuantityPanel } from './ProductAssignmentPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('i18next', () => ({
  t: (key: string) => key,
}));

interface TestWrapperProps {
  initialPrice: number;
  onPriceChange: (price: number) => void;
}

function ProductQuantityPanelTestWrapper({ initialPrice, onPriceChange }: TestWrapperProps) {
  const [adjustedPrice, setAdjustedPriceState] = useState(initialPrice);

  const handleSetAdjustedPrice = useCallback((price: number) => {
    setAdjustedPriceState(price);
    onPriceChange(price);
  }, [onPriceChange]);

  return (
    <ProductQuantityPanel
      name="Test Product"
      unitType="pcs"
      cartQuantity={2}
      orderedQuantity={2}
      price={15000}
      adjustedPrice={adjustedPrice}
      variant="checkout"
      decrementQuantity={() => {}}
      incrementQuantity={() => {}}
      setQuantity={() => {}}
      setAdjustedPrice={handleSetAdjustedPrice}
      onRemove={() => {}}
    />
  );
}

describe('ProductQuantityPanel price input focus/type/blur behavior', () => {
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

  const getPriceInput = () => container.querySelector('[data-testid="price-input"]') as HTMLInputElement;

  const focusInput = async () => {
    await act(async () => {
      const input = getPriceInput();
      input.focus();
    });
  };

  const blurInput = async () => {
    await act(async () => {
      const input = getPriceInput();
      input.blur();
    });
  };

  const typeValue = async (value: string) => {
    await act(async () => {
      const input = getPriceInput();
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
      root.render(<ProductQuantityPanelTestWrapper initialPrice={15000} onPriceChange={onPriceChange} />);
    });

    const input = getPriceInput();
    expect(input.value).toBe(formatPrice(15000));
    expect(input.value).toMatch(/Rp/);
  });

  it('shows raw numeric value on focus', async () => {
    const onPriceChange = vi.fn();

    await act(async () => {
      root.render(<ProductQuantityPanelTestWrapper initialPrice={15000} onPriceChange={onPriceChange} />);
    });

    await focusInput();
    const input = getPriceInput();
    expect(input.value).toBe('15000');
    expect(input.value).not.toMatch(/Rp/);
  });

  it('allows typing new numeric values while focused', async () => {
    const onPriceChange = vi.fn();

    await act(async () => {
      root.render(<ProductQuantityPanelTestWrapper initialPrice={15000} onPriceChange={onPriceChange} />);
    });

    await focusInput();
    await typeValue('12345');

    const input = getPriceInput();
    expect(input.value).toBe('12345');
    expect(onPriceChange).toHaveBeenCalledWith(12345);
  });

  it('allows typing 0 as a valid price', async () => {
    const onPriceChange = vi.fn();

    await act(async () => {
      root.render(<ProductQuantityPanelTestWrapper initialPrice={15000} onPriceChange={onPriceChange} />);
    });

    await focusInput();
    await typeValue('0');

    const input = getPriceInput();
    expect(input.value).toBe('0');
    expect(onPriceChange).toHaveBeenCalledWith(0);
  });

  it('allows backspacing to empty (which parses as 0)', async () => {
    const onPriceChange = vi.fn();

    await act(async () => {
      root.render(<ProductQuantityPanelTestWrapper initialPrice={15000} onPriceChange={onPriceChange} />);
    });

    await focusInput();
    await typeValue('');

    const input = getPriceInput();
    expect(input.value).toBe('');
    expect(onPriceChange).toHaveBeenCalledWith(0);
  });

  it('formats price on blur', async () => {
    const onPriceChange = vi.fn();

    await act(async () => {
      root.render(<ProductQuantityPanelTestWrapper initialPrice={15000} onPriceChange={onPriceChange} />);
    });

    await focusInput();
    await typeValue('25000');
    await blurInput();

    const input = getPriceInput();
    expect(input.value).toBe(formatPrice(25000));
    expect(input.value).toMatch(/Rp/);
  });

  it('preserves Rp 0 formatting on blur after editing to 0', async () => {
    const onPriceChange = vi.fn();

    await act(async () => {
      root.render(<ProductQuantityPanelTestWrapper initialPrice={15000} onPriceChange={onPriceChange} />);
    });

    await focusInput();
    await typeValue('0');
    await blurInput();

    const input = getPriceInput();
    expect(input.value).toBe(formatPrice(0));
    expect(onPriceChange).toHaveBeenCalledWith(0);
  });

  it('rejects non-numeric characters', async () => {
    const onPriceChange = vi.fn();

    await act(async () => {
      root.render(<ProductQuantityPanelTestWrapper initialPrice={15000} onPriceChange={onPriceChange} />);
    });

    await focusInput();
    const input = getPriceInput();
    const valueBefore = input.value;

    await typeValue('Rp 15000');

    expect(input.value).toBe(valueBefore);
  });

  it('reads "." as the thousands separator', async () => {
    const onPriceChange = vi.fn();
    act(() => {
      root.render(<ProductQuantityPanelTestWrapper initialPrice={30000} onPriceChange={onPriceChange} />);
    });

    await focusInput();
    await typeValue('150.000');

    expect(onPriceChange).toHaveBeenLastCalledWith(150000);
  });

  it('ignores a comma so "150,000" cannot become 150', async () => {
    const onPriceChange = vi.fn();
    act(() => {
      root.render(<ProductQuantityPanelTestWrapper initialPrice={30000} onPriceChange={onPriceChange} />);
    });

    await focusInput();
    await typeValue('150,');

    expect(onPriceChange).not.toHaveBeenCalled();
    expect(getPriceInput().value).toBe('30000');
  });
});
