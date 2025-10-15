import { test, expect } from '@playwright/test';

test.describe('Email Integration', () => {
  test.beforeEach(async ({ page }) => {
    // Use admin authentication state
    await page.goto('/dashboard');
  });

  test('should display email integration status', async ({ page }) => {
    await page.goto('/admin/email-integration');
    
    await expect(page.locator('[data-testid="email-status"]')).toBeVisible();
    await expect(page.locator('[data-testid="imap-connection-status"]')).toBeVisible();
    await expect(page.locator('[data-testid="smtp-connection-status"]')).toBeVisible();
  });

  test('should show email processing statistics', async ({ page }) => {
    await page.goto('/admin/email-integration');
    
    await expect(page.locator('[data-testid="emails-processed"]')).toBeVisible();
    await expect(page.locator('[data-testid="tickets-created-from-email"]')).toBeVisible();
    await expect(page.locator('[data-testid="email-processing-errors"]')).toBeVisible();
  });

  test('should display recent email-to-ticket conversions', async ({ page }) => {
    await page.goto('/admin/email-integration');
    
    const emailTickets = page.locator('[data-testid="email-ticket-item"]');
    
    if (await emailTickets.count() > 0) {
      await expect(emailTickets.first()).toBeVisible();
      await expect(emailTickets.first().locator('[data-testid="email-subject"]')).toBeVisible();
      await expect(emailTickets.first().locator('[data-testid="ticket-id"]')).toBeVisible();
      await expect(emailTickets.first().locator('[data-testid="conversion-time"]')).toBeVisible();
    }
  });

  test('should test email connection', async ({ page }) => {
    await page.goto('/admin/email-integration');
    
    await page.click('[data-testid="test-email-connection"]');
    
    // Should show testing indicator
    await expect(page.locator('[data-testid="testing-connection"]')).toBeVisible();
    
    // Wait for test result
    await expect(page.locator('[data-testid="connection-test-result"]')).toBeVisible();
  });

  test('should configure email templates', async ({ page }) => {
    await page.goto('/admin/email-templates');
    
    await expect(page.locator('[data-testid="template-list"]')).toBeVisible();
    
    // Edit a template
    await page.click('[data-testid="edit-template"]:first-child');
    
    await expect(page.locator('[data-testid="template-editor"]')).toBeVisible();
    await expect(page.locator('[data-testid="template-subject"]')).toBeVisible();
    await expect(page.locator('[data-testid="template-body"]')).toBeVisible();
  });

  test('should preview email template', async ({ page }) => {
    await page.goto('/admin/email-templates');
    
    await page.click('[data-testid="edit-template"]:first-child');
    await page.click('[data-testid="preview-template"]');
    
    await expect(page.locator('[data-testid="template-preview"]')).toBeVisible();
    await expect(page.locator('[data-testid="preview-subject"]')).toBeVisible();
    await expect(page.locator('[data-testid="preview-body"]')).toBeVisible();
  });

  test('should send test email', async ({ page }) => {
    await page.goto('/admin/email-templates');
    
    await page.click('[data-testid="edit-template"]:first-child');
    await page.fill('[data-testid="test-email-recipient"]', 'test@powergrid.com');
    await page.click('[data-testid="send-test-email"]');
    
    await expect(page.locator('text=Test email sent successfully')).toBeVisible();
  });

  test('should show email processing logs', async ({ page }) => {
    await page.goto('/admin/email-logs');
    
    await expect(page.locator('[data-testid="email-log-list"]')).toBeVisible();
    
    const logEntries = page.locator('[data-testid="log-entry"]');
    if (await logEntries.count() > 0) {
      await expect(logEntries.first()).toBeVisible();
      await expect(logEntries.first().locator('[data-testid="log-timestamp"]')).toBeVisible();
      await expect(logEntries.first().locator('[data-testid="log-level"]')).toBeVisible();
      await expect(logEntries.first().locator('[data-testid="log-message"]')).toBeVisible();
    }
  });

  test('should filter email logs', async ({ page }) => {
    await page.goto('/admin/email-logs');
    
    // Filter by error level
    await page.selectOption('[data-testid="log-level-filter"]', 'error');
    
    // Should show only error logs
    const errorLogs = page.locator('[data-testid="log-entry"][data-level="error"]');
    if (await errorLogs.count() > 0) {
      await expect(errorLogs.first()).toBeVisible();
    }
  });

  test('should configure email routing rules', async ({ page }) => {
    await page.goto('/admin/email-routing');
    
    await expect(page.locator('[data-testid="routing-rules"]')).toBeVisible();
    
    // Add new routing rule
    await page.click('[data-testid="add-routing-rule"]');
    
    await page.fill('[data-testid="rule-name"]', 'Test Routing Rule');
    await page.fill('[data-testid="rule-pattern"]', 'urgent');
    await page.selectOption('[data-testid="rule-team"]', 'infrastructure-team');
    await page.selectOption('[data-testid="rule-priority"]', 'high');
    
    await page.click('[data-testid="save-routing-rule"]');
    
    await expect(page.locator('text=Routing rule saved successfully')).toBeVisible();
  });

  test('should show email delivery statistics', async ({ page }) => {
    await page.goto('/admin/email-delivery');
    
    await expect(page.locator('[data-testid="delivery-stats"]')).toBeVisible();
    await expect(page.locator('[data-testid="emails-sent"]')).toBeVisible();
    await expect(page.locator('[data-testid="delivery-success-rate"]')).toBeVisible();
    await expect(page.locator('[data-testid="bounce-rate"]')).toBeVisible();
  });

  test('should handle email processing errors gracefully', async ({ page }) => {
    await page.goto('/admin/email-integration');
    
    // Simulate email processing error
    await page.click('[data-testid="simulate-email-error"]');
    
    // Should show error handling
    await expect(page.locator('[data-testid="error-notification"]')).toBeVisible();
    await expect(page.locator('[data-testid="error-details"]')).toBeVisible();
  });

  test('should export email processing reports', async ({ page }) => {
    await page.goto('/admin/email-reports');
    
    await page.selectOption('[data-testid="report-period"]', '7days');
    
    const downloadPromise = page.waitForEvent('download');
    await page.click('[data-testid="export-report"]');
    const download = await downloadPromise;
    
    expect(download.suggestedFilename()).toMatch(/email-report.*\.csv/);
  });
});