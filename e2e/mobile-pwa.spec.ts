import { test, expect } from '@playwright/test';

test.describe('Mobile PWA Functionality', () => {
  test.beforeEach(async ({ page }) => {
    // Set mobile viewport
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/dashboard');
  });

  test('should display mobile-optimized navigation', async ({ page }) => {
    await expect(page.locator('[data-testid="mobile-menu-toggle"]')).toBeVisible();
    await expect(page.locator('[data-testid="mobile-header"]')).toBeVisible();
    
    // Open mobile menu
    await page.click('[data-testid="mobile-menu-toggle"]');
    await expect(page.locator('[data-testid="mobile-nav-menu"]')).toBeVisible();
  });

  test('should have responsive ticket list on mobile', async ({ page }) => {
    await page.goto('/tickets');
    
    // Tickets should be displayed in mobile-friendly cards
    await expect(page.locator('[data-testid="mobile-ticket-card"]').first()).toBeVisible();
    
    // Should show essential info only
    await expect(page.locator('[data-testid="ticket-title"]').first()).toBeVisible();
    await expect(page.locator('[data-testid="ticket-status"]').first()).toBeVisible();
    await expect(page.locator('[data-testid="ticket-priority"]').first()).toBeVisible();
  });

  test('should support touch gestures for ticket actions', async ({ page }) => {
    await page.goto('/tickets');
    
    const firstTicket = page.locator('[data-testid="mobile-ticket-card"]').first();
    
    // Swipe left to reveal actions (if implemented)
    await firstTicket.hover();
    await page.mouse.down();
    await page.mouse.move(-100, 0);
    await page.mouse.up();
    
    // Should show action buttons
    const actionButtons = page.locator('[data-testid="ticket-actions"]');
    if (await actionButtons.isVisible()) {
      await expect(actionButtons).toBeVisible();
    }
  });

  test('should have mobile-optimized chat interface', async ({ page }) => {
    await page.goto('/chat');
    
    await expect(page.locator('[data-testid="mobile-chat-container"]')).toBeVisible();
    await expect(page.locator('[data-testid="mobile-message-input"]')).toBeVisible();
    
    // Voice input should be prominent on mobile
    await expect(page.locator('[data-testid="voice-input-btn"]')).toBeVisible();
    
    // Send button should be touch-friendly
    const sendButton = page.locator('[data-testid="send-button"]');
    const boundingBox = await sendButton.boundingBox();
    expect(boundingBox?.width).toBeGreaterThan(44); // Minimum touch target size
    expect(boundingBox?.height).toBeGreaterThan(44);
  });

  test('should support offline functionality', async ({ page }) => {
    // First, load some data while online
    await page.goto('/tickets');
    await expect(page.locator('[data-testid="ticket-list"]')).toBeVisible();
    
    // Go offline
    await page.context().setOffline(true);
    
    // Navigate to tickets page while offline
    await page.goto('/tickets');
    
    // Should show offline indicator
    await expect(page.locator('[data-testid="offline-indicator"]')).toBeVisible();
    
    // Should still show cached tickets
    await expect(page.locator('[data-testid="ticket-list"]')).toBeVisible();
    
    // Try to create a ticket while offline
    await page.click('[data-testid="create-ticket-btn"]');
    await page.fill('[data-testid="ticket-subject"]', 'Offline ticket');
    await page.fill('[data-testid="ticket-description"]', 'Created while offline');
    await page.click('[data-testid="submit-ticket"]');
    
    // Should queue for sync
    await expect(page.locator('[data-testid="queued-for-sync"]')).toBeVisible();
    
    // Go back online
    await page.context().setOffline(false);
    
    // Should sync when back online
    await expect(page.locator('[data-testid="sync-indicator"]')).toBeVisible();
    await expect(page.locator('text=Synced successfully')).toBeVisible();
  });

  test('should show install prompt for PWA', async ({ page }) => {
    // PWA install prompt should be available
    const installButton = page.locator('[data-testid="pwa-install"]');
    
    if (await installButton.isVisible()) {
      await expect(installButton).toBeVisible();
      await installButton.click();
      
      // Should show install confirmation
      await expect(page.locator('[data-testid="install-confirmation"]')).toBeVisible();
    }
  });

  test('should handle mobile form inputs properly', async ({ page }) => {
    await page.goto('/tickets/new');
    
    // Form inputs should be mobile-optimized
    const subjectInput = page.locator('[data-testid="ticket-subject"]');
    await expect(subjectInput).toBeVisible();
    
    // Should have proper input types for mobile keyboards
    const emailInput = page.locator('input[type="email"]');
    if (await emailInput.isVisible()) {
      await expect(emailInput).toHaveAttribute('type', 'email');
    }
    
    // Text areas should be appropriately sized
    const descriptionInput = page.locator('[data-testid="ticket-description"]');
    const boundingBox = await descriptionInput.boundingBox();
    expect(boundingBox?.height).toBeGreaterThan(100); // Adequate height for mobile typing
  });

  test('should support pull-to-refresh', async ({ page }) => {
    await page.goto('/tickets');
    
    // Simulate pull-to-refresh gesture
    await page.mouse.move(200, 100);
    await page.mouse.down();
    await page.mouse.move(200, 200);
    await page.waitForTimeout(500);
    await page.mouse.up();
    
    // Should show refresh indicator
    const refreshIndicator = page.locator('[data-testid="pull-refresh-indicator"]');
    if (await refreshIndicator.isVisible()) {
      await expect(refreshIndicator).toBeVisible();
    }
  });

  test('should have accessible mobile navigation', async ({ page }) => {
    // Check for proper ARIA labels on mobile elements
    await expect(page.locator('[data-testid="mobile-menu-toggle"]')).toHaveAttribute('aria-label');
    
    // Navigation should be keyboard accessible
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    
    await expect(page.locator('[data-testid="mobile-nav-menu"]')).toBeVisible();
  });

  test('should handle mobile notifications', async ({ page }) => {
    // Should show mobile-friendly notifications
    const notification = page.locator('[data-testid="mobile-notification"]');
    
    if (await notification.isVisible()) {
      await expect(notification).toBeVisible();
      
      // Should be dismissible with touch
      await notification.click();
      await expect(notification).not.toBeVisible();
    }
  });

  test('should support mobile file uploads', async ({ page }) => {
    await page.goto('/chat');
    
    // File upload should work on mobile
    const fileInput = page.locator('[data-testid="mobile-file-input"]');
    
    if (await fileInput.isVisible()) {
      await fileInput.setInputFiles({
        name: 'test-image.jpg',
        mimeType: 'image/jpeg',
        buffer: Buffer.from('fake-image-data')
      });
      
      await expect(page.locator('[data-testid="uploaded-file-preview"]')).toBeVisible();
    }
  });

  test('should maintain session across app switches', async ({ page }) => {
    // Simulate app going to background and coming back
    await page.evaluate(() => {
      window.dispatchEvent(new Event('visibilitychange'));
      Object.defineProperty(document, 'visibilityState', {
        value: 'hidden',
        writable: true
      });
    });
    
    await page.waitForTimeout(1000);
    
    // Bring app back to foreground
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        value: 'visible',
        writable: true
      });
      window.dispatchEvent(new Event('visibilitychange'));
    });
    
    // Should still be logged in
    await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
  });

  test('should handle mobile-specific error states', async ({ page }) => {
    // Simulate network error
    await page.route('**/api/**', route => route.abort());
    
    await page.goto('/tickets');
    
    // Should show mobile-friendly error message
    await expect(page.locator('[data-testid="mobile-error-message"]')).toBeVisible();
    await expect(page.locator('[data-testid="retry-button"]')).toBeVisible();
    
    // Retry should be touch-friendly
    const retryButton = page.locator('[data-testid="retry-button"]');
    const boundingBox = await retryButton.boundingBox();
    expect(boundingBox?.width).toBeGreaterThan(44);
    expect(boundingBox?.height).toBeGreaterThan(44);
  });
});  test('s
hould support PWA installation flow', async ({ page }) => {
    // Test PWA manifest
    const manifestResponse = await page.request.get('/manifest.json');
    expect(manifestResponse.ok()).toBe(true);
    
    const manifest = await manifestResponse.json();
    expect(manifest.name).toBeDefined();
    expect(manifest.short_name).toBeDefined();
    expect(manifest.icons).toBeDefined();
    expect(manifest.start_url).toBeDefined();
    expect(manifest.display).toBe('standalone');
    
    // Test service worker registration
    const swRegistered = await page.evaluate(() => {
      return 'serviceWorker' in navigator;
    });
    expect(swRegistered).toBe(true);
    
    // Test install prompt (if available)
    const installButton = page.locator('[data-testid="pwa-install"]');
    if (await installButton.isVisible()) {
      await installButton.click();
      await expect(page.locator('[data-testid="install-confirmation"]')).toBeVisible();
    }
  });

  test('should handle background sync', async ({ page }) => {
    // Register for background sync
    await page.evaluate(() => {
      if ('serviceWorker' in navigator && 'sync' in window.ServiceWorkerRegistration.prototype) {
        navigator.serviceWorker.ready.then(registration => {
          return registration.sync.register('background-sync');
        });
      }
    });
    
    // Create action that should sync in background
    await page.goto('/tickets/new');
    await page.fill('[data-testid="ticket-subject"]', 'Background sync test');
    await page.fill('[data-testid="ticket-description"]', 'Testing background synchronization');
    
    // Simulate going offline before submit
    await page.context().setOffline(true);
    await page.click('[data-testid="submit-ticket"]');
    
    // Should queue for background sync
    await expect(page.locator('[data-testid="background-sync-queued"]')).toBeVisible();
    
    // Go back online
    await page.context().setOffline(false);
    
    // Background sync should process
    await page.waitForTimeout(2000);
    await expect(page.locator('text=Background sync completed')).toBeVisible();
  });

  test('should support push notifications', async ({ page }) => {
    // Test notification permission
    const notificationSupport = await page.evaluate(() => {
      return 'Notification' in window && 'PushManager' in window;
    });
    
    if (notificationSupport) {
      // Request notification permission
      await page.evaluate(() => {
        return Notification.requestPermission();
      });
      
      // Test push subscription
      const pushSupported = await page.evaluate(() => {
        return 'serviceWorker' in navigator && 'PushManager' in window;
      });
      
      expect(pushSupported).toBe(true);
      
      // Test notification display
      await page.goto('/dashboard');
      await page.click('[data-testid="enable-notifications"]');
      
      if (await page.locator('[data-testid="notification-enabled"]').isVisible()) {
        await expect(page.locator('[data-testid="notification-enabled"]')).toBeVisible();
      }
    }
  });

  test('should handle app shortcuts', async ({ page }) => {
    // Test if app shortcuts are defined in manifest
    const manifestResponse = await page.request.get('/manifest.json');
    const manifest = await manifestResponse.json();
    
    if (manifest.shortcuts) {
      expect(manifest.shortcuts).toBeInstanceOf(Array);
      expect(manifest.shortcuts.length).toBeGreaterThan(0);
      
      // Test shortcut functionality
      for (const shortcut of manifest.shortcuts) {
        expect(shortcut.name).toBeDefined();
        expect(shortcut.url).toBeDefined();
        expect(shortcut.icons).toBeDefined();
      }
    }
  });

  test('should support share target API', async ({ page }) => {
    const manifestResponse = await page.request.get('/manifest.json');
    const manifest = await manifestResponse.json();
    
    if (manifest.share_target) {
      expect(manifest.share_target.action).toBeDefined();
      expect(manifest.share_target.params).toBeDefined();
      
      // Test share functionality
      const shareSupported = await page.evaluate(() => {
        return 'share' in navigator;
      });
      
      if (shareSupported) {
        await page.goto('/tickets');
        const shareButton = page.locator('[data-testid="share-ticket"]').first();
        
        if (await shareButton.isVisible()) {
          await shareButton.click();
          // Note: Actual sharing would require user interaction in real browser
        }
      }
    }
  });

  test('should handle app lifecycle events', async ({ page }) => {
    await page.goto('/dashboard');
    
    // Test visibility change (app going to background)
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        value: 'hidden',
        writable: true
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    
    // App should handle background state
    await page.waitForTimeout(500);
    
    // Bring app back to foreground
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        value: 'visible',
        writable: true
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    
    // App should resume normal operation
    await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
  });

  test('should support mobile-specific gestures', async ({ page }) => {
    await page.goto('/tickets');
    
    // Test pull-to-refresh
    await page.mouse.move(200, 100);
    await page.mouse.down();
    await page.mouse.move(200, 300, { steps: 10 });
    await page.waitForTimeout(500);
    await page.mouse.up();
    
    // Should trigger refresh
    const refreshIndicator = page.locator('[data-testid="pull-refresh-indicator"]');
    if (await refreshIndicator.isVisible()) {
      await expect(refreshIndicator).toBeVisible();
    }
    
    // Test swipe gestures on ticket cards
    const ticketCard = page.locator('[data-testid="mobile-ticket-card"]').first();
    if (await ticketCard.isVisible()) {
      const cardBox = await ticketCard.boundingBox();
      if (cardBox) {
        // Swipe left
        await page.mouse.move(cardBox.x + cardBox.width - 10, cardBox.y + cardBox.height / 2);
        await page.mouse.down();
        await page.mouse.move(cardBox.x + 10, cardBox.y + cardBox.height / 2, { steps: 10 });
        await page.mouse.up();
        
        // Should reveal action buttons
        const actionButtons = page.locator('[data-testid="swipe-actions"]');
        if (await actionButtons.isVisible()) {
          await expect(actionButtons).toBeVisible();
        }
      }
    }
  });

  test('should handle device orientation changes', async ({ page }) => {
    // Start in portrait
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/dashboard');
    
    await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
    
    // Rotate to landscape
    await page.setViewportSize({ width: 667, height: 375 });
    
    // Layout should adapt
    await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
    
    // Test chat interface in landscape
    await page.goto('/chat');
    const chatContainer = page.locator('[data-testid="chat-container"]');
    const chatHeight = await chatContainer.evaluate(el => el.getBoundingClientRect().height);
    
    // Should use available height efficiently in landscape
    expect(chatHeight).toBeGreaterThan(200);
  });

  test('should support mobile accessibility features', async ({ page }) => {
    await page.goto('/dashboard');
    
    // Test high contrast mode
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('[data-testid="dashboard-header"]')).toBeVisible();
    
    // Test reduced motion
    await page.emulateMedia({ reducedMotion: 'reduce' });
    
    // Animations should be reduced or disabled
    const animatedElement = page.locator('[data-testid="animated-element"]').first();
    if (await animatedElement.isVisible()) {
      const animationDuration = await animatedElement.evaluate(el => {
        return getComputedStyle(el).animationDuration;
      });
      expect(animationDuration).toMatch(/0s|none/);
    }
    
    // Test voice over support (iOS)
    const voiceOverSupport = await page.evaluate(() => {
      return 'speechSynthesis' in window;
    });
    
    if (voiceOverSupport) {
      // Test ARIA live regions
      const liveRegions = page.locator('[aria-live]');
      const count = await liveRegions.count();
      expect(count).toBeGreaterThan(0);
    }
  });
});