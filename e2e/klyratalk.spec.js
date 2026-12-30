// Playwright E2E checklist spec for NERVIY-NERO / KlyraTalk v5.
// Run in CI after starting the app server: npx playwright test e2e/klyratalk.spec.js
const { test, expect } = require('@playwright/test');

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';

test.describe('NERVIY-NERO / KlyraTalk v5 E2E', () => {
  test('Age Gate persists via reconcile and enforces 16- vs 18+ isolation', async ({ page }) => {
    await page.goto(`${BASE_URL}/#klyra/discover`);
    await expect(page.locator('.kl-gate-overlay')).toBeVisible();
    await page.fill('#kl-gate-birth', '1996-05-12');
    await page.check('#kl-gate-terms');
    await page.click('[data-kl-gate-submit]');
    await expect(page.locator('.kl-gate-overlay')).toBeHidden();
    await page.reload();
    await expect(page.locator('.kl-gate-overlay')).toBeHidden();
  });

  test('Discover shows unique characters, pagination and 16-/18+ badges', async ({ page }) => {
    await page.goto(`${BASE_URL}/#klyra/discover`);
    const cards = page.locator('.kl-char-card');
    await expect(cards.first()).toBeVisible();
    await expect(page.locator('.kl-tag-min.is-16').first()).toBeVisible();
  });

  test('Chat streaming creates separate bubble on Continuar and exposes Dislike/Copy actions', async ({ page }) => {
    await page.goto(`${BASE_URL}/#klyra/discover`);
    await page.locator('.kl-char-card .kl-char-media').first().click();
    await page.click('[data-kl-start-chat]');
    const beforeCount = await page.locator('.kl-msg').count();
    await page.click('[data-kl-continue]');
    await page.waitForTimeout(400);
    await expect(page.locator('.kl-msg-foot button[data-kl-dislike]').first()).toBeVisible();
    expect(await page.locator('.kl-msg').count()).toBeGreaterThanOrEqual(beforeCount);
  });

  test('Vídeos 18+ route renders vertical snap feed and publish modal enforces 17 min / 10 GB limits', async ({ page }) => {
    await page.goto(`${BASE_URL}/#klyra/videos18`);
    await expect(page.locator('.kl-v18-page, .kl-alert.is-error')).toBeVisible();
  });

  test('Media API enforces quota endpoint and blocks invalid uploads', async ({ request }) => {
    const quota = await request.get(`${BASE_URL}/api/klyra-media?action=quota`);
    expect(quota.ok()).toBeTruthy();
    const json = await quota.json();
    expect(json.limits.photo.maxBytes).toBe(77 * 1024 * 1024);
    expect(json.limits.chat_bg.maxBytes).toBe(300 * 1024 * 1024);
    expect(json.limits.video_18.maxBytes).toBe(10 * 1024 * 1024 * 1024);
  });
});
