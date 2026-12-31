/** @vitest-environment happy-dom */
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PatientVisit } from '@models/patient';
import type { CheckoutProduct, TrxVisitProduct } from '@models/product';
import { UpdatePatientVisit } from '@requests/patient';
import { ListProducts } from '@requests/products';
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
  JSON.stringify(lines.map((l) => [l.id, l.quantity, l.adjusted_price, Boolean(l.marked_for_removal)]));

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

  it('keeps a saved custom price on load and at checkout', async () => {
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
    await checkout();
    expect(onAssign.mock.lastCall![0]).toEqual([expect.objectContaining({ id: 1, adjusted_price: 4000 })]);
  });

  it('shows the ordered and the new price after a price edit', () => {
    const saved = { id: 1, name: 'Item 1', unit_type: 'pcs', price: 1000, quantity: 3, total_price: 3000, adjusted_price: 2500 };
    act(() => root.render(<Harness orderedProducts={[ordered(1, 3)]} savedCart={[saved]} />));

    expect(container.querySelector('del')!.textContent).toContain('3.000');
    expect(container.querySelector('li')!.textContent).toContain('2.500');
  });

  const custom = { ...ordered(1, 2), adjusted_price: 1500 };
  const cartLine = (adjusted_price: number, quantity = 2): CheckoutProduct => ({
    id: 1, name: 'Item 1', unit_type: 'pcs', price: 1000, quantity, total_price: quantity * 1000, adjusted_price,
  });
  const priceInput = (row = 0) =>
    rows()[row].querySelector('[data-testid="price-input"]') as HTMLInputElement;
  const typePrice = (value: string) => {
    act(() => priceInput().focus());
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(priceInput(), value);
      priceInput().dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const checkout = () =>
    act(async () => {
      Array.from(container.querySelectorAll('button'))
        .find((b) => b.textContent === 'product.checkout')!
        .click();
    });

  it('ignores a stale list price saved in the cart of a custom-priced order', () => {
    act(() => root.render(<Harness orderedProducts={[custom]} savedCart={[cartLine(2000)]} />));
    expect(container.querySelector('del')).toBeNull();
    act(() => orderButton()!.click());
    expect(priceInput().value).toContain('1.500');
  });

  it('still lets the user type the list price over a custom price', async () => {
    const onAssign = vi.fn();
    act(() => root.render(<Harness orderedProducts={[custom]} onAssign={onAssign} />));
    act(() => orderButton()!.click());
    typePrice('2000');
    await checkout();
    expect(onAssign.mock.lastCall![0]).toEqual([expect.objectContaining({ adjusted_price: 2000 })]);
    expect(onAssign.mock.lastCall![0][0]).not.toHaveProperty('edited');
  });

  it('reprices at list price when the quantity returns to the ordered one', async () => {
    open([custom]);
    click(0, '+');
    expect(priceInput().value).toContain('3.000');
    click(0, '−');
    expect(quantity(0)).toBe('2');
    expect(priceInput().value).toContain('2.000');
    expect(rows()[0].querySelector('del')!.textContent).toContain('1.500');
    expect(await savedCart()).toEqual([expect.objectContaining({ quantity: 2, total_price: 2000, adjusted_price: undefined })]);
  });

  it('reprices at list price when a removal is undone', async () => {
    open([custom]);
    const remove = () => act(() => Array.from(rows()[0].querySelectorAll('button')).pop()!.click());
    remove();
    expect(quantity(0)).toBe('0');
    remove();
    expect(quantity(0)).toBe('2');
    expect(priceInput().value).toContain('2.000');
    expect(rows()[0].querySelector('del')!.textContent).toContain('1.500');
    expect(await savedCart()).toEqual([expect.objectContaining({ quantity: 2, total_price: 2000, adjusted_price: undefined })]);
  });

  it('reprices an ordered product added again from search', async () => {
    vi.mocked(ListProducts).mockResolvedValue([
      { id: 1, name: 'Item 1', price: 1000, quantity: 9, unit_type: 'pcs' },
    ] as never);
    act(() => root.render(<Harness orderedProducts={[ordered(1, 3)]} />));
    const search = container.querySelector('input[type="text"]') as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, 'item');
      search.dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => (container.querySelector('ul li') as HTMLElement).click());
    expect(await savedCart()).toEqual([
      expect.objectContaining({ id: 1, quantity: 4, total_price: 4000, adjusted_price: undefined }),
    ]);
  });

  it('waits for the pending cart save before ordering', async () => {
    let finishSave!: () => void;
    vi.mocked(UpdatePatientVisit).mockImplementationOnce(
      () => new Promise((resolve) => { finishSave = () => resolve(undefined as never); })
    );
    const onAssign = vi.fn();
    act(() => root.render(<Harness orderedProducts={[custom]} onAssign={onAssign} />));
    act(() => orderButton()!.click());
    typePrice('1700');
    await checkout();
    expect(UpdatePatientVisit).toHaveBeenCalledTimes(1);
    expect(onAssign).not.toHaveBeenCalled();
    await act(async () => finishSave());
    expect(onAssign).toHaveBeenCalledTimes(1);
  });

  // product_cart as the API returns it: unknown fields dropped, an unset price as null.
  const reload = async (lines: TrxVisitProduct[]) => {
    const stored = (await savedCart()).map(
      ({ id, name, unit_type, price, quantity, total_price, discount_rate, discount_price, adjusted_price }) => ({
        id, name, unit_type, price, quantity, total_price, discount_rate, discount_price,
        adjusted_price: adjusted_price ?? null,
      })
    ) as unknown as CheckoutProduct[];
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(<Harness orderedProducts={lines} savedCart={stored} />));
    act(() => orderButton()!.click());
  };

  it('keeps the list price after a reload when the quantity went up and back down', async () => {
    open([custom]);
    click(0, '+');
    click(0, '−');
    await reload([custom]);
    expect(priceInput().value).toContain('2.000');
    expect(rows()[0].querySelector('del')!.textContent).toContain('1.500');
  });

  it('keeps a typed price after a reload', async () => {
    open([custom]);
    typePrice('1700');
    await reload([custom]);
    expect(priceInput().value).toContain('1.700');
  });

  it('keeps the discount when a quantity change reprices the line', async () => {
    const discounted = { ...ordered(1, 2), discount_rate: 0.1, total_price: 1800 };
    open([discounted]);
    click(0, '+');
    expect(priceInput().value).toContain('2.700');
    click(0, '−');
    // same quantity and price as ordered, so nothing is pending
    expect(rows()[0].querySelector('del')).toBeNull();
    await reload([discounted]);
    expect(priceInput().value).toContain('1.800');
  });

  it('shows the discounted total on the drawer row', () => {
    open([{ ...ordered(1, 2), total_price: 1800 }]);
    expect(priceInput().value).toContain('1.800');
  });
});
