
export interface Product {
  id: number;
  name: string;
  price: number;
  is_item: boolean;
  is_treatment: boolean;
  quantity: number;
  unit_type: string;
}

export interface InsertProductRequest {
  name: string;
  price: number;
  is_item: boolean;
  is_treatment: boolean;
  quantity: number;
  unit_type: string;
}

export interface ListProductParams {
  ids?: number[];
  name?: string;
  idMstProduct?: number[];
  idMstProducts?: number[];
  idMstInstitution?: number;
  isItem?: boolean;
  isTreatment?: boolean;
  limit?: number;
  offset?: number;
  page?: number;
  fromTime?: string; // ISO date string format
  toTime?: string; // ISO date string format
}

// Add this new interface
export interface AssignedProductRequest {
  products: CheckoutProduct[];
}

// for snapshot product purchased
export interface CheckoutProduct {
  id: number;
  quantity: number;
  name: string
  unit_type: string;
  price: number;
  total_price: number;
  discount_rate?: number;
  discount_price?: number;
  adjusted_price?: number;
  is_item?: boolean;
  is_treatment?: boolean;
  marked_for_removal?: boolean;
  /** Client-only: the user changed this line's price or quantity since the visit loaded. */
  edited?: boolean;
}

export interface TrxVisitProduct {
  id: number;
  id_trx_institution_product: number;
  id_trx_patient_visit: number;
  id_dtl_patient_visit: number;
  name: string;
  quantity: number;
  unit_type: string;
  price: number;
  discount_rate: number;
  discount_price: number;
  total_price: number;
  /** null = unadjusted (use total_price), 0 = explicit Rp 0 override */
  adjusted_price?: number | null;
  is_item: boolean;
  is_treatment: boolean;
}

export interface ProductPanelProps {
  product_id: number;
  name: string;
  orderedProduct?: TrxVisitProduct;
  cartProduct?: CheckoutProduct;
}

/** Panel row may omit `orderedProduct` (cart-only build); still match visit ordered lines by institution product id. */
export function resolveOrderedLine(
  product: ProductPanelProps,
  orderedProducts: TrxVisitProduct[]
): TrxVisitProduct | undefined {
  if (product.orderedProduct) {
    return product.orderedProduct;
  }
  const pid = Number(product.product_id);
  return orderedProducts.find((o) => Number(o.id_trx_institution_product) === pid);
}

/** Ordered line explicitly marked for removal in the cart UI. */
export function isMarkedForRemoval(
  cart: CheckoutProduct | undefined,
  orderedQty: number
): boolean {
  return orderedQty > 0 && Boolean(cart?.marked_for_removal);
}

/** Whether the cart differs from purchased qty or price (excludes sync-only qty-0 placeholders). */
export function hasCartPendingChange(
  cart: CheckoutProduct | undefined,
  orderedQty: number,
  orderedEffectivePrice?: number
): boolean {
  const cartQty = cart?.quantity ?? 0;
  if (orderedQty === 0) {
    return cartQty > 0;
  }
  if (isMarkedForRemoval(cart, orderedQty)) {
    return true;
  }
  // Merge adds ordered lines at qty 0 — not a user change until qty is edited above 0.
  if (cartQty === 0) {
    return false;
  }
  // Quantity changed
  if (cartQty !== orderedQty) {
    return true;
  }
  // Price-only change: compare effective prices when quantity is unchanged.
  // orderedEffectivePrice should be (orderedLine.adjusted_price ?? orderedLine.total_price).
  // cart.adjusted_price may be undefined/null on first edit, so normalize to effective cart price.
  const cartEffectivePrice = cart?.adjusted_price ?? cart?.total_price ?? (cartQty * (cart?.price ?? 0));
  if (orderedEffectivePrice != null && cartEffectivePrice != null) {
    return cartEffectivePrice !== orderedEffectivePrice;
  }
  return false;
}

/** Strip client-only cart fields before API payloads. */
export function stripClientCartFields(product: CheckoutProduct): CheckoutProduct {
  const rest = { ...product };
  delete rest.marked_for_removal;
  delete rest.edited;
  return rest;
}

/** Line total before any custom price; mirrors the backend's discount rule. */
export function lineTotal(
  line: Pick<CheckoutProduct, 'price' | 'discount_rate' | 'discount_price'>,
  quantity: number
): number {
  const gross = quantity * line.price;
  if (quantity <= 0) return 0;
  if (line.discount_price) return gross - line.discount_price;
  if (line.discount_rate) return gross * (1 - line.discount_rate);
  return gross;
}

