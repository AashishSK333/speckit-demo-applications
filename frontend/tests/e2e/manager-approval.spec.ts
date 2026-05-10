import { test, expect } from '@playwright/test';

test.describe('US2 — Manager approves a leave request', () => {
  test.beforeEach(async ({ page }) => {
    // Assumes manager session cookie seeded by global setup
    await page.goto('/manager/requests');
  });

  test('manager can approve a pending request with a comment', async ({ page }) => {
    // Wait for the pending requests table to appear
    await expect(page.getByRole('button', { name: 'Review' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Review' }).first().click();

    // Fill in comment
    await page.fill('textarea', 'Approved — coverage arranged');
    await page.getByRole('button', { name: 'Approve' }).click();

    // Modal closes; request no longer appears in pending list
    await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 });
  });
});
