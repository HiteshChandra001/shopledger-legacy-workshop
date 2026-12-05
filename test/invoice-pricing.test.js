const test = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');
const reports = require('../lib/reports');

test('order pricing applies HSN slabs to post-discount line values and splits GST', function () {
  const items = [
    { id: 1, name: 'Rice', hsn: '1006', price: 500, qty: 1 },
    { id: 2, name: 'Ghee', hsn: '0405', price: 500, qty: 1 }
  ];

  assert.deepEqual(pricing.computeTotals(items, 'SAVE10'), {
    subtotal: 1000,
    discount: 100,
    taxable: 900,
    tax: 76.5,
    cgst: 38.25,
    sgst: 38.25,
    total: 976.5,
    lines: [
      { id: 1, name: 'Rice', hsn: '1006', gstPercent: 5, gross: 500, discount: 50, taxable: 450, tax: 22.5, net: 472.5 },
      { id: 2, name: 'Ghee', hsn: '0405', gstPercent: 12, gross: 500, discount: 50, taxable: 450, tax: 54, net: 504 }
    ]
  });
});

test('invoice uses the same HSN tax slab as order pricing', function () {
  const order = {
    items: [{ name: 'Rice', hsn: '1006', price: 600, qty: 1 }],
    coupon: ''
  };

  assert.equal(pricing.computeTotals(order.items, '').tax, 30);
  assert.equal(invoice.computeInvoiceFigures(order).tax, 30);
  assert.equal(invoice.computeInvoiceFigures(order).total, 630);
});

test('invoice matches order discount, GST and total for percent coupons', function () {
  const order = {
    items: [{ name: 'Rice', hsn: '1006', price: 600, qty: 1 }],
    coupon: 'SAVE10'
  };

  const billed = pricing.computeTotals(order.items, order.coupon);
  const printed = invoice.computeInvoiceFigures(order);

  assert.deepEqual(
    { discount: billed.discount, tax: billed.tax, total: billed.total },
    { discount: 60, tax: 27, total: 567 }
  );
  assert.deepEqual(
    { discount: printed.discount, tax: printed.tax, total: printed.total },
    { discount: 60, tax: 27, total: 567 }
  );
});

test('invoice honors FLAT50 minimum order', function () {
  const order = {
    items: [{ name: 'Rice', hsn: '1006', price: 100, qty: 1 }],
    coupon: 'FLAT50'
  };

  assert.equal(pricing.computeTotals(order.items, order.coupon).discount, 0);
  assert.equal(invoice.computeInvoiceFigures(order).discount, 0);
  assert.equal(invoice.computeInvoiceFigures(order).total, 105);
});

test('GST reconciliation matches invoice figures to billed figures', function () {
  const db = {
    products: [],
    customers: [],
    orders: [{
      id: 42,
      date: '05/12/2026',
      customer: 'In-memory customer',
      status: 'completed',
      coupon: 'SAVE10',
      items: [{ name: 'Rice', hsn: '1006', price: 600, qty: 1 }],
      subtotal: 600,
      discount: 60,
      tax: 27,
      total: 567
    }]
  };

  const result = reports.getGstReconciliation(db);
  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 0);
  assert.deepEqual(
    {
      ledgerDiscount: result.rows[0].ledgerDiscount,
      ledgerTax: result.rows[0].ledgerTax,
      ledgerTotal: result.rows[0].ledgerTotal,
      invoiceDiscount: result.rows[0].invoiceDiscount,
      invoiceTax: result.rows[0].invoiceTax,
      invoiceTotal: result.rows[0].invoiceTotal,
      delta: result.rows[0].delta,
      matched: result.rows[0].matched
    },
    {
      ledgerDiscount: 60,
      ledgerTax: 27,
      ledgerTotal: 567,
      invoiceDiscount: 60,
      invoiceTax: 27,
      invoiceTotal: 567,
      delta: 0,
      matched: true
    }
  );
});
