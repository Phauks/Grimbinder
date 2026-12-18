import { expect, test } from '@playwright/test';

// Trevor (2026-10-16): built for phones, but on a computer it shouldn't feel like a phone app.

test.describe('on a computer (mouse, wide window)', () => {
	test.use({
		viewport: { width: 1440, height: 900 },
		isMobile: false,
		hasTouch: false,
		deviceScaleFactor: 1
	});

	test('buttons answer the mouse before they are clicked', async ({ page }) => {
		test.skip(test.info().project.name !== 'tablet', 'one desktop run is enough');
		await page.goto('/');
		const settings = page
			.getByRole('navigation', { name: 'Menu', exact: true })
			.getByRole('button', { name: 'Settings' });
		// The hover tint is layered over the button's own fill (base.css), or a filled Button
		// brightens (Button.svelte), so read all three.
		const background = () =>
			settings.evaluate((el) => {
				const style = getComputedStyle(el);
				return `${style.backgroundColor} ${style.backgroundImage} ${style.filter}`;
			});
		const before = await background();
		await settings.hover();
		await expect.poll(background).not.toBe(before);
	});
});