/** Snapshot ordered line as checkout shape (for PATCH carry-over). */
export function trxVisitProductToCheckoutLine(o: TrxVisitProduct): CheckoutProduct {
  return {
    id: Number(o.id_trx_institution_product),
    name: o.name,
    unit_type: o.unit_type,
    price: o.price,
    quantity: o.quantity,
    total_price: o.total_price,
    // Convert null to undefined since CheckoutProduct.adjusted_price is number | undefined
    adjusted_price: o.adjusted_price ?? undefined,
    discount_rate: o.discount_rate,
    discount_price: o.discount_price,
    is_item: o.is_item,
    is_treatment: o.is_treatment,
  };
}

/**
 * An ordered line the user has not touched sits in the cart as a qty-0 placeholder (or not at all).
 * Swap in the purchased snapshot so edits start from the ordered quantity and price.
 */
export function withOrderedLine(
  cartProducts: CheckoutProduct[],
  orderedProducts: TrxVisitProduct[],
  id: number
): CheckoutProduct[] {
  const ordered = orderedProducts.find((o) => Number(o.id_trx_institution_product) === Number(id));
  if (!ordered || ordered.quantity <= 0) return cartProducts;

  const existing = cartProducts.find((p) => Number(p.id) === Number(id));
  if (existing && (existing.quantity > 0 || existing.marked_for_removal)) return cartProducts;

  const line = trxVisitProductToCheckoutLine(ordered);
  return existing
    ? cartProducts.map((p) => (p === existing ? line : p))
    : [...cartProducts, line];
}

/**
 * Any quantity change reprices the line at list price, dropping a custom price.
 * `adjusted_price` stays unset so the backend computes the total, discounts included.
 */
export function withQuantity(
  line: CheckoutProduct,
  quantity: number,
  ordered?: TrxVisitProduct
): CheckoutProduct {
  return {
    ...line,
    quantity,
    total_price: lineTotal(line, quantity),
    adjusted_price: undefined,
    marked_for_removal: Boolean(ordered && ordered.quantity > 0 && quantity === 0),
    edited: true,
  };
}

/**
 * Older carts stored price * quantity as `adjusted_price` even when the order had a custom price.
 * At the ordered quantity, such a price is a stale default unless the user edited the line, so the
 * ordered price wins. Lines with no `adjusted_price` carry no custom price and are left alone.
 */
export function restoreOrderedPrices(
  cartProducts: CheckoutProduct[],
  orderedProducts: TrxVisitProduct[]
): CheckoutProduct[] {
  return cartProducts.map((line) => {
    if (line.edited || line.marked_for_removal || line.quantity <= 0) return line;
    if (line.adjusted_price == null) return line;
    const ordered = orderedProducts.find(
      (o) => Number(o.id_trx_institution_product) === Number(line.id)
    );
    if (!ordered || ordered.quantity !== line.quantity) return line;

    const cartPrice = line.adjusted_price;
    const orderedPrice = ordered.adjusted_price ?? ordered.total_price;
    return cartPrice !== orderedPrice && cartPrice === line.price * line.quantity
      ? trxVisitProductToCheckoutLine(ordered)
      : line;
  });
}

/** Checkout drawer rows, in cart order so a row does not move when it is first edited. */
export function checkoutDrawerLines(
  cartProducts: CheckoutProduct[],
  orderedProducts: TrxVisitProduct[]
): CheckoutProduct[] {
  return orderedProducts
    .reduce(
      (lines, o) => withOrderedLine(lines, orderedProducts, o.id_trx_institution_product),
      cartProducts
    )
    .filter((p) => p.quantity > 0 || Boolean(p.marked_for_removal));
}

/**
 * PATCH /v1/visit/:id — `product_cart` must retain existing purchased lines.
 * Positive, non-removal cart lines win; any ordered line with qty > 0 not covered
 * (e.g. merge placeholder qty 0) is re-included from the visit snapshot so the backend does not drop it.
 */
export function cartProductsForVisitUpdate(
  cartProducts: CheckoutProduct[],
  orderedProducts: TrxVisitProduct[] = []
): CheckoutProduct[] {
  const byId = new Map<number, CheckoutProduct>();

  for (const p of cartProducts) {
    if (p.quantity > 0 && !p.marked_for_removal) {
      byId.set(Number(p.id), stripClientCartFields(p));
    }
  }

  for (const o of orderedProducts) {
    if (o.quantity <= 0) continue;
    const id = Number(o.id_trx_institution_product);
    if (byId.has(id)) continue;

    const cart = cartProducts.find((c) => Number(c.id) === id);
    if (cart?.marked_for_removal) continue;

    byId.set(id, stripClientCartFields(trxVisitProductToCheckoutLine(o)));
  }

  return Array.from(byId.values());
}

