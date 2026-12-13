// Run: node --test test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from './lib.js';

test('calculator', () => {
  assert.equal(L.calc('25*4+10'), 110);
  assert.equal(L.calc('-(2+3)^2'), -25);
  assert.throws(() => L.calc('alert(1)'));
  assert.throws(() => L.calc('1/0'));
});
test('search finds the relevant note', () => {
  const docs = [{ text: 'mera naam Hassan hai' }, { text: 'shop Lahore mein hai' }];
  assert.equal(L.search('shop kahan', docs)[0].text, docs[1].text);
});
test('router', () => {
  assert.equal(L.route('python code debug karo'), 'coder');
  assert.equal(L.route('EUR USD forex'), 'market');
  assert.equal(L.route('salam'), 'chat');
});
test('csv and price order', () => {
  const rows = L.parseCSV('Date,Close\r\n2026-02-01,"1,200"\r\n2026-01-01,1000\r\n');
  assert.deepEqual(L.priceSeries(rows).map(x => x.close), [1000, 1200]);
});
test('indicators', () => {
  assert.deepEqual(L.sma([1, 2, 3, 4], 2), [null, 1.5, 2.5, 3.5]);
  assert.equal(L.rsi(Array.from({ length: 20 }, (_, i) => i + 1)).at(-1), 100);
  assert.equal(L.maxDrawdown([100, 120, 60, 90]), -.5);
});
test('backtest has no look-ahead: a one-day spike earns nothing', () => {
  const p = [...Array(10).fill(100), 200, 100, 100, 100];
  assert.ok(L.backtest(p, 2, 5, 0).strategy <= 0);
});
test('CPU prompt is trimmed but keeps the question', () => {
  const long = c => c.repeat(9000);
  const out = L.fitMessages([{ role: 'system', content: long('s') }, ...Array(6).fill({ role: 'user', content: long('h') }), { role: 'user', content: 'sawal' }]);
  assert.equal(out.length, 4);
  assert.equal(out.at(-1).content, 'sawal');
  assert.ok(out.reduce((a, m) => a + m.content.length, 0) < 3000);
});
test('business', () => {
  assert.equal(L.business.breakEven({ fixed: 1000, price: 50, variable: 30 })['Units bechne honge'], 50);
  assert.equal(L.business.loan({ amount: 1200, rate: 0, months: 12 })['Monthly qist'], 100);
  assert.equal(L.invoiceTotal(L.parseItems('Shirt, 2, 500'), 10).total, 1100);
  assert.throws(() => L.parseItems('bad line'));
});
