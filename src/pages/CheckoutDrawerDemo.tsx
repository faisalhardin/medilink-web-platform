/**
 * Standalone demo page for checkout drawer price editing fix.
 * Uses mock data - no backend required.
 * Route: /demo/checkout-drawer (dev only)
 */
import { useState, useEffect } from 'react';
import { formatPrice } from '@utils/common';
import { CheckoutProduct, TrxVisitProduct, trxVisitProductToCheckoutLine } from '@models/product';

const MOCK_ORDERED_PRODUCTS: TrxVisitProduct[] = [
  {
    id: 1,
    id_trx_institution_product: 101,
    id_trx_patient_visit: 1000,
    id_dtl_patient_visit: 2000,
    name: 'Scaling & Polishing',
    quantity: 1,
    unit_type: 'treatment',
    price: 150000,
    discount_rate: 0,
    discount_price: 0,
    total_price: 150000,
    adjusted_price: 150000,
    is_item: false,
    is_treatment: true,
  },
  {
    id: 2,
    id_trx_institution_product: 102,
    id_trx_patient_visit: 1000,
    id_dtl_patient_visit: 2001,
    name: 'Tooth Extraction',
    quantity: 2,
    unit_type: 'treatment',
    price: 200000,
    discount_rate: 0,
    discount_price: 0,
    total_price: 400000,
    adjusted_price: 400000,
    is_item: false,
    is_treatment: true,
  },
];

interface DemoPriceInputProps {
  product: CheckoutProduct;
  onPriceChange: (id: number, price: number) => void;
}

function DemoPriceInput({ product, onPriceChange }: DemoPriceInputProps) {
  const [displayValue, setDisplayValue] = useState('');
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    if (!isEditing) {
      setDisplayValue(formatPrice(product.adjusted_price ?? product.total_price));
    }
  }, [product.adjusted_price, product.total_price, isEditing]);

  const parsePrice = (str: string): number => {
    return parseFloat(str.replace(/[^\d.-]/g, '')) || 0;
  };

  const handleChange = (value: string) => {
    if (/^[\d,]*\.?\d*$/.test(value)) {
      setDisplayValue(value);
      onPriceChange(product.id, parsePrice(value));
    }
  };

  return (
    <div className="flex items-center gap-2">
      <span className="min-w-[120px] text-sm font-medium">{product.name}</span>
      <span className="text-xs text-gray-500">qty: {product.quantity}</span>
      <input
        type="text"
        value={displayValue}
        onFocus={() => {
          setIsEditing(true);
          setDisplayValue((product.adjusted_price ?? product.total_price).toString());
        }}
        onBlur={() => setIsEditing(false)}
        onChange={(e) => handleChange(e.target.value)}
        className="h-8 w-24 rounded border border-gray-300 px-2 text-center text-sm"
      />
    </div>
  );
}

export default function CheckoutDrawerDemo() {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [cartProducts, setCartProducts] = useState<CheckoutProduct[]>([]);
  const [log, setLog] = useState<string[]>([]);

  const addLog = (msg: string) => {
    setLog((prev) => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
  };

  useEffect(() => {
    // Hydrate cart from ordered products (simulating empty/stale cart scenario)
    const hydrated = MOCK_ORDERED_PRODUCTS.map((o) => trxVisitProductToCheckoutLine(o));
    setCartProducts(hydrated);
    addLog('Hydrated cart from ordered products (simulating empty cart scenario)');
  }, []);

  const handlePriceChange = (id: number, newPrice: number) => {
    setCartProducts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, adjusted_price: newPrice } : p))
    );
    addLog(`Price changed for product ${id}: ${formatPrice(newPrice)}`);
  };

  const handleSubmit = () => {
    const payload = cartProducts.map((p) => ({
      id: p.id,
      name: p.name,
      quantity: p.quantity,
      adjusted_price: p.adjusted_price,
    }));
    addLog(`Order submitted: ${JSON.stringify(payload, null, 2)}`);
    setIsDrawerOpen(false);
  };

  const subtotal = cartProducts.reduce(
    (acc, p) => acc + (p.quantity > 0 ? (p.adjusted_price ?? p.total_price) : 0),
    0
  );

  const hasOrderedProducts = MOCK_ORDERED_PRODUCTS.some((o) => o.quantity > 0);

  return (
    <div className="min-h-screen bg-gray-100 p-8">
      <div className="mx-auto max-w-2xl">
        <h1 className="mb-4 text-2xl font-bold">Checkout Drawer Price Editing Demo</h1>
        <p className="mb-4 text-sm text-gray-600">
          This demo shows the fixed price editing behavior in the checkout drawer.
          <br />
          <strong>Scenario:</strong> Visit with 2 ordered products, cart initially empty/stale.
        </p>

        <div className="mb-4 rounded bg-white p-4 shadow">
          <h2 className="mb-2 font-semibold">Ordered Products (from backend)</h2>
          <ul className="text-sm">
            {MOCK_ORDERED_PRODUCTS.map((p) => (
              <li key={p.id} className="py-1">
                {p.name} - Qty: {p.quantity} - Price: {formatPrice(p.adjusted_price)}
              </li>
            ))}
          </ul>
        </div>

        {/* Drawer trigger - shows when ordered products exist with qty > 0 */}
        {hasOrderedProducts && (
          <button
            onClick={() => {
              setIsDrawerOpen(true);
              addLog('Opened checkout drawer (without changing quantities)');
            }}
            className="mb-4 rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
          >
            Proceed to Order (Edit Prices)
          </button>
        )}

        {/* Checkout Drawer */}
        {isDrawerOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
              <h2 className="mb-4 text-lg font-semibold">Checkout - Edit Prices</h2>
              <div className="space-y-3">
                {cartProducts.map((product) => (
                  <DemoPriceInput
                    key={product.id}
                    product={product}
                    onPriceChange={handlePriceChange}
                  />
                ))}
              </div>
              <div className="mt-4 border-t pt-4">
                <div className="flex justify-between text-sm font-medium">
                  <span>Subtotal:</span>
                  <span>{formatPrice(subtotal)}</span>
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => setIsDrawerOpen(false)}
                  className="flex-1 rounded border px-4 py-2 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSubmit}
                  className="flex-1 rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
                >
                  Submit Order
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Activity Log */}
        <div className="mt-4 rounded bg-gray-800 p-4 text-xs text-green-400">
          <h3 className="mb-2 font-semibold text-white">Activity Log</h3>
          <div className="max-h-48 overflow-y-auto font-mono">
            {log.map((entry, i) => (
              <div key={i}>{entry}</div>
            ))}
            {log.length === 0 && <span className="text-gray-500">No activity yet...</span>}
          </div>
        </div>

        <div className="mt-4 text-xs text-gray-500">
          <strong>Test Cases:</strong>
          <ol className="ml-4 mt-1 list-decimal">
            <li>Click "Proceed to Order" - drawer opens showing ordered products</li>
            <li>Click on a price input - shows raw numeric value (e.g., "150000")</li>
            <li>Type a new price (e.g., "120000") - value updates smoothly</li>
            <li>Type "0" for Rp 0 price - should work</li>
            <li>Backspace to clear - should work</li>
            <li>Click outside input - formats back to currency (e.g., "Rp 120.000")</li>
            <li>Click Submit - shows payload with edited prices in log</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
