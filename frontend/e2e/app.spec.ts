import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

const PASSWORD = 'a-test-only-password'; // made up in backend/tests/seed.ts

const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { name });
const dropdown = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true });

test('an analyst goes from the overview to a flag and reviews it', async ({ page }) => {
  await page.goto('/');
  await expect(heading(page, '1 of 4 Assam tenders are worth a human look')).toBeVisible();
  await page.getByRole('link', { name: 'Search all tenders' }).click();

  await dropdown(page, 'Flag').selectOption('One bid received');
  await expect(page.getByText('1 tender match')).toBeVisible();
  await expect(page).toHaveURL(/rule=R1/);
  await page.getByRole('link', { name: 'Bridge (new) over river' }).click();

  await expect(heading(page, 'Why this tender is worth a look')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Review this flag' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Analyst sign-in' }).click();
  await page.getByLabel('Username').fill('analyst');
  await page.getByLabel('Password').fill('wrong-password-here');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toContainText('You are not signed in');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();

  // Signing in leads back to the same tender.
  await page.getByRole('button', { name: 'Review this flag' }).click();
  await page.getByLabel('Explained').check();
  await page.getByLabel(/^Note/).fill('Only one firm builds this kind of bridge.');
  await page.getByRole('button', { name: 'Save review' }).click();
  await expect(page.getByText('Analyst review: Explained')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Only one firm builds this kind of bridge.')).toBeVisible();

  await page.getByRole('button', { name: 'Change review' }).click();
  await page.getByRole('button', { name: 'Remove review' }).click();
  await expect(page.getByText('No analyst has reviewed this flag yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Analyst sign-in' })).toBeVisible();
});

async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  for (let i = 0; i < 60; i += 1) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error('The keyboard cannot reach this element');
}

test('the search works with only a keyboard', async ({ page }) => {
  await page.goto('/tenders');
  await expect(page.getByText('4 tenders')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await tabTo(page, page.getByRole('searchbox'));
  await page.keyboard.type('bridge');
  await page.keyboard.press('Enter');
  await expect(page.getByText('2 tenders match your filters')).toBeVisible();
  await tabTo(page, page.getByRole('link', { name: '=Bridge repair' }));
  await page.keyboard.press('Enter');
  await expect(heading(page, 'No flags on the available data')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('searchbox')).toHaveValue('bridge');
});

test('the predictor gives an estimate', async ({ page }) => {
  await page.goto('/predict');
  await page.getByLabel('Title').fill('Repair of a road bridge');
  await dropdown(page, 'Buyer').selectOption('Public Works');
  await dropdown(page, 'Category').selectOption('Works');
  await dropdown(page, 'Product category').selectOption('Civil Works');
  await page.getByRole('button', { name: 'Estimate the chance' }).click();
  await expect(heading(page, /^About \d+% for only one bid$/)).toBeVisible();
});

const PAGES: [string, string | RegExp][] = [
  ['/', /worth a human look/],
  ['/tenders', 'Search tenders'],
  ['/tenders/assam/2019_PWD_1_1', 'Why this tender is worth a look'],
  ['/buyers', 'Buyers in Assam'],
  ['/buyers?buyer=Public+Works', 'How often it gets only one bid'],
  ['/suppliers', 'Who wins an office’s awards?'],
  ['/predict', 'Will a new tender get only one bid?'],
  ['/methodology', 'How TenderLens works'],
  ['/sign-in', 'Analyst sign-in'],
];

for (const [path, title] of PAGES) {
  test(`${path} is accessible and fits the screen`, async ({ page }) => {
    await page.goto(path);
    await expect(heading(page, title)).toBeVisible();
    await expect(page.getByText('Loading')).toHaveCount(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map((node) => node.html)])).toEqual([]);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
}
