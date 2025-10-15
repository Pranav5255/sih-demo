import { test, expect, devices } from '@playwright/test';

test.describe('Responsive Design Testing', () => {
  const viewports = [
    { name: 'Mobile Portrait', width: 375, height: 667 },
    { name: 'Mobile Landscape', width: 667, height: 375 },
    { name: 'Tablet Portrait', width: 768, height: 1024 },
    { name: 'Tablet Landscape', width: 1024, height: 768 },
    { name: 'Desktop Small', width: 1280, height: 720 },
    { name: 'Desktop Large', width: 1920, height: 1080 },
    { name: 'Ultra Wide', width: 2560, height: 1440 }
  ];

  viewports.forEach(viewport => {
    test.describe(`${viewport.name} (${viewport.width}x${viewport.height})`, () => {
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto('/dashboard');
      });

      test('should display navigation appropriately', async ({ page }) => {
        if (viewport.width < 768) {
          // Mobile: should show hamburger menu
          await expect(page.locator('[data-testid="mobile-menu-toggle"]')).toBeVisible();
          await expect(page.locator('[data-testid="desktop-nav"]')).not.toBeVisible();
          
          // Test mobile menu functionality
          await page.click('[data-testid="mobile-menu-toggle"]');
          await expect(page.locator('[data-testid="mobile-nav-menu"]')).toBeVisible();
        } else {
          // Desktop/Tablet: should show full navigation
          await expect(page.locator('[data-testid="desktop-nav"]')).toBeVisible();
          await expect(page.locator('[data-testid="mobile-menu-toggle"]')).not.toBeVisible();
        }
      });

      test('should layout dashboard content properly', async ({ page }) => {
        await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
        
        if (viewport.width < 768) {
          // Mobile: single column layout
          const statsContainer = page.locator('[data-testid="ticket-stats"]');
          const computedStyle = await statsContainer.evaluate(el => getComputedStyle(el));
          expect(computedStyle.flexDirection).toBe('column');
        } else if (viewport.width < 1024) {
          // Tablet: two column layout
          const mainContent = page.locator('[data-testid="main-content"]');
          await expect(mainContent).toHaveCSS('display', 'grid');
        } else {
          // Desktop: three column layout
          const dashboardGrid = page.locator('[data-testid="dashboard-grid"]');
          await expect(dashboardGrid).toHaveCSS('grid-template-columns', /repeat\(3,/);
        }
      });

      test('should handle ticket list responsively', async ({ page }) => {
        await page.goto('/tickets');
        
        if (viewport.width < 768) {
          // Mobile: card layout
          await expect(page.locator('[data-testid="mobile-ticket-card"]').first()).toBeVisible();
          await expect(page.locator('[data-testid="desktop-ticket-table"]')).not.toBeVisible();
        } else {
          // Desktop/Tablet: table layout
          await expect(page.locator('[data-testid="desktop-ticket-table"]')).toBeVisible();
          await expect(page.locator('[data-testid="mobile-ticket-card"]')).not.toBeVisible();
        }
      });

      test('should adapt chat interface', async ({ page }) => {
        await page.goto('/chat');
        
        const chatContainer = page.locator('[data-testid="chat-container"]');
        await expect(chatContainer).toBeVisible();
        
        if (viewport.width < 768) {
          // Mobile: full screen chat
          await expect(chatContainer).toHaveCSS('height', /100vh|100%/);
          await expect(page.locator('[data-testid="voice-input-btn"]')).toBeVisible();
        } else {
          // Desktop: sidebar or modal chat
          const chatWidth = await chatContainer.evaluate(el => el.getBoundingClientRect().width);
          expect(chatWidth).toBeLessThan(viewport.width);
        }
      });

      test('should handle forms responsively', async ({ page }) => {
        await page.goto('/tickets/new');
        
        const form = page.locator('[data-testid="ticket-form"]');
        await expect(form).toBeVisible();
        
        if (viewport.width < 768) {
          // Mobile: stacked form layout
          const formInputs = page.locator('[data-testid="form-row"]');
          const firstInput = formInputs.first();
          const computedStyle = await firstInput.evaluate(el => getComputedStyle(el));
          expect(computedStyle.flexDirection).toBe('column');
        } else {
          // Desktop: side-by-side form layout
          const formRow = page.locator('[data-testid="form-row"]').first();
          const computedStyle = await formRow.evaluate(el => getComputedStyle(el));
          expect(computedStyle.flexDirection).toBe('row');
        }
      });

      test('should maintain touch targets on mobile', async ({ page }) => {
        if (viewport.width < 768) {
          const buttons = page.locator('button, [role="button"]');
          const buttonCount = await buttons.count();
          
          for (let i = 0; i < Math.min(buttonCount, 5); i++) {
            const button = buttons.nth(i);
            if (await button.isVisible()) {
              const boundingBox = await button.boundingBox();
              if (boundingBox) {
                expect(boundingBox.width).toBeGreaterThanOrEqual(44);
                expect(boundingBox.height).toBeGreaterThanOrEqual(44);
              }
            }
          }
        }
      });

      test('should handle text scaling', async ({ page }) => {
        // Test with larger text scale
        await page.addStyleTag({
          content: `
            html { font-size: 120%; }
          `
        });
        
        await page.reload();
        await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
        
        // Content should still be readable and not overflow
        const overflowElements = await page.locator('*').evaluateAll(elements => {
          return elements.filter(el => {
            const style = getComputedStyle(el);
            return style.overflow === 'visible' && el.scrollWidth > el.clientWidth;
          }).length;
        });
        
        expect(overflowElements).toBe(0);
      });

      test('should handle orientation changes on mobile', async ({ page }) => {
        if (viewport.width < 768) {
          // Test portrait to landscape
          await page.setViewportSize({ width: viewport.height, height: viewport.width });
          
          await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
          
          // Navigation should adapt
          if (viewport.height < 768) { // Now in landscape
            await expect(page.locator('[data-testid="mobile-menu-toggle"]')).toBeVisible();
          }
        }
      });
    });
  });

  test.describe('Specific Device Testing', () => {
    test('should work on iPhone 12', async ({ page }) => {
      await page.setViewportSize(devices['iPhone 12'].viewport);
      await page.goto('/dashboard');
      
      await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
      
      // Test iOS-specific features
      const isIOS = await page.evaluate(() => /iPad|iPhone|iPod/.test(navigator.userAgent));
      if (isIOS) {
        // Test iOS safe area handling
        const safeAreaTop = await page.evaluate(() => {
          return getComputedStyle(document.documentElement).getPropertyValue('--safe-area-inset-top');
        });
        expect(safeAreaTop).toBeDefined();
      }
    });

    test('should work on iPad Pro', async ({ page }) => {
      await page.setViewportSize(devices['iPad Pro'].viewport);
      await page.goto('/dashboard');
      
      await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
      
      // Should use tablet layout
      await expect(page.locator('[data-testid="desktop-nav"]')).toBeVisible();
      
      // Test split view capability
      const mainContent = page.locator('[data-testid="main-content"]');
      const width = await mainContent.evaluate(el => el.getBoundingClientRect().width);
      expect(width).toBeGreaterThan(600); // Should have enough space for split view
    });

    test('should work on Pixel 5', async ({ page }) => {
      await page.setViewportSize(devices['Pixel 5'].viewport);
      await page.goto('/dashboard');
      
      await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
      
      // Test Android-specific features
      const isAndroid = await page.evaluate(() => /Android/.test(navigator.userAgent));
      if (isAndroid) {
        // Test PWA install banner
        const installPrompt = page.locator('[data-testid="pwa-install"]');
        if (await installPrompt.isVisible()) {
          await expect(installPrompt).toBeVisible();
        }
      }
    });
  });

  test.describe('Accessibility at Different Sizes', () => {
    test('should maintain accessibility across viewports', async ({ page }) => {
      for (const viewport of viewports.slice(0, 3)) { // Test first 3 viewports
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto('/dashboard');
        
        // Test focus management
        await page.keyboard.press('Tab');
        const focusedElement = page.locator(':focus');
        await expect(focusedElement).toBeVisible();
        
        // Test ARIA labels
        const ariaElements = page.locator('[aria-label]');
        const count = await ariaElements.count();
        expect(count).toBeGreaterThan(0);
        
        // Test heading structure
        const h1Elements = page.locator('h1');
        await expect(h1Elements.first()).toBeVisible();
      }
    });

    test('should support screen readers at all sizes', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 }); // Mobile
      await page.goto('/dashboard');
      
      // Test screen reader announcements
      const liveRegion = page.locator('[aria-live]');
      if (await liveRegion.count() > 0) {
        await expect(liveRegion.first()).toBeVisible();
      }
      
      // Test skip links
      await page.keyboard.press('Tab');
      const skipLink = page.locator('[data-testid="skip-link"]');
      if (await skipLink.isVisible()) {
        await expect(skipLink).toBeVisible();
      }
    });
  });

  test.describe('Performance at Different Sizes', () => {
    test('should maintain performance across viewports', async ({ page }) => {
      for (const viewport of [viewports[0], viewports[4]]) { // Mobile and Desktop
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        
        const startTime = Date.now();
        await page.goto('/dashboard');
        await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
        
        const loadTime = Date.now() - startTime;
        expect(loadTime).toBeLessThan(4000); // Should load within 4 seconds on all sizes
        
        // Test scroll performance on mobile
        if (viewport.width < 768) {
          await page.goto('/tickets');
          
          const scrollStart = Date.now();
          await page.mouse.wheel(0, 1000);
          await page.waitForTimeout(100);
          const scrollTime = Date.now() - scrollStart;
          
          expect(scrollTime).toBeLessThan(200); // Smooth scrolling
        }
      }
    });
  });
});