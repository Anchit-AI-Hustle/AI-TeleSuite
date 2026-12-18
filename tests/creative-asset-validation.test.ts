import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveCreativeDestination,
  selectVerifiedCrossSellBenefits,
} from '../src/lib/creative-asset-validation.ts';

test('cross-sell defaults to the secondary product destination', () => {
  const result = resolveCreativeDestination({
    crossSell: true,
    primaryUrl: 'https://economictimes.indiatimes.com/subscribe',
    crossSellUrl: 'https://timeshealthplus.com/plans',
  });
  assert.equal(result.ok, true);
  assert.equal(result.url, 'https://timeshealthplus.com/plans');
});

test('cross-sell rejects a primary-product checkout URL', () => {
  const result = resolveCreativeDestination({
    crossSell: true,
    approvedUrl: 'https://economictimes.indiatimes.com/subscribe',
    primaryUrl: 'https://economictimes.indiatimes.com/subscribe',
    crossSellUrl: 'https://timeshealthplus.com/plans',
  });
  assert.equal(result.ok, false);
  assert.match(result.error || '', /different product/i);
});

test('cross-sell destination is optional while an explicitly supplied URL is validated', () => {
  assert.deepEqual(resolveCreativeDestination({ crossSell: true, crossSellUrl: '' }), { ok: true, url: '' });
  assert.equal(resolveCreativeDestination({ crossSell: true, crossSellUrl: 'http://timeshealthplus.com' }).ok, true);
  assert.equal(resolveCreativeDestination({ crossSell: true, approvedUrl: 'http://timeshealthplus.com' }).ok, false);
});

test('single-product creatives can use the explicitly approved destination', () => {
  const result = resolveCreativeDestination({
    crossSell: false,
    approvedUrl: 'https://economictimes.indiatimes.com/subscribe',
    primaryUrl: 'https://economictimes.indiatimes.com',
  });
  assert.equal(result.ok, true);
  assert.equal(result.url, 'https://economictimes.indiatimes.com/subscribe');
});

test('cross-sell requires one verified benefit from each separate product fact set', () => {
  const result = selectVerifiedCrossSellBenefits({
    primaryFacts: 'Stock Reports Plus and investment screening tools.',
    secondaryFacts: 'Personalized nutrition plans and guided wellness programmes.',
    primaryBenefits: ['Stock Reports Plus', 'Unverified 90% discount'],
    secondaryBenefits: ['Personalized nutrition plans', 'Guaranteed weight loss'],
  });
  assert.deepEqual(result, {
    primary: 'Stock Reports Plus',
    secondary: 'Personalized nutrition plans',
  });
});

test('cross-sell refuses to transfer a benefit from one product to the other', () => {
  const result = selectVerifiedCrossSellBenefits({
    primaryFacts: 'Stock Reports Plus.',
    secondaryFacts: 'Guided wellness programmes.',
    primaryBenefits: ['Stock Reports Plus'],
    secondaryBenefits: ['Stock Reports Plus'],
  });
  assert.equal(result, null);
});

test('long verified destinations are not truncated by a 500-character assumption', () => {
  const url = 'https://timeshealthplus.com/checkout?' + 'campaign='.padEnd(700, 'x');
  const result = resolveCreativeDestination({ crossSell: false, approvedUrl: url });
  assert.equal(result.ok, true);
  assert.ok(result.url.length > 500);
});
