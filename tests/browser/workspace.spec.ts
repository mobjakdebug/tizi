import { test, expect } from '@playwright/test';

test('desktop and mobile: sign in, drafts, send recovery, themes, chat info and screenshots', async ({
  page,
  request,
}, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Make yourself at home' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('sign-up.png'), fullPage: true });
  await page.getByLabel('Username', { exact: true }).fill('browserowner');
  await page.getByLabel('Password', { exact: true }).fill('browser-owner-passphrase');
  await page.getByRole('button', { name: 'Create owner account' }).click();
  await expect(page.getByTestId('tg-app-shell')).toBeVisible();

  const composer = page.getByRole('textbox', { name: 'Message', exact: true });
  const rows = page.locator('[data-testid^="tg-chat-row-"]');
  await expect(rows.first()).toBeVisible();
  await rows.first().click();
  const firstRoom = await rows.first().getAttribute('data-testid');
  await composer.fill('Keep this draft when changing chats');
  await rows.nth(1).click();
  await expect(composer).toHaveValue('');
  await page.getByTestId(firstRoom!).click();
  await expect(composer).toHaveValue('Keep this draft when changing chats');

  await page.route('**/api/events/send', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Test connection interrupted. Your draft is safe.' }),
    })
  );
  await page.getByRole('button', { name: 'Send message', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Your draft is safe');
  await expect(composer).toHaveValue('Keep this draft when changing chats');
  await page.unroute('**/api/events/send');
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(composer).toHaveValue('');
  await expect(page.locator('.tg-msg-bubble').filter({ hasText: 'Keep this draft' })).toBeVisible();
  await page.mouse.move(0, 0);
  await page.screenshot({ path: testInfo.outputPath('desktop-night.png'), fullPage: true });

  await composer.focus();
  await page.keyboard.press('Control+k');
  await expect(page.getByTestId('tg-modal-quick-switcher')).toBeVisible();
  for (let index = 0; index < 8; index += 1) await page.keyboard.press('Tab');
  expect(
    await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')))
  ).toBe(true);
  await page.keyboard.press('Escape');
  await expect(composer).toBeFocused();
  await composer.fill('A line break');
  await composer.press('Shift+Enter');
  await expect(composer).toHaveValue('A line break\n');
  await composer.fill('');

  await page.getByRole('button', { name: 'Open menu', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Settings & Themes' }).click();
  for (const theme of ['light', 'silver', 'oled', 'dark']) {
    await page.getByTestId(`tg-theme-${theme}`).click();
    await page.screenshot({ path: testInfo.outputPath(`theme-${theme}.png`), fullPage: true });
  }
  await page.getByRole('button', { name: 'Back to chats', exact: true }).click();
  await page.getByRole('button', { name: 'Toggle chat info', exact: true }).click();
  await expect(page.locator('.tg-right-column')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.tg-right-column')).not.toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('desktop-chat-info.png'), fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Back to chat list', exact: true }).click();
  await page.screenshot({ path: testInfo.outputPath('mobile-chat-list.png'), fullPage: true });
  await rows.first().click();
  await expect(composer).toBeVisible();
  await composer.fill('Hello from a small screen');
  await page.getByRole('button', { name: 'Send message', exact: true }).click();
  await expect(composer).toHaveValue('');
  await page.mouse.move(0, 0);
  await page.screenshot({ path: testInfo.outputPath('mobile-chat.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
