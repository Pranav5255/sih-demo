import { test, expect } from '@playwright/test';

test.describe('Ticket Management', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/dashboard');
  });

  test('should display ticket list', async ({ page }) => {
    await page.goto('/tickets');
    
    await expect(page.locator('[data-testid="ticket-list"]')).toBeVisible();
    await expect(page.locator('[data-testid="create-ticket-btn"]')).toBeVisible();
  });

  test('should create new ticket', async ({ page }) => {
    await page.goto('/tickets');
    await page.click('[data-testid="create-ticket-btn"]');
    
    // Fill ticket form
    await page.fill('[data-testid="ticket-subject"]', 'Test Ticket Subject');
    await page.fill('[data-testid="ticket-description"]', 'This is a test ticket description with sufficient detail for testing purposes.');
    await page.selectOption('[data-testid="ticket-category"]', 'Software Support');
    await page.selectOption('[data-testid="ticket-priority"]', 'medium');
    
    await page.click('[data-testid="submit-ticket"]');
    
    // Should show success message and redirect
    await expect(page.locator('text=Ticket created successfully')).toBeVisible();
    await expect(page).toHaveURL(/\/tickets\/[a-f0-9-]+/);
  });

  test('should show validation errors for incomplete ticket', async ({ page }) => {
    await page.goto('/tickets');
    await page.click('[data-testid="create-ticket-btn"]');
    
    await page.click('[data-testid="submit-ticket"]');
    
    await expect(page.locator('text=Subject is required')).toBeVisible();
    await expect(page.locator('text=Description is required')).toBeVisible();
  });

  test('should filter tickets by status', async ({ page }) => {
    await page.goto('/tickets');
    
    // Apply status filter
    await page.selectOption('[data-testid="status-filter"]', 'open');
    
    // Check that only open tickets are displayed
    const tickets = page.locator('[data-testid="ticket-item"]');
    await expect(tickets.first()).toBeVisible();
    
    // Verify all visible tickets have 'open' status
    const statusBadges = page.locator('[data-testid="ticket-status"]');
    const count = await statusBadges.count();
    for (let i = 0; i < count; i++) {
      await expect(statusBadges.nth(i)).toHaveText('open');
    }
  });

  test('should search tickets', async ({ page }) => {
    await page.goto('/tickets');
    
    await page.fill('[data-testid="search-input"]', 'printer');
    await page.press('[data-testid="search-input"]', 'Enter');
    
    // Should show filtered results
    const tickets = page.locator('[data-testid="ticket-item"]');
    await expect(tickets.first()).toBeVisible();
    
    // Verify search results contain the search term
    const ticketTitles = page.locator('[data-testid="ticket-title"]');
    const count = await ticketTitles.count();
    for (let i = 0; i < count; i++) {
      const text = await ticketTitles.nth(i).textContent();
      expect(text?.toLowerCase()).toContain('printer');
    }
  });

  test('should view ticket details', async ({ page }) => {
    await page.goto('/tickets');
    
    // Click on first ticket
    await page.click('[data-testid="ticket-item"]:first-child');
    
    // Should navigate to ticket detail page
    await expect(page).toHaveURL(/\/tickets\/[a-f0-9-]+/);
    await expect(page.locator('[data-testid="ticket-details"]')).toBeVisible();
    await expect(page.locator('[data-testid="ticket-subject"]')).toBeVisible();
    await expect(page.locator('[data-testid="ticket-description"]')).toBeVisible();
    await expect(page.locator('[data-testid="ticket-status"]')).toBeVisible();
  });

  test('should update ticket status', async ({ page }) => {
    await page.goto('/tickets');
    await page.click('[data-testid="ticket-item"]:first-child');
    
    // Update status
    await page.selectOption('[data-testid="status-select"]', 'assigned');
    await page.click('[data-testid="update-status-btn"]');
    
    // Should show success message
    await expect(page.locator('text=Ticket updated successfully')).toBeVisible();
    await expect(page.locator('[data-testid="ticket-status"]')).toHaveText('assigned');
  });

  test('should add comment to ticket', async ({ page }) => {
    await page.goto('/tickets');
    await page.click('[data-testid="ticket-item"]:first-child');
    
    // Add comment
    await page.fill('[data-testid="comment-input"]', 'This is a test comment');
    await page.click('[data-testid="add-comment-btn"]');
    
    // Should show new comment
    await expect(page.locator('[data-testid="comment-list"]')).toContainText('This is a test comment');
  });

  test('should handle pagination', async ({ page }) => {
    await page.goto('/tickets');
    
    // Check if pagination exists (only if there are enough tickets)
    const nextButton = page.locator('[data-testid="next-page"]');
    if (await nextButton.isVisible()) {
      await nextButton.click();
      
      // Should navigate to next page
      await expect(page).toHaveURL(/page=2/);
      await expect(page.locator('[data-testid="ticket-list"]')).toBeVisible();
    }
  });
});