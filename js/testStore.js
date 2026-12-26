// The test cases of the sample shop: the data, the searches and the changes. No DOM here, so Node can test it.
// Every input is validated, because an AI model writes some of them and it can send anything.

export const FEATURES = ['login', 'search', 'cart', 'checkout', 'account'];
export const PRIORITIES = ['high', 'medium', 'low'];
export const STATUSES = ['not run', 'passed', 'failed', 'blocked'];

export const LIMITS = { cases: 200, title: 120, steps: 15, step: 200, expected: 300 };

const seedCase = (number, feature, priority, title, steps, expected) => ({
  id: `TC-${String(number).padStart(3, '0')}`,
  feature,
  priority,
  title,
  steps,
  expected,
  status: 'not run',
});

export const SEED_CASES = Object.freeze([
  seedCase(1, 'login', 'high', 'Sign in with a valid email and password',
    ['Open the sign-in page', 'Enter a registered email and its password', 'Press "Sign in"'],
    'The account page opens and shows the user\'s name'),
  seedCase(2, 'login', 'high', 'Wrong password is refused',
    ['Open the sign-in page', 'Enter a registered email and a wrong password', 'Press "Sign in"'],
    'An error is shown that does not say whether the email exists'),
  seedCase(3, 'login', 'medium', 'Empty form shows a message on each field',
    ['Open the sign-in page', 'Press "Sign in" without typing'],
    'Both fields show a "required" message and no request is sent'),
  seedCase(4, 'search', 'medium', 'Search finds a product by part of its name',
    ['Type the first four letters of a product in the search box', 'Press Enter'],
    'The product is in the results'),
  seedCase(5, 'search', 'low', 'Search with no match explains what to do',
    ['Search for "zzzzzz"'],
    'A "no results" message with a suggestion is shown'),
  seedCase(6, 'cart', 'high', 'Adding the same product twice raises its quantity',
    ['Open a product page', 'Press "Add to cart" twice', 'Open the cart'],
    'One line with quantity 2 and the right total'),
  seedCase(7, 'cart', 'medium', 'Quantity cannot go below one',
    ['Put a product in the cart', 'Type 0, then -1, in the quantity field'],
    'The quantity stays at 1 or more and the total is never negative'),
  seedCase(8, 'cart', 'medium', 'Cart is kept after reloading the page',
    ['Put a product in the cart', 'Reload the page'],
    'The cart holds the same product and quantity'),
  seedCase(9, 'checkout', 'high', 'Pay with a valid test card',
    ['Put a product in the cart', 'Go to checkout', 'Enter an address and a valid test card', 'Press "Pay"'],
    'An order number is shown and a confirmation email is sent'),
  seedCase(10, 'checkout', 'high', 'Declined card creates no order',
    ['Go to checkout with a product', 'Enter a test card that is declined', 'Press "Pay"'],
    'A clear error is shown, the cart is kept and no order is created'),
  seedCase(11, 'checkout', 'high', 'Double click on "Pay" charges once',
    ['Fill in a valid checkout', 'Double click "Pay"'],
    'Exactly one order and one charge'),
  seedCase(12, 'account', 'low', 'Change the delivery address',
    ['Sign in', 'Open the account page', 'Edit the address and save'],
    'The new address is shown at the next checkout'),
]);

// A message the model can act on: it names the field and what the field accepts.
function fail(message) {
  throw new Error(message);
}

function requireText(value, field, max) {
  if (typeof value !== 'string' || value.trim() === '') {
    fail(`"${field}" must be a non-empty text`);
  }
  const text = value.trim();
  if (text.length > max) {
    fail(`"${field}" must be at most ${max} characters, got ${text.length}`);
  }
  return text;
}

function requireOneOf(value, field, allowed) {
  if (!allowed.includes(value)) {
    fail(`"${field}" must be one of: ${allowed.join(', ')}`);
  }
  return value;
}

function requireSteps(value) {
  if (!Array.isArray(value) || value.length === 0 || value.length > LIMITS.steps) {
    fail(`"steps" must be a list of 1 to ${LIMITS.steps} texts`);
  }
  return value.map((step, index) => requireText(step, `steps[${index}]`, LIMITS.step));
}

// Checks a case read back from storage, where an older version of the page or a person may have changed it.
export function isValidCase(item) {
  try {
    requireText(item.id, 'id', 20);
    requireText(item.title, 'title', LIMITS.title);
    requireText(item.expected, 'expected', LIMITS.expected);
    requireSteps(item.steps);
    requireOneOf(item.feature, 'feature', FEATURES);
    requireOneOf(item.priority, 'priority', PRIORITIES);
    requireOneOf(item.status, 'status', STATUSES);
    return /^TC-\d{3,}$/.test(item.id);
  } catch {
    return false;
  }
}

export function createStore(initialCases = SEED_CASES, { onChange = () => {} } = {}) {
  let cases = structuredClone(initialCases);

  // Callers get copies, so nothing outside the store can change a case without its checks.
  const all = () => structuredClone(cases);

  const search = ({ query = '', feature, priority, status } = {}) => {
    if (typeof query !== 'string') {
      fail('"query" must be a text');
    }
    if (feature) {
      requireOneOf(feature, 'feature', FEATURES);
    }
    if (priority) {
      requireOneOf(priority, 'priority', PRIORITIES);
    }
    if (status) {
      requireOneOf(status, 'status', STATUSES);
    }
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return all().filter((item) => {
      const text = [item.id, item.feature, item.title, ...item.steps, item.expected].join(' ').toLowerCase();
      return (!feature || item.feature === feature)
        && (!priority || item.priority === priority)
        && (!status || item.status === status)
        && words.every((word) => text.includes(word));
    });
  };

  const summary = () => {
    const count = (list, status) => list.filter((item) => item.status === status).length;
    const counts = (list) => ({
      total: list.length,
      ...Object.fromEntries(STATUSES.map((status) => [status, count(list, status)])),
    });
    return {
      ...counts(cases),
      byFeature: Object.fromEntries(
        FEATURES.map((feature) => [feature, counts(cases.filter((item) => item.feature === feature))]),
      ),
    };
  };

  const add = ({ title, feature, priority, steps, expected } = {}) => {
    if (cases.length >= LIMITS.cases) {
      fail(`The list is full: it holds at most ${LIMITS.cases} test cases`);
    }
    const item = {
      id: '',
      feature: requireOneOf(feature, 'feature', FEATURES),
      priority: requireOneOf(priority, 'priority', PRIORITIES),
      title: requireText(title, 'title', LIMITS.title),
      steps: requireSteps(steps),
      expected: requireText(expected, 'expected', LIMITS.expected),
      status: 'not run',
    };
    const same = cases.find((other) => other.feature === item.feature
      && other.title.toLowerCase() === item.title.toLowerCase());
    if (same) {
      fail(`${same.id} already has this title in ${item.feature}`);
    }
    const highest = Math.max(0, ...cases.map((other) => Number(other.id.slice(3))));
    item.id = `TC-${String(highest + 1).padStart(3, '0')}`;
    cases.push(item);
    onChange(all());
    return structuredClone(item);
  };

  const setStatus = (id, status) => {
    requireOneOf(status, 'status', STATUSES);
    const wanted = requireText(id, 'id', 20).toUpperCase();
    const item = cases.find((other) => other.id === wanted);
    if (!item) {
      fail(`No test case has the id ${wanted}`);
    }
    item.status = status;
    onChange(all());
    return structuredClone(item);
  };

  const reset = () => {
    cases = structuredClone(SEED_CASES);
    onChange(all());
  };

  return { all, search, summary, add, setStatus, reset };
}
