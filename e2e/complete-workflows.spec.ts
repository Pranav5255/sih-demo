import { test, expect } from '@playwright/test';

test.describe('Complete User Workflows', () => {
  test.describe('Ticket Creation to Resolution Workflow', () => {
    test('should complete full ticket lifecycle from creation to resolution', async ({ page }) => {
      // Step 1: Navigate to dashboard
      await page.goto('/dashboard');
      await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();

      // Step 2: Create new ticket
      await page.click('[data-testid="create-ticket-quick"]');
      
      await page.fill('[data-testid="ticket-subject"]', 'Printer not working in office 301');
      await page.fill('[data-testid="ticket-description"]', 'The HP LaserJet printer in office 301 is showing error code E3 and not printing any documents. This is affecting multiple employees.');
      await page.selectOption('[data-testid="ticket-category"]', 'Hardware Issues');
      await page.selectOption('[data-testid="ticket-priority"]', 'medium');
      
      await page.click('[data-testid="submit-ticket"]');
      
      // Verify ticket creation
      await expect(page.locator('text=Ticket created successfully')).toBeVisible();
      const ticketUrl = page.url();
      const ticketId = ticketUrl.match(/\/tickets\/([a-f0-9-]+)/)?.[1];
      expect(ticketId).toBeTruthy();

      // Step 3: Verify ticket appears in dashboard
      await page.goto('/dashboard');
      await expect(page.locator('[data-testid="recent-tickets"]')).toContainText('Printer not working');

      // Step 4: Navigate to ticket list and verify ticket
      await page.goto('/tickets');
      await expect(page.locator('[data-testid="ticket-list"]')).toContainText('Printer not working');

      // Step 5: Open ticket details
      await page.click(`[data-testid="ticket-${ticketId}"]`);
      await expect(page.locator('[data-testid="ticket-subject"]')).toContainText('Printer not working');
      await expect(page.locator('[data-testid="ticket-status"]')).toContainText('open');

      // Step 6: Add comment as user
      await page.fill('[data-testid="comment-input"]', 'I tried turning it off and on again, but the error persists.');
      await page.click('[data-testid="add-comment-btn"]');
      await expect(page.locator('[data-testid="comment-list"]')).toContainText('tried turning it off');

      // Step 7: Simulate assignment (would normally be done by admin/team member)
      await page.selectOption('[data-testid="status-select"]', 'assigned');
      await page.selectOption('[data-testid="team-select"]', 'infrastructure-team');
      await page.click('[data-testid="update-ticket-btn"]');
      
      await expect(page.locator('[data-testid="ticket-status"]')).toContainText('assigned');

      // Step 8: Add resolution comment
      await page.fill('[data-testid="comment-input"]', 'Replaced toner cartridge and cleared paper jam. Printer is now working normally.');
      await page.click('[data-testid="add-comment-btn"]');

      // Step 9: Resolve ticket
      await page.selectOption('[data-testid="status-select"]', 'resolved');
      await page.click('[data-testid="update-ticket-btn"]');
      
      await expect(page.locator('[data-testid="ticket-status"]')).toContainText('resolved');
      await expect(page.locator('text=Ticket updated successfully')).toBeVisible();

      // Step 10: Verify resolution appears in dashboard
      await page.goto('/dashboard');
      await expect(page.locator('[data-testid="resolved-tickets"]')).toContainText('1');
    });

    test('should handle urgent ticket escalation workflow', async ({ page }) => {
      // Create urgent ticket
      await page.goto('/tickets/new');
      
      await page.fill('[data-testid="ticket-subject"]', 'URGENT: Server down - production affected');
      await page.fill('[data-testid="ticket-description"]', 'Main production server is completely down. All users cannot access the system. This is a critical business impact.');
      await page.selectOption('[data-testid="ticket-category"]', 'Network Connectivity');
      await page.selectOption('[data-testid="ticket-priority"]', 'critical');
      
      await page.click('[data-testid="submit-ticket"]');
      
      // Verify urgent ticket handling
      await expect(page.locator('[data-testid="priority-badge"]')).toHaveClass(/critical/);
      await expect(page.locator('[data-testid="escalation-notice"]')).toBeVisible();
      
      // Should auto-assign to appropriate team
      await expect(page.locator('[data-testid="assigned-team"]')).toContainText('Network');
    });
  });

  test.describe('Chatbot to Ticket Workflow', () => {
    test('should complete chatbot interaction leading to ticket creation', async ({ page }) => {
      // Step 1: Start chat
      await page.goto('/chat');
      await expect(page.locator('[data-testid="chat-container"]')).toBeVisible();

      // Step 2: Initial user message
      await page.fill('[data-testid="message-input"]', 'Hi, I need help with my computer');
      await page.click('[data-testid="send-button"]');
      
      await expect(page.locator('[data-testid="user-message"]').last()).toContainText('need help with my computer');
      await expect(page.locator('[data-testid="bot-message"]').last()).toBeVisible();

      // Step 3: Provide more details
      await page.fill('[data-testid="message-input"]', 'My laptop screen keeps flickering and sometimes goes black');
      await page.click('[data-testid="send-button"]');
      
      await expect(page.locator('[data-testid="bot-message"]').last()).toBeVisible();

      // Step 4: Bot should ask follow-up questions
      await page.fill('[data-testid="message-input"]', 'It happens randomly, about 5-6 times per day');
      await page.click('[data-testid="send-button"]');

      // Step 5: Bot should offer to create ticket
      await expect(page.locator('[data-testid="create-ticket-offer"]')).toBeVisible();
      await page.click('[data-testid="create-ticket-btn"]');

      // Step 6: Verify ticket creation from chat
      await expect(page.locator('text=Ticket created from conversation')).toBeVisible();
      
      // Step 7: Navigate to created ticket
      await page.click('[data-testid="view-ticket-btn"]');
      
      // Verify ticket contains conversation context
      await expect(page.locator('[data-testid="ticket-description"]')).toContainText('screen keeps flickering');
      await expect(page.locator('[data-testid="ticket-category"]')).toContainText('Hardware');
    });

    test('should handle self-service resolution without ticket creation', async ({ page }) => {
      await page.goto('/chat');
      
      // User asks about password reset
      await page.fill('[data-testid="message-input"]', 'I forgot my password and cannot login');
      await page.click('[data-testid="send-button"]');
      
      // Bot should provide self-service solution
      await expect(page.locator('[data-testid="bot-message"]').last()).toContainText('password reset');
      await expect(page.locator('[data-testid="self-service-link"]')).toBeVisible();
      
      // User follows self-service link
      await page.click('[data-testid="self-service-link"]');
      
      // Should show password reset instructions
      await expect(page.locator('[data-testid="password-reset-instructions"]')).toBeVisible();
      
      // User confirms resolution
      await page.goBack();
      await page.fill('[data-testid="message-input"]', 'Thanks, that worked!');
      await page.click('[data-testid="send-button"]');
      
      // Bot should mark as resolved without creating ticket
      await expect(page.locator('[data-testid="bot-message"]').last()).toContainText('glad I could help');
      await expect(page.locator('[data-testid="conversation-resolved"]')).toBeVisible();
    });
  });

  test.describe('Email to Ticket Workflow', () => {
    test('should simulate email-to-ticket conversion workflow', async ({ page, context }) => {
      // Navigate to admin email integration page
      await page.goto('/admin/email-integration');
      
      // Simulate incoming email processing
      await page.click('[data-testid="simulate-email-processing"]');
      
      // Fill email simulation form
      await page.fill('[data-testid="email-from"]', 'employee@powergrid.com');
      await page.fill('[data-testid="email-subject"]', 'VPN Connection Issues');
      await page.fill('[data-testid="email-body"]', 'I cannot connect to the VPN from home. Getting error "Connection timeout". Please help.');
      
      await page.click('[data-testid="process-email"]');
      
      // Verify email processing
      await expect(page.locator('text=Email processed successfully')).toBeVisible();
      await expect(page.locator('[data-testid="ticket-created-notification"]')).toBeVisible();
      
      // Navigate to tickets to verify creation
      await page.goto('/tickets');
      await expect(page.locator('[data-testid="ticket-list"]')).toContainText('VPN Connection Issues');
      
      // Verify ticket details
      await page.click('[data-testid="ticket-item"]:has-text("VPN Connection Issues")');
      await expect(page.locator('[data-testid="ticket-source"]')).toContainText('email');
      await expect(page.locator('[data-testid="ticket-description"]')).toContainText('Connection timeout');
      
      // Verify auto-classification
      await expect(page.locator('[data-testid="ticket-category"]')).toContainText('Network');
      await expect(page.locator('[data-testid="assigned-team"]')).toContainText('Network');
    });
  });

  test.describe('Multi-System Synchronization Workflow', () => {
    test('should verify ticket synchronization across systems', async ({ page }) => {
      // Create ticket in unified system
      await page.goto('/tickets/new');
      
      await page.fill('[data-testid="ticket-subject"]', 'Software installation request');
      await page.fill('[data-testid="ticket-description"]', 'Need Adobe Photoshop installed on workstation WS-301');
      await page.selectOption('[data-testid="ticket-category"]', 'Software Support');
      
      await page.click('[data-testid="submit-ticket"]');
      
      const ticketId = page.url().match(/\/tickets\/([a-f0-9-]+)/)?.[1];
      
      // Verify sync status
      await expect(page.locator('[data-testid="sync-status"]')).toBeVisible();
      await expect(page.locator('[data-testid="glpi-sync-status"]')).toContainText('synced');
      await expect(page.locator('[data-testid="solman-sync-status"]')).toContainText('synced');
      
      // Simulate external system update
      await page.goto('/admin/sync-simulation');
      await page.fill('[data-testid="external-ticket-id"]', ticketId!);
      await page.selectOption('[data-testid="external-system"]', 'glpi');
      await page.selectOption('[data-testid="new-status"]', 'assigned');
      await page.click('[data-testid="simulate-external-update"]');
      
      // Verify sync back to unified system
      await page.goto(`/tickets/${ticketId}`);
      await expect(page.locator('[data-testid="ticket-status"]')).toContainText('assigned');
      await expect(page.locator('[data-testid="sync-timestamp"]')).toBeVisible();
    });
  });

  test.describe('Real-time Collaboration Workflow', () => {
    test('should handle real-time updates between multiple users', async ({ page, context }) => {
      const ticketId = 'test-ticket-123'; // Assume existing ticket
      
      // Open ticket in first tab
      await page.goto(`/tickets/${ticketId}`);
      
      // Open second tab as different user
      const secondPage = await context.newPage();
      await secondPage.goto(`/tickets/${ticketId}`);
      
      // First user adds comment
      await page.fill('[data-testid="comment-input"]', 'Working on this issue now');
      await page.click('[data-testid="add-comment-btn"]');
      
      // Second user should see real-time update
      await expect(secondPage.locator('[data-testid="comment-list"]')).toContainText('Working on this issue now');
      
      // Second user updates status
      await secondPage.selectOption('[data-testid="status-select"]', 'resolved');
      await secondPage.click('[data-testid="update-status-btn"]');
      
      // First user should see real-time status update
      await expect(page.locator('[data-testid="ticket-status"]')).toContainText('resolved');
      
      await secondPage.close();
    });
  });

  test.describe('Mobile User Journey', () => {
    test('should complete mobile ticket creation and management', async ({ page }) => {
      // Set mobile viewport
      await page.setViewportSize({ width: 375, height: 667 });
      
      await page.goto('/dashboard');
      
      // Mobile navigation
      await page.click('[data-testid="mobile-menu-toggle"]');
      await page.click('[data-testid="mobile-nav-tickets"]');
      
      // Create ticket on mobile
      await page.click('[data-testid="mobile-create-ticket"]');
      
      await page.fill('[data-testid="ticket-subject"]', 'Mobile app not working');
      await page.fill('[data-testid="ticket-description"]', 'The mobile app crashes when I try to access reports');
      
      // Use mobile-optimized selectors
      await page.tap('[data-testid="category-dropdown"]');
      await page.tap('[data-testid="category-software"]');
      
      await page.tap('[data-testid="submit-ticket"]');
      
      // Verify mobile success flow
      await expect(page.locator('[data-testid="mobile-success-message"]')).toBeVisible();
      
      // Test mobile ticket list
      await page.goto('/tickets');
      await expect(page.locator('[data-testid="mobile-ticket-card"]').first()).toBeVisible();
      
      // Test mobile ticket details
      await page.tap('[data-testid="mobile-ticket-card"]');
      await expect(page.locator('[data-testid="mobile-ticket-details"]')).toBeVisible();
    });
  });

  test.describe('Accessibility and Performance', () => {
    test('should meet accessibility standards', async ({ page }) => {
      await page.goto('/dashboard');
      
      // Test keyboard navigation
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      
      // Verify focus management
      const focusedElement = await page.locator(':focus');
      await expect(focusedElement).toBeVisible();
      
      // Test screen reader compatibility
      await expect(page.locator('[aria-label]').first()).toHaveAttribute('aria-label');
      await expect(page.locator('h1')).toBeVisible(); // Proper heading structure
    });

    test('should load pages within performance thresholds', async ({ page }) => {
      const startTime = Date.now();
      
      await page.goto('/dashboard');
      await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
      
      const loadTime = Date.now() - startTime;
      expect(loadTime).toBeLessThan(3000); // Should load within 3 seconds
      
      // Test navigation performance
      const navStart = Date.now();
      await page.click('[data-testid="nav-tickets"]');
      await expect(page.locator('[data-testid="ticket-list"]')).toBeVisible();
      
      const navTime = Date.now() - navStart;
      expect(navTime).toBeLessThan(2000); // Navigation should be under 2 seconds
    });
  });
});