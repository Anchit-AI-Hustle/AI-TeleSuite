import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeWithDefaultProducts, normalizeProductIdentity, productIdentityKey } from '../src/lib/products/catalog.ts';
import type { ProductObject } from '../src/types/index.ts';

test('legacy product IDs and display labels collapse to one canonical Times Marathon product', () => {
  const products = mergeWithDefaultProducts([
    { name: 'Times Marathon', displayName: 'Times Marathon', approvedBenefits: ['Race bib'] },
    { name: 'times-marathon', displayName: 'Times Marathon', approvedBenefits: ['Finisher medal'] },
  ] as ProductObject[]);
  const matches = products.filter((product) => productIdentityKey(product) === 'timesmarathon');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].name, 'times-marathon');
  assert.ok(matches[0].approvedBenefits?.includes('Race bib'));
  assert.ok(matches[0].approvedBenefits?.includes('Finisher medal'));
});

test('known product aliases map to the canonical commercial product identity', () => {
  assert.equal(productIdentityKey({ name: 'ET Prime', displayName: 'ET (ET Prime)' }), 'et');
  assert.equal(normalizeProductIdentity('ET (ET Prime)'), 'et');
  assert.equal(productIdentityKey({ name: 'TOI+', displayName: 'TOI (TOI+)' }), 'toi');
  assert.equal(normalizeProductIdentity('TOI (TOI+)'), 'toi');
  assert.equal(productIdentityKey({ name: 'Times Health+', displayName: 'Times Health+' }), 'timeshealth');
  assert.equal(productIdentityKey({ name: 'Yoga by TimesHealth+', displayName: 'Yoga by TimesHealth+' }), 'timeshealth');
  assert.equal(normalizeProductIdentity('Times Health Yoga'), 'timeshealth');
});

test('custom products with equivalent normalized display names do not appear twice', () => {
  const products = mergeWithDefaultProducts([
    { name: 'enterprise-wellness', displayName: 'Enterprise Wellness' },
    { name: 'Enterprise Wellness', displayName: 'enterprise wellness' },
  ] as ProductObject[]);
  const matches = products.filter((product) => productIdentityKey(product) === 'enterprisewellness');
  assert.equal(matches.length, 1);
});
