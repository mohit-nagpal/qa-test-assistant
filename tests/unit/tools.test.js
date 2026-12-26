// What the chat is offered, and what a call gives back.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createStore } from '../../js/testStore.js';
import { createTools } from '../../js/tools.js';

test('only the tools that change nothing are labelled read only', async () => {
  const definitions = await createTools(createStore()).listTools();
  const readOnly = definitions.filter((tool) => tool.annotations?.readOnlyHint === true).map((tool) => tool.name);
  assert.deepEqual(readOnly, ['search_test_cases', 'coverage_summary']);
  assert.deepEqual(definitions.map((tool) => tool.name),
    ['search_test_cases', 'coverage_summary', 'add_test_case', 'set_test_status']);
});

test('a call returns its result as JSON text', async () => {
  const tools = createTools(createStore());
  const found = JSON.parse(await tools.callTool('search_test_cases', { query: 'coupon' }));
  assert.deepEqual(found, []);
  const summary = JSON.parse(await tools.callTool('coverage_summary'));
  assert.equal(summary.total, 12);
});

test('a bad call rejects, so the model reads a tool error', async () => {
  const store = createStore();
  const tools = createTools(store);
  await assert.rejects(tools.callTool('delete_everything', {}), /Unknown tool delete_everything/);
  await assert.rejects(tools.callTool('toString', {}), /Unknown tool/);
  await assert.rejects(tools.callTool('set_test_status', { id: 'TC-001', status: 'ok' }), /must be one of/);
  assert.equal(store.all()[0].status, 'not run');
});
