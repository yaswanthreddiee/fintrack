import test from 'node:test';
import assert from 'node:assert/strict';

// Provide minimal browser storage + import.meta.env polyfills for Node test execution
const memStore = new Map<string, string>();
const storagePolyfill = {
  getItem: (k: string) => memStore.get(k) ?? null,
  setItem: (k: string, v: string) => void memStore.set(k, String(v)),
  removeItem: (k: string) => void memStore.delete(k),
  clear: () => memStore.clear(),
};
(globalThis as Record<string, unknown>).sessionStorage = storagePolyfill;
(globalThis as Record<string, unknown>).localStorage = storagePolyfill;

import {
  calculateCharge,
  maskCardLastFour,
  maskAccountLastFour,
  formatPercentClean,
} from '../src/utils/formatters';
import { fintrackService } from '../src/services/fintrackService';
import { authService } from '../src/services/authService';

test('calculateCharge computes exact 2-decimal charges', () => {
  assert.equal(calculateCharge(10000, 1.5), 150);
  assert.equal(calculateCharge(50000, 1.5), 750);
  assert.equal(calculateCharge(75000, 2.1), 1575);
  assert.equal(calculateCharge(95000, 1.95), 1852.5);
});

test('masking helpers expose only last 4 digits', () => {
  assert.equal(maskCardLastFour('4111222233334582'), '•••• •••• •••• 4582');
  assert.equal(maskAccountLastFour('998877664821'), 'XXXXXXXX4821');
  assert.equal(formatPercentClean(2.0), '2%');
  assert.equal(formatPercentClean(1.5), '1.5%');
});

test('authService authenticates active staff and rejects unknown or inactive staff', async () => {
  const session = await authService.login({ identifier: 'arvind.admin', password: 'any' });
  assert.equal(session.staff.username, 'arvind.admin');
  assert.equal(session.staff.role, 'Super Admin');

  await assert.rejects(
    () => authService.login({ identifier: 'unknown.user', password: 'any' }),
    /Staff account not found/
  );

  await assert.rejects(
    () => authService.login({ identifier: 'meera.i', password: 'any' }),
    /deactivated/
  );

  await authService.logout();
  assert.equal(authService.getCurrentSession(), null);
});

test('customer creation generates FT-XXXX ID and prevents duplicate mobile numbers', async () => {
  const created = await fintrackService.createCustomer({
    fullName: 'Test Customer QA',
    mobileNumber: '9999888877',
    address: '10 Test Street',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560001',
    aadhaarRef: 'XXXX-XXXX-9999',
    panRef: 'DEMO-T****99Q',
    aadhaarStatus: 'Pending',
    panStatus: 'Pending',
  });
  assert.match(created.customerId, /^FT-\d+$/);

  await assert.rejects(
    () =>
      fintrackService.createCustomer({
        fullName: 'Duplicate Mobile',
        mobileNumber: '9999888877',
        address: '11 Test Street',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560001',
        aadhaarRef: 'XXXX-XXXX-8888',
        panRef: 'DEMO-T****88Q',
        aadhaarStatus: 'Pending',
        panStatus: 'Pending',
      }),
    /Duplicate mobile number/
  );
});

test('card rate update preserves history and does not alter historical transaction snapshot', async () => {
  const cards = await fintrackService.getCards({ customerId: 'cus-1' });
  const card = cards[0];
  const initialRate = card.chargePercentage;
  const initialHistoryLen = card.chargeHistory.length;

  const txn = await fintrackService.createTransaction({
    customerId: 'cus-1',
    cardId: card.id,
    originalAmount: 10000,
    appliedPercentage: initialRate,
    actualTransferredAmount: 9800,
    transactionDate: '2026-12-30',
    transactionTime: '12:00',
    externalReference: `EXT-QA-${Date.now()}`,
    status: 'Recorded',
  });

  const updatedCard = await fintrackService.updateCardCharge({
    cardId: card.id,
    newPercentage: 2.25,
    effectiveDate: '2026-12-31',
    reason: 'QA rate revision test',
  });

  assert.equal(updatedCard.chargePercentage, 2.25);
  assert.equal(updatedCard.chargeHistory.length, initialHistoryLen + 1);
  assert.equal(updatedCard.chargeHistory.at(-1)?.previousPercentage, initialRate);

  const txns = await fintrackService.getTransactions({ customerId: 'cus-1' });
  const reloadedTxn = txns.find((t) => t.id === txn.id);
  assert.equal(reloadedTxn?.appliedPercentage, initialRate);
});

test('dues partial and full payments compute exact outstanding balance', async () => {
  const due = await fintrackService.createDue({
    customerId: 'cus-1',
    chargeDescription: 'QA test due',
    totalPayable: 1500,
    dueDate: '2027-01-15',
  });
  assert.equal(due.outstandingBalance, 1500);

  const afterPartial = await fintrackService.recordDuePayment({
    dueId: due.id,
    amount: 600,
    paymentDate: '2026-12-30',
    method: 'Cash',
    reference: 'RCPT-QA-1',
  });
  assert.equal(afterPartial.outstandingBalance, 900);
  assert.equal(afterPartial.status, 'Partially Paid');

  const afterFull = await fintrackService.recordDuePayment({
    dueId: due.id,
    amount: 900,
    paymentDate: '2026-12-30',
    method: 'Cash',
    reference: 'RCPT-QA-2',
  });
  assert.equal(afterFull.outstandingBalance, 0);
  assert.equal(afterFull.status, 'Paid');
});
