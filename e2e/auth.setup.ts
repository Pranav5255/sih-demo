import { test as setup, expect } from '@playwright/test';

const authFile = 'e2e/.auth/user.json';

setup('authenticate', async ({ page }) => {
  // Perform authentication steps
  await page.goto('/');
  
  // Fill login form
  await page.fill('input[type="email"]', 'test@powergrid.com');
  await page.fill('input[type="password"]', 'password123');
  await page.click('button[type="submit"]');
  
  // Wait for successful login
  await expect(page).toHaveURL('/dashboard');
  await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
  
  // Save authentication state
  await page.context().storageState({ path: authFile });
});

setup('authenticate admin', async ({ page }) => {
  // Perform admin authentication
  await page.goto('/');
  
  await page.fill('input[type="email"]', 'admin@powergrid.com');
  await page.fill('input[type="password"]', 'admin123');
  await page.click('button[type="submit"]');
  
  await expect(page).toHaveURL('/dashboard');
  await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
  
  // Save admin authentication state
  await page.context().storageState({ path: 'e2e/.auth/admin.json' });
});