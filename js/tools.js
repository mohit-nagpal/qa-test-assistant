// The tools the chat can call on this page, in the shape AI Connect expects: listTools() and callTool().
// Only the two tools that change nothing are labelled read only, so the chat asks before any change.

import { FEATURES, LIMITS, PRIORITIES, STATUSES } from './testStore.js';

const DEFINITIONS = [
  {
    name: 'search_test_cases',
    title: 'Search test cases',
    description: 'Find test cases. Every word of the query must appear in the case. With no argument, lists all cases.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Words to look for in the id, title, steps or expected result' },
        feature: { type: 'string', enum: FEATURES },
        priority: { type: 'string', enum: PRIORITIES },
        status: { type: 'string', enum: STATUSES },
      },
    },
  },
  {
    name: 'coverage_summary',
    title: 'Coverage summary',
    description: 'Count the test cases by status, in total and for each feature.',
    annotations: { readOnlyHint: true },
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'add_test_case',
    title: 'Add a test case',
    description: 'Add one new test case to the list. Search first, so the case is not already there.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', maxLength: LIMITS.title },
        feature: { type: 'string', enum: FEATURES },
        priority: { type: 'string', enum: PRIORITIES },
        steps: {
          type: 'array',
          items: { type: 'string', maxLength: LIMITS.step },
          minItems: 1,
          maxItems: LIMITS.steps,
        },
        expected: { type: 'string', maxLength: LIMITS.expected, description: 'The expected result' },
      },
      required: ['title', 'feature', 'priority', 'steps', 'expected'],
    },
  },
  {
    name: 'set_test_status',
    title: 'Set the result of a test case',
    description: 'Record the result of one test case. Use it only for a result the user reports.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'The id of the case, such as TC-001' },
        status: { type: 'string', enum: STATUSES },
      },
      required: ['id', 'status'],
    },
  },
];

export function createTools(store) {
  const run = {
    search_test_cases: (args) => store.search(args),
    coverage_summary: () => store.summary(),
    add_test_case: (args) => store.add(args),
    set_test_status: (args) => store.setStatus(args.id, args.status),
  };

  return {
    async listTools() {
      return DEFINITIONS;
    },
    // A throw reaches the model as a "Tool error: ..." result, so it can correct its call.
    async callTool(name, args = {}) {
      if (!Object.hasOwn(run, name)) {
        throw new Error(`Unknown tool ${name}`);
      }
      return JSON.stringify(run[name](args));
    },
  };
}
