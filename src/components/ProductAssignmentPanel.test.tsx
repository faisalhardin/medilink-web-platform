/** @vitest-environment happy-dom */
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PatientVisit } from '@models/patient';
import type { CheckoutProduct, TrxVisitProduct } from '@models/product';
import { UpdatePatientVisit } from '@requests/patient';
import { savedCartToCheckoutLines } from '@utils/common';
import { ProductAssignmentPanel } from './ProductAssignmentPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('i18next', () => ({ t: (key: string) => key }));
vi.mock('@requests/patient', () => ({ UpdatePatientVisit: vi.fn() }));
vi.mock('@requests/products', () => ({ ListProducts: vi.fn() }));
vi.mock('@components/Drawer', () => ({
  Drawer: ({ isOpen, children }: { isOpen: boolean; children: React.ReactNode }) =>
    isOpen ? <div data-testid="drawer">{children}</div> : null,
}));

const ordered = (id: number, quantity: number): TrxVisitProduct => ({
  id,
  id_trx_institution_product: id,
  id_trx_patient_visit: 1,
  id_dtl_patient_visit: 1,
  name: `Item ${id}`,
  unit_type: 'pcs',
  quantity,
  price: 1000,
  discount_rate: 0,
  discount_price: 0,
  total_price: quantity * 1000,
  adjusted_price: null,
  is_item: true,
  is_treatment: false,
});

// Same guard as PatientVisitDetail: the panel re-syncs on every new cart array.
const signature = (lines: CheckoutProduct[]) =>
  JSON.stringify(lines.map((l) => [l.id, l.quantity, l.adjusted_price]));

function Harness({
  orderedProducts,
  savedCart = [],
  onAssign = () => {},
}: {
  orderedProducts: TrxVisitProduct[];
  savedCart?: CheckoutProduct[];
  onAssign?: (lines: CheckoutProduct[]) => void;
}) {
  const [cart, setCart] = useState(() => savedCartToCheckoutLines(savedCart));
  return (
    <ProductAssignmentPanel
      patientVisit={{ id: 1 } as PatientVisit}
      journeyPointId="jp"
      cartProducts={cart}
      orderedProducts={orderedProducts}
      updateSelectedProducts={(next) =>
        setCart((prev) => (signature(prev) === signature(next) ? prev : next))
      }
      onAssignProduct={onAssign}
      updatedOrderedProduct={() => {}}
    />
  );
}

describe('ProductAssignmentPanel already-ordered lines', () => {
  let container: HTMLDivElement;
  let root: Root;
  const orderedProducts = [ordered(1, 3), ordered(2, 2)];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(UpdatePatientVisit).mockClear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
  });

  const orderButton = () =>
    Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('product.proceedToOrder')
    );
  const rows = () => Array.from(container.querySelectorAll('[data-testid="drawer"] li'));
  const names = () => rows().map((r) => r.querySelector('input')!.id);
  const quantity = (row: number) =>
    (rows()[row].querySelector('input[type="number"]') as HTMLInputElement).value;
  const click = (row: number, label: string) =>
    act(() => {
      Array.from(rows()[row].querySelectorAll('button'))
        .find((b) => b.textContent === label)!
        .click();
    });
  const savedCart = async () => {
    await act(() => vi.advanceTimersByTimeAsync(1000));
    return vi.mocked(UpdatePatientVisit).mock.lastCall![0].product_cart!;
  };
  const open = (lines: TrxVisitProduct[]) => {
    act(() => root.render(<Harness orderedProducts={lines} />));
    act(() => orderButton()!.click());
  };

  it('hides the drawer button when every ordered line has quantity 0', () => {
    act(() => root.render(<Harness orderedProducts={[ordered(1, 0)]} />));
    expect(orderButton()).toBeUndefined();
  });

  it('increments from the ordered quantity', async () => {
    open(orderedProducts);
    click(0, '+');
    expect(quantity(0)).toBe('4');
    expect(await savedCart()).toContainEqual(expect.objectContaining({ id: 1, quantity: 4 }));
  });

  it('decrements from the ordered quantity', async () => {
    open(orderedProducts);
    click(0, '−');
    expect(quantity(0)).toBe('2');
    expect(await savedCart()).toContainEqual(expect.objectContaining({ id: 1, quantity: 2 }));
  });

  it('saves a price-only edit without moving the row', async () => {
    open(orderedProducts);
    const before = names();
    const input = rows()[1].querySelector('[data-testid="price-input"]') as HTMLInputElement;
    act(() => input.focus());
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '1.500');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });

    expect(names()).toEqual(before);
    // a price-only change has no quantity badge
    expect(Array.from(container.querySelectorAll('span')).some((s) => s.textContent === '0')).toBe(false);
    expect(document.activeElement).toBe(input);
    expect(await savedCart()).toContainEqual(
      expect.objectContaining({ id: 2, quantity: 2, adjusted_price: 1500 })
    );
  });

  it('keeps a saved custom price on load and at checkout', () => {
    const onAssign = vi.fn();
    const line = { ...ordered(1, 2), total_price: 2000, adjusted_price: 4000 };
    const saved = { id: 1, name: 'Item 1', unit_type: 'pcs', price: 1000, quantity: 2, total_price: 2000, adjusted_price: 4000 };
    act(() =>
      root.render(<Harness orderedProducts={[line]} savedCart={[saved]} onAssign={onAssign} />)
    );
    act(() => container.querySelector<HTMLButtonElement>('li button')!.click());

    expect(container.textContent).not.toContain('2.000');
    expect(container.querySelector('del')).toBeNull();

    act(() => orderButton()!.click());
    act(() =>
      Array.from(container.querySelectorAll('button'))
        .find((b) => b.textContent === 'product.checkout')!
        .click()
    );
    expect(onAssign.mock.lastCall![0]).toEqual([expect.objectContaining({ id: 1, adjusted_price: 4000 })]);
  });

  it('shows the ordered and the new price after a price edit', () => {
    const saved = { id: 1, name: 'Item 1', unit_type: 'pcs', price: 1000, quantity: 3, total_price: 3000, adjusted_price: 2500 };
    act(() => root.render(<Harness orderedProducts={[ordered(1, 3)]} savedCart={[saved]} />));

    expect(container.querySelector('del')!.textContent).toContain('3.000');
    expect(container.querySelector('li')!.textContent).toContain('2.500');
  });
});
