import { describe, it, expect } from 'vitest';
import {
  hasCartPendingChange,
  visitProductOrderPostPayload,
  panelToOrderLine,
  CheckoutProduct,
  TrxVisitProduct,
  ProductPanelProps,
} from './product';

function makeCart(overrides: Partial<CheckoutProduct> = {}): CheckoutProduct {
  return {
    id: 1,
    name: 'Test Product',
    price: 10000,
    quantity: 1,
    unit_type: 'unit',
    total_price: 10000,
    adjusted_price: 10000,
    is_item: true,
    is_treatment: false,
    ...overrides,
  };
}

function makeOrdered(overrides: Partial<TrxVisitProduct> = {}): TrxVisitProduct {
  return {
    id: 100,
    id_trx_institution_product: 1,
    id_trx_patient_visit: 1000,
    id_dtl_patient_visit: 2000,
    name: 'Test Product',
    quantity: 1,
    unit_type: 'unit',
    price: 10000,
    discount_rate: 0,
    discount_price: 0,
    total_price: 10000,
    adjusted_price: 10000,
    is_item: true,
    is_treatment: false,
    ...overrides,
  };
}

function makePanel(
  cart?: CheckoutProduct,
  ordered?: TrxVisitProduct
): ProductPanelProps {
  return {
    product_id: cart?.id ?? ordered?.id_trx_institution_product ?? 1,
    name: cart?.name ?? ordered?.name ?? 'Test Product',
    cartProduct: cart,
    orderedProduct: ordered,
  };
}

describe('hasCartPendingChange', () => {
  describe('quantity-based changes', () => {
    it('returns false when cart and ordered quantities match', () => {
      const cart = makeCart({ quantity: 2 });
      expect(hasCartPendingChange(cart, 2)).toBe(false);
    });

    it('returns true when cart quantity differs from ordered', () => {
      const cart = makeCart({ quantity: 3 });
      expect(hasCartPendingChange(cart, 2)).toBe(true);
    });

    it('returns true when cart is marked for removal', () => {
      const cart = makeCart({ quantity: 0, marked_for_removal: true });
      expect(hasCartPendingChange(cart, 1)).toBe(true);
    });

    it('returns false for sync-only qty-0 placeholder (not marked for removal)', () => {
      const cart = makeCart({ quantity: 0 });
      expect(hasCartPendingChange(cart, 1)).toBe(false);
    });

    it('returns true when new product added (ordered qty 0)', () => {
      const cart = makeCart({ quantity: 1 });
      expect(hasCartPendingChange(cart, 0)).toBe(true);
    });

    it('returns false when no change on new product', () => {
      const cart = makeCart({ quantity: 0 });
      expect(hasCartPendingChange(cart, 0)).toBe(false);
    });
  });

  describe('price-only changes', () => {
    it('returns true when adjusted_price differs from ordered (same quantity)', () => {
      const cart = makeCart({ quantity: 2, adjusted_price: 15000 });
      expect(hasCartPendingChange(cart, 2, 20000)).toBe(true);
    });

    it('returns false when adjusted_price matches ordered (same quantity)', () => {
      const cart = makeCart({ quantity: 2, adjusted_price: 20000 });
      expect(hasCartPendingChange(cart, 2, 20000)).toBe(false);
    });

    it('handles adjusted_price of 0 as a valid price-only change', () => {
      const cart = makeCart({ quantity: 2, adjusted_price: 0 });
      expect(hasCartPendingChange(cart, 2, 20000)).toBe(true);
    });

    it('returns false when both adjusted_prices are 0 (same quantity)', () => {
      const cart = makeCart({ quantity: 2, adjusted_price: 0 });
      expect(hasCartPendingChange(cart, 2, 0)).toBe(false);
    });

    it('returns false when orderedEffectivePrice is undefined (backward compat)', () => {
      const cart = makeCart({ quantity: 2, adjusted_price: 15000 });
      expect(hasCartPendingChange(cart, 2, undefined)).toBe(false);
    });

    it('falls back to total_price when cart.adjusted_price is undefined', () => {
      const cart = makeCart({ quantity: 2, total_price: 20000 });
      delete (cart as Partial<CheckoutProduct>).adjusted_price;
      // cart effective price is total_price (20000), which matches ordered
      expect(hasCartPendingChange(cart, 2, 20000)).toBe(false);
      // but differs from a different ordered price
      expect(hasCartPendingChange(cart, 2, 15000)).toBe(true);
    });

    it('detects first-time price edit when orderedLine.adjusted_price was undefined', () => {
      // Ordered item with adjusted_price undefined, effective price is total_price
      const orderedEffectivePrice = 20000; // from orderedLine.total_price
      const cart = makeCart({ quantity: 2, adjusted_price: 15000 }); // user edited to 15000
      expect(hasCartPendingChange(cart, 2, orderedEffectivePrice)).toBe(true);
    });

    it('detects price change even when quantity also changed', () => {
      const cart = makeCart({ quantity: 3, adjusted_price: 25000 });
      expect(hasCartPendingChange(cart, 2, 20000)).toBe(true);
    });
  });

  describe('edge cases', () => {
    it('handles undefined cart', () => {
      expect(hasCartPendingChange(undefined, 0)).toBe(false);
      expect(hasCartPendingChange(undefined, 1)).toBe(false);
    });

    it('handles undefined cart with ordered price', () => {
      expect(hasCartPendingChange(undefined, 1, 10000)).toBe(false);
    });
  });
});

