import assert from 'node:assert/strict';
import test from 'node:test';
import { applyDiscount } from '../src/pricing.js';

test('10 means ten percent', () => assert.equal(applyDiscount(100, 10), 90));
test('zero discount keeps the price', () => assert.equal(applyDiscount(100, 0), 100));
test('full discount is free', () => assert.equal(applyDiscount(100, 100), 0));
test('invalid input is rejected', () => {
  for (const [price, percentage] of [[-1, 10], [100, -1], [100, 101], [NaN, 10],
    [100, Infinity], ['100', 10], [100, null], [100, undefined]]) {
    assert.throws(() => applyDiscount(price, percentage), RangeError);
  }
});
