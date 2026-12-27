/**
 * DEV-ONLY: Real component proof for checkout drawer price editing fix.
 * This page renders the actual ProductAssignmentPanel with seeded mock data.
 * Unlike the rejected demo page, this uses the real production components.
 */

import { useState, useCallback } from 'react';
import { ProductAssignmentPanel } from '@components/ProductAssignmentPanel';
import type { PatientVisit } from '@models/patient';
import type { CheckoutProduct } from '@models/product';
import type { TrxVisitProduct } from '@models/product';

const mockPatientVisit: PatientVisit = {
  id: 999999,
  visit_serial_number: 42,
  action: 'consultation',
  status: 'in_progress',
  notes: 'Demo visit for checkout drawer proof',
  name: 'Demo Patient',
  sex: 'male',
  board_id: 1,
  id_mst_institution: 1,
  journey_point_id: 'jp-1',
  create_time: '2026-12-27T10:00:00Z',
  update_time: '2026-12-27T10:00:00Z',
  service_point_name: 'Room A',
  service_point_id: 1,
  column_update_time: Date.now(),
  patient: {
    uuid: 'demo-patient-uuid',
    nik: '1234567890123456',
    name: 'Demo Patient',
    place_of_birth: 'Jakarta',
    date_of_birth: '1990-01-01',
    address: '123 Demo Street',
    sex: 'male',
    religion: 'Islam',
    phone_number: '081234567890',
    email: 'demo@example.com',
    emergency_contact_name: 'Emergency Contact',
    emergency_contact_phone: '081234567891',
    emergency_contact_relationship: 'Spouse',
    blood_type: 'O',
    occupation: 'Software Engineer',
  },
  product_cart: [],
};

const mockOrderedProducts: TrxVisitProduct[] = [
  {
    id: 1,
    id_trx_institution_product: 1001,
    id_trx_patient_visit: 999999,
    id_dtl_patient_visit: 1,
    name: 'Dental Checkup',
    unit_type: 'service',
    quantity: 1,
    price: 150000,
    discount_rate: 0,
    discount_price: 0,
    total_price: 150000,
    adjusted_price: undefined,
    is_item: false,
    is_treatment: true,
  },
  {
    id: 2,
    id_trx_institution_product: 1002,
    id_trx_patient_visit: 999999,
    id_dtl_patient_visit: 1,
    name: 'Tooth Extraction',
    unit_type: 'service',
    quantity: 2,
    price: 100000,
    discount_rate: 0,
    discount_price: 0,
    total_price: 200000,
    adjusted_price: 180000,
    is_item: false,
    is_treatment: true,
  },
];

export default function CheckoutDrawerProof() {
  const [cartProducts, setCartProducts] = useState<CheckoutProduct[]>([]);
  const [orderedProducts, setOrderedProducts] = useState<TrxVisitProduct[]>(mockOrderedProducts);
  const [log, setLog] = useState<string[]>([]);

  const addLog = useCallback((msg: string) => {
    setLog(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
  }, []);

  const handleUpdateSelectedProducts = useCallback((products: CheckoutProduct[]) => {
    setCartProducts(products);
    addLog(`Cart updated: ${products.length} items`);
    products.forEach(p => {
      addLog(`  - ${p.name}: qty=${p.quantity}, adjusted_price=${p.adjusted_price}`);
    });
  }, [addLog]);

  const handleAssignProduct = useCallback((products: CheckoutProduct[]) => {
    addLog('Order submitted with products:');
    products.forEach(p => {
      addLog(`  - ${p.name}: qty=${p.quantity}, adjusted_price=${p.adjusted_price}`);
    });
  }, [addLog]);

  const handleUpdatedOrderedProduct = useCallback((products: TrxVisitProduct[]) => {
    setOrderedProducts(products);
    addLog('Ordered products updated');
  }, [addLog]);

  if (import.meta.env.PROD) {
    return <div className="p-8 text-red-600">This page is only available in DEV mode.</div>;
  }

  return (
    <div className="min-h-screen bg-gray-100 p-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 rounded-lg bg-yellow-50 border border-yellow-200 p-4">
          <h1 className="text-lg font-bold text-yellow-800">
            UI Proof: Real ProductAssignmentPanel Component
          </h1>
          <p className="mt-1 text-sm text-yellow-700">
            This page renders the actual production <code>ProductAssignmentPanel</code> component
            with seeded mock data. API calls will fail silently (expected in this demo).
          </p>
        </div>

        <div className="mb-6 rounded-lg bg-white p-4 shadow">
          <h2 className="mb-3 font-semibold text-gray-800">Test Instructions:</h2>
          <ol className="list-decimal list-inside space-y-1 text-sm text-gray-600">
            <li>Click the cart button (shows "{orderedProducts.length} ordered") to open checkout drawer</li>
            <li>Click on a price field - should show raw number (not "Rp X")</li>
            <li>Type a new value (e.g., "120000") - keystrokes should work</li>
            <li>Backspace should work normally</li>
            <li>Type "0" - should allow Rp 0 as valid price</li>
            <li>Click away - price should format back to "Rp X"</li>
            <li>Subtotal should update correctly, including when price is 0</li>
          </ol>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-lg bg-white p-4 shadow">
            <h2 className="mb-3 font-semibold text-gray-800">ProductAssignmentPanel</h2>
            <div className="border rounded-lg p-2">
              <ProductAssignmentPanel
                patientVisit={mockPatientVisit}
                journeyPointId="jp-1"
                cartProducts={cartProducts}
                orderedProducts={orderedProducts}
                updateSelectedProducts={handleUpdateSelectedProducts}
                onAssignProduct={handleAssignProduct}
                updatedOrderedProduct={handleUpdatedOrderedProduct}
              />
            </div>
          </div>

          <div className="rounded-lg bg-white p-4 shadow">
            <h2 className="mb-3 font-semibold text-gray-800">Activity Log</h2>
            <div className="h-64 overflow-auto rounded border bg-gray-50 p-2 font-mono text-xs">
              {log.length === 0 ? (
                <p className="text-gray-400">Interact with the panel to see logs...</p>
              ) : (
                log.map((entry, i) => (
                  <div key={i} className="border-b border-gray-200 py-1 last:border-0">
                    {entry}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="mt-6 rounded-lg bg-blue-50 border border-blue-200 p-4">
          <h2 className="font-semibold text-blue-800">Mock Data:</h2>
          <pre className="mt-2 text-xs text-blue-700 overflow-auto">
{JSON.stringify({ orderedProducts, cartProducts }, null, 2)}
          </pre>
        </div>
      </div>
    </div>
  );
}
