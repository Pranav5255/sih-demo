import { test, expect } from '@playwright/test';

test.describe('Chatbot Interface', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/dashboard');
  });

  test('should display chat interface', async ({ page }) => {
    await page.goto('/chat');
    
    await expect(page.locator('[data-testid="chat-container"]')).toBeVisible();
    await expect(page.locator('[data-testid="message-input"]')).toBeVisible();
    await expect(page.locator('[data-testid="send-button"]')).toBeVisible();
  });

  test('should send and receive messages', async ({ page }) => {
    await page.goto('/chat');
    
    const message = 'Hello, I need help with my printer';
    await page.fill('[data-testid="message-input"]', message);
    await page.click('[data-testid="send-button"]');
    
    // Should show user message
    await expect(page.locator('[data-testid="user-message"]').last()).toContainText(message);
    
    // Should receive bot response
    await expect(page.locator('[data-testid="bot-message"]').last()).toBeVisible();
  });

  test('should handle self-service scenarios', async ({ page }) => {
    await page.goto('/chat');
    
    // Test password reset scenario
    await page.fill('[data-testid="message-input"]', 'I forgot my password');
    await page.click('[data-testid="send-button"]');
    
    // Should provide self-service response
    await expect(page.locator('[data-testid="bot-message"]').last()).toContainText('password reset');
    await expect(page.locator('[data-testid="self-service-link"]')).toBeVisible();
  });

  test('should create ticket from conversation', async ({ page }) => {
    await page.goto('/chat');
    
    // Start conversation that should lead to ticket creation
    await page.fill('[data-testid="message-input"]', 'My computer is making strange noises');
    await page.click('[data-testid="send-button"]');
    
    // Bot should ask follow-up questions
    await expect(page.locator('[data-testid="bot-message"]').last()).toBeVisible();
    
    // Continue conversation
    await page.fill('[data-testid="message-input"]', 'It sounds like grinding and happens when I start it');
    await page.click('[data-testid="send-button"]');
    
    // Should offer to create ticket
    await expect(page.locator('[data-testid="create-ticket-offer"]')).toBeVisible();
    await page.click('[data-testid="create-ticket-btn"]');
    
    // Should redirect to ticket creation or show success
    await expect(page.locator('text=Ticket created')).toBeVisible();
  });

  test('should show typing indicator', async ({ page }) => {
    await page.goto('/chat');
    
    await page.fill('[data-testid="message-input"]', 'Test message');
    await page.click('[data-testid="send-button"]');
    
    // Should show typing indicator while bot is responding
    await expect(page.locator('[data-testid="typing-indicator"]')).toBeVisible();
  });

  test('should handle file uploads', async ({ page }) => {
    await page.goto('/chat');
    
    // Create a test file
    const fileContent = 'Test error log content';
    const fileName = 'error.log';
    
    // Upload file
    const fileInput = page.locator('[data-testid="file-input"]');
    await fileInput.setInputFiles({
      name: fileName,
      mimeType: 'text/plain',
      buffer: Buffer.from(fileContent)
    });
    
    // Should show file upload confirmation
    await expect(page.locator('[data-testid="uploaded-file"]')).toContainText(fileName);
  });

  test('should display conversation history', async ({ page }) => {
    await page.goto('/chat');
    
    // Send multiple messages
    const messages = ['First message', 'Second message', 'Third message'];
    
    for (const message of messages) {
      await page.fill('[data-testid="message-input"]', message);
      await page.click('[data-testid="send-button"]');
      await page.waitForTimeout(1000); // Wait for response
    }
    
    // Should display all messages in order
    const userMessages = page.locator('[data-testid="user-message"]');
    const count = await userMessages.count();
    
    for (let i = 0; i < messages.length; i++) {
      await expect(userMessages.nth(i)).toContainText(messages[i]);
    }
  });

  test('should export conversation', async ({ page }) => {
    await page.goto('/chat');
    
    // Send a message to have some conversation history
    await page.fill('[data-testid="message-input"]', 'Test message for export');
    await page.click('[data-testid="send-button"]');
    
    // Wait for response
    await expect(page.locator('[data-testid="bot-message"]').last()).toBeVisible();
    
    // Export conversation
    const downloadPromise = page.waitForEvent('download');
    await page.click('[data-testid="export-conversation"]');
    const download = await downloadPromise;
    
    // Verify download
    expect(download.suggestedFilename()).toMatch(/conversation.*\.(pdf|txt)/);
  });

  test('should handle voice input on mobile', async ({ page }) => {
    // Set mobile viewport
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/chat');
    
    // Voice input button should be visible on mobile
    await expect(page.locator('[data-testid="voice-input-btn"]')).toBeVisible();
    
    // Click voice input (will be mocked in test environment)
    await page.click('[data-testid="voice-input-btn"]');
    
    // Should show voice recording indicator
    await expect(page.locator('[data-testid="voice-recording"]')).toBeVisible();
  });

  test('should clear conversation', async ({ page }) => {
    await page.goto('/chat');
    
    // Send a message
    await page.fill('[data-testid="message-input"]', 'Test message');
    await page.click('[data-testid="send-button"]');
    
    // Clear conversation
    await page.click('[data-testid="clear-conversation"]');
    
    // Confirm clear
    await page.click('[data-testid="confirm-clear"]');
    
    // Should have empty conversation
    await expect(page.locator('[data-testid="user-message"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="bot-message"]')).toHaveCount(0);
  });
});