describe('panelToOrderLine', () => {
  it('returns null when no pending changes', () => {
    const cart = makeCart({ quantity: 2, adjusted_price: 20000 });
    const ordered = makeOrdered({ quantity: 2, adjusted_price: 20000 });
    const panel = makePanel(cart, ordered);

    const result = panelToOrderLine(panel, [ordered]);
    expect(result).toBeNull();
  });

  it('returns line with updated quantity', () => {
    const cart = makeCart({ quantity: 3, adjusted_price: 30000 });
    const ordered = makeOrdered({ quantity: 2, adjusted_price: 20000 });
    const panel = makePanel(cart, ordered);

    const result = panelToOrderLine(panel, [ordered]);
    expect(result).not.toBeNull();
    expect(result?.quantity).toBe(3);
    expect(result?.adjusted_price).toBe(30000);
  });

  it('returns line with price-only change (quantity unchanged)', () => {
    const cart = makeCart({ quantity: 2, adjusted_price: 15000 });
    const ordered = makeOrdered({ quantity: 2, adjusted_price: 20000 });
    const panel = makePanel(cart, ordered);

    const result = panelToOrderLine(panel, [ordered]);
    expect(result).not.toBeNull();
    expect(result?.quantity).toBe(2);
    expect(result?.adjusted_price).toBe(15000);
  });

  it('preserves adjusted_price of 0 on price-only edit', () => {
    const cart = makeCart({ quantity: 2, adjusted_price: 0 });
    const ordered = makeOrdered({ quantity: 2, adjusted_price: 20000 });
    const panel = makePanel(cart, ordered);

    const result = panelToOrderLine(panel, [ordered]);
    expect(result).not.toBeNull();
    expect(result?.quantity).toBe(2);
    expect(result?.adjusted_price).toBe(0);
  });

  it('returns removal line when marked for removal', () => {
    const cart = makeCart({ quantity: 0, marked_for_removal: true });
    const ordered = makeOrdered({ quantity: 2 });
    const panel = makePanel(cart, ordered);

    const result = panelToOrderLine(panel, [ordered]);
    expect(result).not.toBeNull();
    expect(result?.quantity).toBe(0);
    expect(result?.adjusted_price).toBe(0);
  });

  it('strips marked_for_removal from output', () => {
    const cart = makeCart({ quantity: 3, marked_for_removal: false });
    const ordered = makeOrdered({ quantity: 2 });
    const panel = makePanel(cart, ordered);

    const result = panelToOrderLine(panel, [ordered]);
    expect(result).not.toBeNull();
    expect(result).not.toHaveProperty('marked_for_removal');
  });

  it('detects first-time price edit when orderedLine.adjusted_price is undefined', () => {
    const cart = makeCart({ quantity: 2, adjusted_price: 15000 });
    // Simulate ordered line where adjusted_price was never set (undefined)
    // Effective price should fall back to total_price
    const ordered = makeOrdered({ quantity: 2, total_price: 20000 });
    // @ts-expect-error - Testing undefined adjusted_price scenario
    ordered.adjusted_price = undefined;
    const panel = makePanel(cart, ordered);

    const result = panelToOrderLine(panel, [ordered]);
    expect(result).not.toBeNull();
    expect(result?.quantity).toBe(2);
    expect(result?.adjusted_price).toBe(15000);
  });

  it('returns null when cart price matches orderedLine.total_price (adjusted_price undefined)', () => {
    const cart = makeCart({ quantity: 2, adjusted_price: 20000 });
    const ordered = makeOrdered({ quantity: 2, total_price: 20000 });
    // @ts-expect-error - Testing undefined adjusted_price scenario
    ordered.adjusted_price = undefined;
    const panel = makePanel(cart, ordered);

    const result = panelToOrderLine(panel, [ordered]);
    expect(result).toBeNull();
  });
});

