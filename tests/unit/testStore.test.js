// Normal, boundary and invalid inputs for the store.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createStore, isValidCase, LIMITS, SEED_CASES } from '../../js/testStore.js';

const validCase = (overrides = {}) => ({
  title: 'Expired coupon is refused',
  feature: 'checkout',
  priority: 'high',
  steps: ['Go to checkout', 'Enter an expired coupon'],
  expected: 'The coupon is refused and the total does not change',
  ...overrides,
});

test('every sample case is valid and has its own id', () => {
  assert.ok(SEED_CASES.every(isValidCase));
  assert.equal(new Set(SEED_CASES.map((item) => item.id)).size, SEED_CASES.length);
});

test('search: every word must match, without regard to case', () => {
  const found = createStore().search({ query: 'DECLINED order' });
  assert.deepEqual(found.map((item) => item.id), ['TC-010']);
});

test('search: filters combine', () => {
  const found = createStore().search({ feature: 'checkout', priority: 'high' });
  assert.deepEqual(found.map((item) => item.id), ['TC-009', 'TC-010', 'TC-011']);
});

test('search: no argument, and empty filters, list everything', () => {
  const store = createStore();
  assert.equal(store.search().length, SEED_CASES.length);
  assert.equal(store.search({ query: '  ', feature: '', priority: '', status: '' }).length, SEED_CASES.length);
});

test('search: an unknown filter value is an error that lists the right ones', () => {
  assert.throws(() => createStore().search({ priority: 'urgent' }), /high, medium, low/);
  assert.throws(() => createStore().search({ query: 42 }), /"query" must be a text/);
});

test('add: gives the next id and starts as "not run"', () => {
  const store = createStore();
  const added = store.add(validCase({ status: 'passed' }));
  assert.equal(added.id, 'TC-013');
  assert.equal(added.status, 'not run');
  assert.equal(store.all().length, SEED_CASES.length + 1);
});

test('add: trims texts and accepts each text at its exact limit', () => {
  const store = createStore();
  const added = store.add(validCase({
    title: `  ${'t'.repeat(LIMITS.title)}  `,
    steps: Array(LIMITS.steps).fill('s'.repeat(LIMITS.step)),
    expected: 'e'.repeat(LIMITS.expected),
  }));
  assert.equal(added.title.length, LIMITS.title);
  assert.equal(added.steps.length, LIMITS.steps);
});

const invalid = [
  ['no title', { title: undefined }, /"title"/],
  ['blank title', { title: '   ' }, /"title"/],
  ['title one over the limit', { title: 't'.repeat(LIMITS.title + 1) }, /at most 120/],
  ['unknown feature', { feature: 'payments' }, /"feature" must be one of/],
  ['unknown priority', { priority: 'P1' }, /"priority" must be one of/],
  ['steps as one text', { steps: 'Go to checkout' }, /"steps" must be a list/],
  ['no steps', { steps: [] }, /"steps" must be a list/],
  ['too many steps', { steps: Array(LIMITS.steps + 1).fill('s') }, /"steps" must be a list/],
  ['a blank step', { steps: ['ok', ''] }, /"steps\[1\]"/],
  ['no expected result', { expected: null }, /"expected"/],
];

for (const [name, overrides, message] of invalid) {
  test(`add: refuses ${name} and adds nothing`, () => {
    const store = createStore();
    assert.throws(() => store.add(validCase(overrides)), message);
    assert.equal(store.all().length, SEED_CASES.length);
  });
}

test('add: refuses the same title twice in one feature, whatever its case', () => {
  const store = createStore();
  store.add(validCase());
  assert.throws(() => store.add(validCase({ title: 'EXPIRED COUPON IS REFUSED' })), /TC-013 already has this title/);
  assert.equal(store.add(validCase({ feature: 'cart' })).id, 'TC-014');
});

test('add: stops at the size limit of the list', () => {
  const store = createStore([]);
  for (let index = 0; index < LIMITS.cases; index += 1) {
    store.add(validCase({ title: `Case ${index}` }));
  }
  assert.throws(() => store.add(validCase()), /list is full/);
});

test('setStatus: records a result, with the id in any case', () => {
  const store = createStore();
  assert.equal(store.setStatus('tc-001', 'failed').status, 'failed');
  assert.equal(store.summary().failed, 1);
  assert.equal(store.summary().byFeature.login.failed, 1);
});

test('setStatus: refuses an unknown id or status', () => {
  const store = createStore();
  assert.throws(() => store.setStatus('TC-999', 'passed'), /No test case has the id TC-999/);
  assert.throws(() => store.setStatus('TC-001', 'done'), /"status" must be one of/);
  assert.throws(() => store.setStatus(undefined, 'passed'), /"id"/);
});

test('changes are reported, and reset restores the sample', () => {
  const reports = [];
  const store = createStore(SEED_CASES, { onChange: (cases) => reports.push(cases.length) });
  store.add(validCase());
  store.reset();
  assert.deepEqual(reports, [13, 12]);
  assert.equal(SEED_CASES.length, 12);
});

test('a returned case is a copy: changing it changes nothing in the store', () => {
  const store = createStore();
  store.all()[0].status = 'passed';
  store.search()[0].steps.push('extra');
  assert.equal(store.all()[0].status, 'not run');
  assert.equal(store.all()[0].steps.length, 3);
});

test('isValidCase refuses damaged saved data', () => {
  const [good] = SEED_CASES;
  for (const bad of [null, {}, { ...good, id: '1' }, { ...good, status: 'ok' }, { ...good, steps: null }]) {
    assert.equal(isValidCase(bad), false);
  }
});
