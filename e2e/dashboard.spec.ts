import { test, expect } from '@playwright/test';

test.describe('Dashboard Functionality', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/dashboard');
  });

  test('should display dashboard overview', async ({ page }) => {
    await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
    await expect(page.locator('[data-testid="ticket-stats"]')).toBeVisible();
    await expect(page.locator('[data-testid="recent-tickets"]')).toBeVisible();
  });

  test('should show ticket statistics', async ({ page }) => {
    // Check for key metrics
    await expect(page.locator('[data-testid="total-tickets"]')).toBeVisible();
    await expect(page.locator('[data-testid="open-tickets"]')).toBeVisible();
    await expect(page.locator('[data-testid="assigned-tickets"]')).toBeVisible();
    await expect(page.locator('[data-testid="resolved-tickets"]')).toBeVisible();
    
    // Verify numbers are displayed
    const totalTickets = await page.locator('[data-testid="total-tickets"] .metric-value').textContent();
    expect(totalTickets).toMatch(/^\d+$/);
  });

  test('should display recent tickets', async ({ page }) => {
    const recentTickets = page.locator('[data-testid="recent-ticket-item"]');
    
    if (await recentTickets.count() > 0) {
      await expect(recentTickets.first()).toBeVisible();
      await expect(recentTickets.first().locator('[data-testid="ticket-title"]')).toBeVisible();
      await expect(recentTickets.first().locator('[data-testid="ticket-status"]')).toBeVisible();
    }
  });

  test('should navigate to tickets from dashboard', async ({ page }) => {
    await page.click('[data-testid="view-all-tickets"]');
    await expect(page).toHaveURL('/tickets');
  });

  test('should navigate to chat from dashboard', async ({ page }) => {
    await page.click('[data-testid="start-chat"]');
    await expect(page).toHaveURL('/chat');
  });

  test('should show user profile information', async ({ page }) => {
    await page.click('[data-testid="user-menu"]');
    
    await expect(page.locator('[data-testid="user-email"]')).toContainText('test@powergrid.com');
    await expect(page.locator('[data-testid="user-role"]')).toBeVisible();
  });

  test('should display notifications', async ({ page }) => {
    await page.click('[data-testid="notifications-bell"]');
    
    await expect(page.locator('[data-testid="notifications-panel"]')).toBeVisible();
    
    // Check if there are notifications
    const notifications = page.locator('[data-testid="notification-item"]');
    if (await notifications.count() > 0) {
      await expect(notifications.first()).toBeVisible();
    } else {
      await expect(page.locator('[data-testid="no-notifications"]')).toBeVisible();
    }
  });

  test('should show team workload (for managers)', async ({ page }) => {
    // This test assumes the user has manager role
    const teamWorkload = page.locator('[data-testid="team-workload"]');
    
    if (await teamWorkload.isVisible()) {
      await expect(teamWorkload).toBeVisible();
      await expect(page.locator('[data-testid="team-member"]').first()).toBeVisible();
    }
  });

  test('should display priority tickets widget', async ({ page }) => {
    await expect(page.locator('[data-testid="priority-tickets"]')).toBeVisible();
    
    const highPriorityTickets = page.locator('[data-testid="high-priority-ticket"]');
    if (await highPriorityTickets.count() > 0) {
      await expect(highPriorityTickets.first()).toBeVisible();
      await expect(highPriorityTickets.first()).toHaveClass(/priority-high/);
    }
  });

  test('should refresh dashboard data', async ({ page }) => {
    const initialTicketCount = await page.locator('[data-testid="total-tickets"] .metric-value').textContent();
    
    await page.click('[data-testid="refresh-dashboard"]');
    
    // Should show loading indicator
    await expect(page.locator('[data-testid="loading-indicator"]')).toBeVisible();
    
    // Wait for refresh to complete
    await expect(page.locator('[data-testid="loading-indicator"]')).not.toBeVisible();
    
    // Data should be refreshed (might be the same values)
    await expect(page.locator('[data-testid="total-tickets"] .metric-value')).toBeVisible();
  });

  test('should handle responsive design on mobile', async ({ page }) => {
    // Set mobile viewport
    await page.setViewportSize({ width: 375, height: 667 });
    
    // Dashboard should adapt to mobile layout
    await expect(page.locator('[data-testid="mobile-menu-toggle"]')).toBeVisible();
    await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
    
    // Stats should stack vertically on mobile
    const statsContainer = page.locator('[data-testid="ticket-stats"]');
    await expect(statsContainer).toHaveCSS('flex-direction', 'column');
  });

  test('should show quick actions', async ({ page }) => {
    await expect(page.locator('[data-testid="quick-actions"]')).toBeVisible();
    await expect(page.locator('[data-testid="create-ticket-quick"]')).toBeVisible();
    await expect(page.locator('[data-testid="start-chat-quick"]')).toBeVisible();
  });

  test('should display system health status', async ({ page }) => {
    const healthStatus = page.locator('[data-testid="system-health"]');
    
    if (await healthStatus.isVisible()) {
      await expect(healthStatus).toBeVisible();
      
      // Should show status indicators
      await expect(page.locator('[data-testid="database-status"]')).toBeVisible();
      await expect(page.locator('[data-testid="email-status"]')).toBeVisible();
      await expect(page.locator('[data-testid="ai-service-status"]')).toBeVisible();
    }
  });
});