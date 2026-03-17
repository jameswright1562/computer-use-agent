import { test, expect } from '@playwright/test';

test('inspect UI and identify improvements', async ({ page }) => {
  await page.goto('http://localhost:5173');

  // Take screenshot
  await page.screenshot({ path: 'ui-screenshot.png', fullPage: true });

  // Get page title
  const title = await page.title();
  console.log('Page title:', title);

  // Check for main elements
  const header = page.locator('header');
  const mainContent = page.locator('main');
  const chatBox = page.locator('textarea[placeholder*="message"]');
  const sendButton = page.locator('button:has-text("Send")');

  console.log('\n=== Element Visibility ===');
  console.log('Header visible:', await header.isVisible());
  console.log('Main content visible:', await mainContent.isVisible());
  console.log('Chat textarea visible:', await chatBox.isVisible());
  console.log('Send button visible:', await sendButton.isVisible());

  // Get all text content
  const bodyText = await page.locator('body').textContent();
  console.log('\n=== Page Text Content ===');
  console.log(bodyText);

  // Check styles
  const bgColor = await page.evaluate(() => {
    return window.getComputedStyle(document.body).backgroundColor;
  });
  console.log('\n=== Styles ===');
  console.log('Body background:', bgColor);

  // Check for empty states
  const hasNoMessages = await page.locator('text=/No messages yet/i').isVisible().catch(() => false);
  console.log('Shows empty state:', hasNoMessages);
});
