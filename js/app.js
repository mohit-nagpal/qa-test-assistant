// Draws the table, keeps the cases in the browser, and gives the chat its tools.
// Titles and steps can come from an AI model, so they reach the page through textContent only, never as HTML.

import { createStore, FEATURES, isValidCase, PRIORITIES, SEED_CASES, STATUSES } from './testStore.js';
import { createTools } from './tools.js';

const STORAGE_KEY = 'qa-test-assistant/cases';

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) && saved.every(isValidCase) ? saved : SEED_CASES;
  } catch {
    return SEED_CASES;
  }
}

function save(cases) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cases));
  } catch {
    // Storage can be full or blocked. The page still works, and the changes last until it is closed.
  }
}

const store = createStore(load(), {
  onChange(cases) {
    save(cases);
    render();
  },
});

const byId = (id) => document.getElementById(id);
const filters = {
  query: byId('filter-query'),
  feature: byId('filter-feature'),
  priority: byId('filter-priority'),
  status: byId('filter-status'),
};

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) {
    node.textContent = text;
  }
  if (className) {
    node.className = className;
  }
  return node;
}

function statusSelect(item) {
  const select = element('select');
  select.className = `status status-${item.status.replace(' ', '-')}`;
  select.dataset.id = item.id;
  select.setAttribute('aria-label', `Status of ${item.id}`);
  select.append(...STATUSES.map((status) => new Option(status, status, false, status === item.status)));
  return select;
}

function titleCell(item, open) {
  const details = element('details');
  details.open = open;
  const steps = element('ol');
  steps.append(...item.steps.map((step) => element('li', step)));
  details.append(element('summary', item.title), steps, element('p', `Expected: ${item.expected}`));
  const cell = element('td');
  cell.append(details);
  return cell;
}

function row(item, open) {
  const tr = element('tr');
  tr.dataset.id = item.id;
  const id = element('th', item.id);
  id.scope = 'row';
  const status = element('td');
  status.append(statusSelect(item));
  tr.append(
    id,
    element('td', item.feature),
    titleCell(item, open),
    element('td', item.priority, `priority-${item.priority}`),
    status,
  );
  return tr;
}

function render() {
  const rows = byId('rows');
  const opened = new Set([...rows.querySelectorAll('details[open]')].map((node) => node.closest('tr').dataset.id));
  const found = store.search(Object.fromEntries(Object.entries(filters).map(([key, field]) => [key, field.value])));
  rows.replaceChildren(...found.map((item) => row(item, opened.has(item.id))));
  byId('empty').hidden = found.length > 0;

  const summary = store.summary();
  byId('summary').textContent = [
    `${summary.total} test cases`,
    ...STATUSES.map((status) => `${summary[status]} ${status}`),
  ].join(' · ');
}

for (const [select, values] of [[filters.feature, FEATURES], [filters.priority, PRIORITIES],
  [filters.status, STATUSES]]) {
  select.append(...values.map((value) => new Option(value, value)));
}
for (const field of Object.values(filters)) {
  field.addEventListener('input', render);
}

byId('rows').addEventListener('change', (event) => {
  const { id } = event.target.dataset;
  store.setStatus(id, event.target.value);
  // The table was drawn again, so put the keyboard back on the control the person was using.
  document.querySelector(`select[data-id="${id}"]`)?.focus();
});

byId('reset').addEventListener('click', () => {
  if (window.confirm('Delete your changes and restore the sample test cases?')) {
    store.reset();
  }
});

render();
document.querySelector('aiconnect-chat').tools = createTools(store);