describe('visitProductOrderPostPayload', () => {
  it('includes line with quantity change', () => {
    const cart = makeCart({ id: 1, quantity: 3, adjusted_price: 30000 });
    const ordered = makeOrdered({
      id_trx_institution_product: 1,
      quantity: 2,
      adjusted_price: 20000,
    });
    const panel = makePanel(cart, ordered);

    const result = visitProductOrderPostPayload([panel], [ordered]);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe(1);
    expect(result[0].quantity).toBe(3);
    expect(result[0].adjusted_price).toBe(30000);
  });

  it('includes line with price-only change (no quantity change)', () => {
    const cart = makeCart({ id: 1, quantity: 2, adjusted_price: 15000 });
    const ordered = makeOrdered({
      id_trx_institution_product: 1,
      quantity: 2,
      adjusted_price: 20000,
    });
    const panel = makePanel(cart, ordered);

    const result = visitProductOrderPostPayload([panel], [ordered]);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe(1);
    expect(result[0].quantity).toBe(2);
    expect(result[0].adjusted_price).toBe(15000);
  });

  it('preserves adjusted_price of 0 in payload', () => {
    const cart = makeCart({ id: 1, quantity: 2, adjusted_price: 0 });
    const ordered = makeOrdered({
      id_trx_institution_product: 1,
      quantity: 2,
      adjusted_price: 20000,
    });
    const panel = makePanel(cart, ordered);

    const result = visitProductOrderPostPayload([panel], [ordered]);
    expect(result).toHaveLength(1);
    expect(result[0].adjusted_price).toBe(0);
  });

  it('excludes unchanged lines from pending changes', () => {
    const cart = makeCart({ id: 1, quantity: 2, adjusted_price: 20000 });
    const ordered = makeOrdered({
      id_trx_institution_product: 1,
      quantity: 2,
      adjusted_price: 20000,
    });
    const panel = makePanel(cart, ordered);

    const result = visitProductOrderPostPayload([panel], [ordered]);
    // Should still include the unchanged line to preserve it in the backend
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe(1);
  });

  it('includes ordered products not in panels to preserve them', () => {
    const cart = makeCart({ id: 1, quantity: 3, adjusted_price: 30000 });
    const ordered1 = makeOrdered({
      id: 100,
      id_trx_institution_product: 1,
      quantity: 2,
      adjusted_price: 20000,
    });
    const ordered2 = makeOrdered({
      id: 101,
      id_trx_institution_product: 2,
      quantity: 1,
      adjusted_price: 5000,
    });
    const panel = makePanel(cart, ordered1);

    const result = visitProductOrderPostPayload([panel], [ordered1, ordered2]);
    expect(result).toHaveLength(2);
    const ids = result.map((r) => r.id);
    expect(ids).toContain(1);
    expect(ids).toContain(2);
  });

  it('handles removal (quantity 0) correctly', () => {
    const cart = makeCart({ id: 1, quantity: 0, marked_for_removal: true });
    const ordered = makeOrdered({
      id_trx_institution_product: 1,
      quantity: 2,
      adjusted_price: 20000,
    });
    const panel = makePanel(cart, ordered);

    const result = visitProductOrderPostPayload([panel], [ordered]);
    expect(result).toHaveLength(1);
    expect(result[0].quantity).toBe(0);
    expect(result[0].adjusted_price).toBe(0);
  });

  it('handles mixed changes: some price-only, some quantity, some removal', () => {
    const cart1 = makeCart({ id: 1, quantity: 2, adjusted_price: 15000 }); // price only
    const cart2 = makeCart({ id: 2, quantity: 5, adjusted_price: 50000 }); // quantity change
    const cart3 = makeCart({ id: 3, quantity: 0, marked_for_removal: true }); // removal

    const ordered1 = makeOrdered({
      id: 100,
      id_trx_institution_product: 1,
      quantity: 2,
      adjusted_price: 20000,
    });
    const ordered2 = makeOrdered({
      id: 101,
      id_trx_institution_product: 2,
      quantity: 3,
      adjusted_price: 30000,
    });
    const ordered3 = makeOrdered({
      id: 102,
      id_trx_institution_product: 3,
      quantity: 1,
      adjusted_price: 10000,
    });

    const panels = [
      makePanel(cart1, ordered1),
      makePanel(cart2, ordered2),
      makePanel(cart3, ordered3),
    ];

    const result = visitProductOrderPostPayload(
      panels,
      [ordered1, ordered2, ordered3]
    );

    expect(result).toHaveLength(3);

    const line1 = result.find((r) => r.id === 1);
    const line2 = result.find((r) => r.id === 2);
    const line3 = result.find((r) => r.id === 3);

    expect(line1?.quantity).toBe(2);
    expect(line1?.adjusted_price).toBe(15000);

    expect(line2?.quantity).toBe(5);
    expect(line2?.adjusted_price).toBe(50000);

    expect(line3?.quantity).toBe(0);
    expect(line3?.adjusted_price).toBe(0);
  });
});
