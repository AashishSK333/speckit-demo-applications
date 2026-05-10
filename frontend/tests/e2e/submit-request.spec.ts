import { test, expect } from '@playwright/test';

test.describe('US1 — Employee submits a leave request', () => {
  test.beforeEach(async ({ page }) => {
    // Assumes test user is already authenticated via session cookie seeded by global setup
    await page.goto('/dashboard');
  });

  test('submits a valid leave request and sees PENDING status in history', async ({ page }) => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 7);
    const dayAfter = new Date(tomorrow);
    dayAfter.setDate(dayAfter.getDate() + 2);

    const fmt = (d: Date) => d.toISOString().split('T')[0]!;

    await page.selectOption('select', { label: 'Vacation' });
    await page.fill('input[type="date"]:first-of-type', fmt(tomorrow));
    await page.fill('input[type="date"]:last-of-type', fmt(dayAfter));
    await page.click('button[type="submit"]');

    await expect(page.getByText('Leave request submitted successfully')).toBeVisible();
    await expect(page.getByText('PENDING')).toBeVisible();
  });
});
