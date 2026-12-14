// `npm test`: the order form's rules and the cart's shaker offer, without a browser, an API or a real order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkoutProblems, orderCity, shakerUse } from './checkoutRules.js';

const valid = {
  name: 'Adam Test', phone: '06 12 34 56 78', delivery: 'delivery', city: 'Tanger', otherCity: '',
  address: 'Boukhalef, rue 12, n° 4', notes: '', website: '',
};
const order = (changes) => checkoutProblems({ ...valid, ...changes });

test('a complete order goes through', () => {
  assert.deepEqual(order({}), {});
  assert.deepEqual(order({ phone: '+212 6 12-34-56-78' }), {});
  assert.deepEqual(order({ phone: '00212 712345678' }), {});
  assert.deepEqual(order({ delivery: 'pickup', city: '', address: '' }), {}); // picked up at the gym
  assert.deepEqual(order({ city: '__other', otherCity: 'Asilah' }), {});
});

test('an empty name is refused', () => {
  assert.equal(order({ name: '' }).name, 'name');
  assert.equal(order({ name: '   ' }).name, 'name');
  assert.equal(order({ name: 'A' }).name, 'name');
});

test('an invalid phone number is refused', () => {
  for (const phone of ['', '0612', '06 12 34 56 7', '08 12 34 56 78', '+33 6 12 34 56 78', '06123456789', 'abc']) {
    assert.equal(order({ phone }).phone, 'phone', phone);
  }
});

test('home delivery needs an address', () => {
  assert.equal(order({ address: '' }).address, 'address');
  assert.equal(order({ address: '  12 ' }).address, 'address');
});

test('"Autre ville" needs the city typed', () => {
  assert.equal(order({ city: '__other', otherCity: '' }).city, 'otherCity');
  assert.equal(order({ city: '__other', otherCity: '   ' }).city, 'otherCity');
  assert.equal(order({ city: '' }).city, 'city');
  assert.equal(orderCity({ city: '__other', otherCity: ' Asilah ' }), 'Asilah');
});

test('the hidden robot field blocks the order', () => {
  assert.equal(order({ website: 'http://spam.example' }).bot, 'bot');
});

const line = (product) => ({ product, qty: 1 });
const whey = { name: 'Whey', category: 'supplements', tags: ['proteine'] };
const gainer = { name: 'Mass', category: 'supplements', tags: ['gainer'] };
const creatine = { name: 'Créatine', category: 'supplements', tags: ['creatine'] };
const zinc = { name: 'Zinc', category: 'supplements', tags: ['vitamines-mineraux'] };
const gloves = { name: 'Gants', category: 'accessories', tags: ['gants'] };
const tracksuit = { name: 'Survêtement', category: 'clothing', tags: ['survetement'] };
const shaker = { name: 'Shaker Bottle – Rouge', category: 'accessories', tags: ['shaker'] };

test('the shaker offer speaks of the protein, of the supplement, or stays away', () => {
  assert.equal(shakerUse([line(whey)]), 'protein');
  assert.equal(shakerUse([line(gainer), line(creatine)]), 'protein');
  assert.equal(shakerUse([line(creatine)]), 'other');
  assert.equal(shakerUse([line({ name: 'Nouveau', category: 'supplements', tags: [] })]), 'other');
  assert.equal(shakerUse([line(gloves), line(tracksuit)]), null);
  assert.equal(shakerUse([line(zinc)]), null); // capsules: nothing to mix
  assert.equal(shakerUse([line(whey), line(shaker)]), null); // already one
});
