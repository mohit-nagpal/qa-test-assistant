// The page in a real browser, with the real AI Connect SDK from its CDN and a fake model (fakeModel.js).

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { useFakeModel } from './fakeModel.js';

let errors;

test.beforeEach(async ({ context, page }) => {
  // Only the page and the SDK's CDN are reachable.
  await context.route(/^https?:\/\/(?!127\.0\.0\.1|cdn\.jsdelivr\.net)/, (route) => route.abort());
  // With a site key, the SDK tells TensorPass that the page loaded. The test answers that itself.
  await context.route('https://plan.tensorpass.app/_plan/explore/seen', (route) => route.fulfill({
    status: 204,
    headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
  }));
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
});

test.afterEach(() => {
  expect(errors).toEqual([]);
});

const rows = (page) => page.locator('#rows tr');
const card = (page, name) => page.getByRole('button', { name, exact: true });

// Opens the chat, signs in to the fake model and asks one question.
async function ask(page, question) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the chat' }).click();
  await page.getByRole('button', { name: 'Sign in with OpenRouter' }).click();
  await expect(page.getByText('OpenRouter', { exact: true })).toBeVisible();
  const box = page.getByRole('textbox', { name: 'Ask a question' });
  await box.fill(question);
  await box.press('Enter');
}

// The result of the tool call, as the model received it.
const toolResult = (requests) => JSON.stringify(requests.at(-1).messages.at(-1));

const couponCase = {
  title: 'Expired coupon is refused',
  feature: 'checkout',
  priority: 'high',
  steps: ['Go to checkout', 'Enter an expired coupon'],
  expected: 'The coupon is refused and the total does not change',
};

test('the page shows the sample cases', async ({ page }) => {
  await page.goto('/');
  await expect(rows(page)).toHaveCount(12);
  await expect(page.locator('#summary')).toHaveText(
    '12 test cases · 12 not run · 0 passed · 0 failed · 0 blocked',
  );
});

test('filters narrow the table', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Feature').selectOption('checkout');
  await page.getByLabel('Priority').selectOption('high');
  await expect(rows(page)).toHaveCount(3);
  await page.getByRole('searchbox', { name: 'Search' }).fill('zzz');
  await expect(rows(page)).toHaveCount(0);
  await expect(page.getByText('No test case matches these filters.')).toBeVisible();
});

test('a result set by hand survives a reload, and restoring removes it', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Status of TC-001').selectOption('failed');
  await expect(page.getByLabel('Status of TC-001')).toBeFocused();
  await page.reload();
  await expect(page.getByLabel('Status of TC-001')).toHaveValue('failed');

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Restore sample data' }).click();
  await expect(page.getByLabel('Status of TC-001')).toHaveValue('not run');
});

for (const [name, saved] of [['is not JSON', '{oops'], ['has the wrong shape', '[{"id":1}]']]) {
  test(`saved data that ${name} is replaced by the sample`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('qa-test-assistant/cases', value), saved);
    await page.goto('/');
    await expect(rows(page)).toHaveCount(12);
  });
}

test('a search runs with no approval card, and the model gets the cases', async ({ page }) => {
  const requests = await useFakeModel(page, {
    'high priority': ['search_test_cases', { feature: 'checkout', priority: 'high' }],
  });
  await ask(page, 'Which checkout cases are high priority?');

  await expect(page.getByText('Done.')).toBeVisible();
  await expect(card(page, 'Approve')).toHaveCount(0);
  expect(toolResult(requests)).toContain('TC-009');
  expect(toolResult(requests)).not.toContain('TC-001');
});

test('declining a change leaves the table as it was', async ({ page }) => {
  const requests = await useFakeModel(page, { coupon: ['add_test_case', couponCase] });
  await ask(page, 'Add a test for an expired coupon');

  await expect(rows(page)).toHaveCount(12);
  await card(page, 'Decline').click();
  await expect(page.getByText('Done.')).toBeVisible();
  await expect(rows(page)).toHaveCount(12);
  expect(toolResult(requests)).toMatch(/declined/i);
});

test('approving a change adds the case', async ({ page }) => {
  await useFakeModel(page, { coupon: ['add_test_case', couponCase] });
  await ask(page, 'Add a test for an expired coupon');

  await card(page, 'Approve').click();
  await expect(rows(page)).toHaveCount(13);
  await expect(page.locator('#rows tr[data-id="TC-013"]')).toContainText(couponCase.title);
});

test('HTML written by the model is shown as text and never runs', async ({ page }) => {
  const title = '<img src=x onerror="window.injected=true">';
  await useFakeModel(page, { coupon: ['add_test_case', { ...couponCase, title }] });
  await ask(page, 'Add a test for an expired coupon');

  await card(page, 'Approve').click();
  await expect(page.locator('#rows tr[data-id="TC-013"] summary')).toHaveText(title);
  await expect(page.locator('#rows img')).toHaveCount(0);
  expect(await page.evaluate(() => window.injected)).toBeUndefined();
});

test('a call with a wrong id changes nothing and tells the model why', async ({ page }) => {
  const requests = await useFakeModel(page, {
    passed: ['set_test_status', { id: 'TC-999', status: 'passed' }],
  });
  await ask(page, 'TC-999 passed');

  await card(page, 'Approve').click();
  await expect(page.getByText('Done.')).toBeVisible();
  expect(toolResult(requests)).toContain('No test case has the id TC-999');
  await expect(page.locator('#summary')).toContainText('0 passed');
});

test('on a phone, the table scrolls inside its box and the page does not', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await expect(rows(page)).toHaveCount(12);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

// The two rules the SDK's open chat breaks: its own header becomes a second banner landmark (see TEST_PLAN.md).
const BANNER_RULES = ['landmark-no-duplicate-banner', 'landmark-unique'];

async function violations(page, { except = [] } = {}) {
  const result = await new AxeBuilder({ page }).disableRules(except).analyze();
  return result.violations
    .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`);
}

async function openChat(page) {
  await page.getByRole('button', { name: 'Open the chat' }).click();
  await expect(page.getByRole('button', { name: 'Sign in with OpenRouter' })).toBeVisible();
  // Offered only when the page's site key is in place.
  await expect(page.getByRole('button', { name: 'Sign in with TensorPass' })).toBeVisible();
}

test('axe finds no accessibility violation on the page', async ({ page }) => {
  await page.goto('/');
  await expect(rows(page)).toHaveCount(12);
  expect(await violations(page)).toEqual([]);
});

test('axe finds no other violation with the chat open', async ({ page }) => {
  await page.goto('/');
  await openChat(page);
  // Polled, because the chat fades in and axe can read half faded colours.
  await expect.poll(() => violations(page, { except: BANNER_RULES })).toEqual([]);
});

// Expected to fail on AI Connect 0.1.27. Playwright reports it once a newer version fixes the problem.
test.fail('the open chat adds no second banner landmark', async ({ page }) => {
  await page.goto('/');
  await openChat(page);
  expect(await violations(page)).toEqual([]);
});
