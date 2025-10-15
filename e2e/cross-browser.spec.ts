import { test, expect, devices } from '@playwright/test';

test.describe('Cross-Browser Compatibility', () => {
  test.describe('Core Functionality Across Browsers', () => {
    test('should work consistently across all browsers', async ({ page, browserName }) => {
      await page.goto('/dashboard');
      
      // Test basic navigation
      await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
      
      // Test ticket creation
      await page.click('[data-testid="create-ticket-quick"]');
      await page.fill('[data-testid="ticket-subject"]', `Cross-browser test ticket - ${browserName}`);
      await page.fill('[data-testid="ticket-description"]', 'Testing cross-browser compatibility');
      await page.selectOption('[data-testid="ticket-category"]', 'Software Support');
      
      await page.click('[data-testid="submit-ticket"]');
      await expect(page.locator('text=Ticket created successfully')).toBeVisible();
      
      // Test chat functionality
      await page.goto('/chat');
      await page.fill('[data-testid="message-input"]', 'Test message for cross-browser compatibility');
      await page.click('[data-testid="send-button"]');
      
      await expect(page.locator('[data-testid="user-message"]').last()).toContainText('cross-browser compatibility');
      await expect(page.locator('[data-testid="bot-message"]').last()).toBeVisible();
    });

    test('should handle JavaScript features consistently', async ({ page, browserName }) => {
      await page.goto('/dashboard');
      
      // Test WebSocket connections (real-time updates)
      await page.evaluate(() => {
        window.testWebSocket = new WebSocket('ws://localhost:3001');
      });
      
      // Test local storage
      await page.evaluate(() => {
        localStorage.setItem('test-key', 'test-value');
      });
      
      const storedValue = await page.evaluate(() => localStorage.getItem('test-key'));
      expect(storedValue).toBe('test-value');
      
      // Test modern JavaScript features
      await page.evaluate(() => {
        // Test async/await
        const testAsync = async () => {
          return Promise.resolve('async-test');
        };
        
        // Test arrow functions
        const testArrow = () => 'arrow-test';
        
        // Test destructuring
        const { location } = window;
        
        return { testAsync: testAsync(), testArrow: testArrow(), hasLocation: !!location };
      });
    });

    test('should handle CSS features consistently', async ({ page, browserName }) => {
      await page.goto('/dashboard');
      
      // Test CSS Grid
      const gridSupport = await page.evaluate(() => {
        const testEl = document.createElement('div');
        testEl.style.display = 'grid';
        return testEl.style.display === 'grid';
      });
      expect(gridSupport).toBe(true);
      
      // Test Flexbox
      const flexSupport = await page.evaluate(() => {
        const testEl = document.createElement('div');
        testEl.style.display = 'flex';
        return testEl.style.display === 'flex';
      });
      expect(flexSupport).toBe(true);
      
      // Test CSS Custom Properties
      const customPropsSupport = await page.evaluate(() => {
        return CSS.supports('color', 'var(--test-color)');
      });
      expect(customPropsSupport).toBe(true);
    });
  });

  test.describe('Browser-Specific Features', () => {
    test('should handle file uploads in all browsers', async ({ page, browserName }) => {
      await page.goto('/chat');
      
      const fileInput = page.locator('[data-testid="file-input"]');
      
      if (await fileInput.isVisible()) {
        await fileInput.setInputFiles({
          name: `test-file-${browserName}.txt`,
          mimeType: 'text/plain',
          buffer: Buffer.from('Test file content for ' + browserName)
        });
        
        await expect(page.locator('[data-testid="uploaded-file"]')).toContainText(`test-file-${browserName}.txt`);
      }
    });

    test('should handle notifications consistently', async ({ page, browserName }) => {
      await page.goto('/dashboard');
      
      // Test browser notifications (if supported)
      const notificationSupport = await page.evaluate(() => {
        return 'Notification' in window;
      });
      
      if (notificationSupport) {
        await page.evaluate(() => {
          if (Notification.permission === 'default') {
            return Notification.requestPermission();
          }
        });
      }
      
      // Test in-app notifications
      await page.click('[data-testid="notifications-bell"]');
      await expect(page.locator('[data-testid="notifications-panel"]')).toBeVisible();
    });

    test('should handle clipboard operations', async ({ page, browserName }) => {
      await page.goto('/tickets');
      
      // Test copy functionality (if available)
      const clipboardSupport = await page.evaluate(() => {
        return navigator.clipboard && typeof navigator.clipboard.writeText === 'function';
      });
      
      if (clipboardSupport) {
        const copyButton = page.locator('[data-testid="copy-ticket-id"]').first();
        if (await copyButton.isVisible()) {
          await copyButton.click();
          await expect(page.locator('text=Copied to clipboard')).toBeVisible();
        }
      }
    });
  });

  test.describe('Performance Across Browsers', () => {
    test('should meet performance thresholds in all browsers', async ({ page, browserName }) => {
      const startTime = Date.now();
      
      await page.goto('/dashboard');
      await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
      
      const loadTime = Date.now() - startTime;
      
      // Allow slightly more time for Safari/WebKit
      const maxLoadTime = browserName === 'webkit' ? 4000 : 3000;
      expect(loadTime).toBeLessThan(maxLoadTime);
      
      // Test JavaScript execution performance
      const jsPerformance = await page.evaluate(() => {
        const start = performance.now();
        
        // Simulate some JavaScript work
        for (let i = 0; i < 10000; i++) {
          Math.random();
        }
        
        return performance.now() - start;
      });
      
      expect(jsPerformance).toBeLessThan(100); // Should complete in under 100ms
    });
  });

  test.describe('Error Handling Across Browsers', () => {
    test('should handle network errors consistently', async ({ page, browserName }) => {
      // Simulate network failure
      await page.route('**/api/**', route => route.abort());
      
      await page.goto('/tickets');
      
      // Should show error message
      await expect(page.locator('[data-testid="error-message"]')).toBeVisible();
      await expect(page.locator('[data-testid="retry-button"]')).toBeVisible();
      
      // Test retry functionality
      await page.unroute('**/api/**');
      await page.click('[data-testid="retry-button"]');
      
      await expect(page.locator('[data-testid="ticket-list"]')).toBeVisible();
    });

    test('should handle JavaScript errors gracefully', async ({ page, browserName }) => {
      await page.goto('/dashboard');
      
      // Inject a JavaScript error
      await page.evaluate(() => {
        window.addEventListener('error', (e) => {
          window.testErrorHandled = true;
        });
        
        // Trigger an error
        setTimeout(() => {
          throw new Error('Test error for ' + navigator.userAgent);
        }, 100);
      });
      
      await page.waitForTimeout(200);
      
      // App should still be functional
      await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
      
      const errorHandled = await page.evaluate(() => window.testErrorHandled);
      expect(errorHandled).toBe(true);
    });
  });
});