/** Build one order line from a panel row, or null if there is no pending change. */
export function panelToOrderLine(
  panel: ProductPanelProps,
  orderedProducts: TrxVisitProduct[] = []
): CheckoutProduct | null {
  const orderedLine = resolveOrderedLine(panel, orderedProducts);
  const orderedQty = orderedLine?.quantity ?? 0;
  const orderedEffectivePrice = orderedLine?.adjusted_price ?? orderedLine?.total_price;
  const cart = panel.cartProduct;

  if (!hasCartPendingChange(cart, orderedQty, orderedEffectivePrice)) {
    return null;
  }

  const price = cart?.price ?? orderedLine?.price ?? 0;
  const name = cart?.name ?? orderedLine?.name ?? panel.name ?? '';
  const unitType = cart?.unit_type ?? orderedLine?.unit_type ?? '';

  if (isMarkedForRemoval(cart, orderedQty)) {
    return stripClientCartFields({
      id: panel.product_id,
      name,
      unit_type: unitType,
      price,
      quantity: 0,
      total_price: 0,
      adjusted_price: 0,
      is_item: cart?.is_item ?? orderedLine?.is_item,
      is_treatment: cart?.is_treatment ?? orderedLine?.is_treatment,
      discount_rate: cart?.discount_rate ?? orderedLine?.discount_rate,
      discount_price: cart?.discount_price ?? orderedLine?.discount_price,
    });
  }

  if (!cart || cart.quantity <= 0) {
    return null;
  }

  return stripClientCartFields({
    ...cart,
    id: panel.product_id,
    name,
    unit_type: unitType,
    price,
    quantity: cart.quantity,
    adjusted_price: cart.adjusted_price ?? undefined,
    total_price: cart.total_price ?? lineTotal({ ...cart, price }, cart.quantity),
  });
}

/** POST /v1/visit/product — lines with real pending changes (not sync-only qty-0 placeholders). */
export function pendingProductsForOrder(
  panels: ProductPanelProps[],
  orderedProducts: TrxVisitProduct[] = []
): CheckoutProduct[] {
  return panels
    .map((p) => panelToOrderLine(p, orderedProducts))
    .filter((line): line is CheckoutProduct => line !== null);
}

/**
 * POST /v1/visit/product — same pending lines as {@link pendingProductsForOrder}, plus any
 * purchased line (`orderedProducts` qty > 0) not already present so the backend keeps
 * existing items when applying the order (mirrors {@link cartProductsForVisitUpdate}).
 * A pending line with `quantity === 0` for an existing purchase is treated as removal and is not overwritten.
 */
export function visitProductOrderPostPayload(
  panels: ProductPanelProps[],
  orderedProducts: TrxVisitProduct[] = []
): CheckoutProduct[] {
  const pending = pendingProductsForOrder(panels, orderedProducts);
  const byId = new Map<number, CheckoutProduct>();

  for (const line of pending) {
    byId.set(Number(line.id), line);
  }

  for (const o of orderedProducts) {
    if (o.quantity <= 0) continue;
    const id = Number(o.id_trx_institution_product);
    if (byId.has(id)) {
      const existing = byId.get(id)!;
      if (existing.quantity === 0) {
        // Pending removal for this purchased line — keep zero line.
        continue;
      }
      continue;
    }
    byId.set(id, stripClientCartFields(trxVisitProductToCheckoutLine(o)));
  }

  return Array.from(byId.values());
}

/** POST /v1/visit/product from a raw cart array (fallback when panel list is unavailable). */
export function cartProductsForOrder(products: CheckoutProduct[]): CheckoutProduct[] {
  return products
    .filter(
      (p) => p.quantity > 0 || (Boolean(p.marked_for_removal) && p.quantity === 0)
    )
    .map((p) => {
      const line = stripClientCartFields(p);
      if (p.quantity !== 0) {
        return line;
      }
      return {
        ...line,
        quantity: 0,
        adjusted_price: 0,
        total_price: 0,
      };
    });
}

export interface ProductOrderConfirmationProps {
  products: CheckoutProduct[];
  /** Used in checkout rows to show diffs vs purchased qty (e.g. removals). */
  orderedProducts?: TrxVisitProduct[];
  visitID: number;
  onClose: () => void;
  updateSelectedProducts: (products: CheckoutProduct[]) => void;
  onMakeOrder: () => void;
  incrementQuantity: (id: number) => void;
  decrementQuantity: (id: number) => void;
  setQuantity: (id: number, quantity: number) => void;
  setAdjustedPrice: (id: number, price: number) => void;
  deleteProduct: (id: number) => void;
}

// src/components/Checkout/types.ts
export interface CheckoutProductX {
  id: number;
  name: string;
  price: number;
  image?: string;
}

export interface CartItem extends CheckoutProductX {
  quantity: number;
}

export interface ResupplyProductItem {
  product_id: number;
  quantity: number;
}

export interface ResupplyProductRequest {
  products: ResupplyProductItem[];
}