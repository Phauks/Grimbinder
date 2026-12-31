import { expect, test } from '@playwright/test';
import { goTo } from './shell.ts';

// Trevor (2026-10-28): the credits get their own page in the menu, not a part of About.

// Trevor (2026-12-28): "Supporters as a main page, and sub-pages to access those other items?"
test('Credits sits beneath About, with a page for each kind of thing', async ({ page }) => {
	await page.goto('/');
	await goTo(page, 'App', 'Credits');
	await expect(page).toHaveURL(/\/credits$/);
	const main = page.getByRole('main');
	await expect(main.getByRole('heading', { level: 1, name: 'Credits' })).toBeVisible();

	await main.getByRole('link', { name: /^Pictures and fonts/ }).click();
	await expect(page).toHaveURL(/\/credits\/pictures-and-fonts$/);
	await expect(main).toContainText('Noto Emoji by Google');
	await expect(main).toContainText('Larry Ewing');
	await expect(main).toContainText('Phosphor Icons · MIT License');
	// Each names its own page, which opens beside the app.
	await expect(main.getByRole('link', { name: /^Country flags/ })).toHaveAttribute(
		'target',
		'_blank'
	);

	// Each page has the way back.
	await main.getByRole('link', { name: 'Credits', exact: true }).click();
	await expect(page).toHaveURL(/\/credits$/);
	await main.getByRole('link', { name: /^Voice and video/ }).click();
	await expect(main).toContainText('MediaPipe by Google');

	await page.goto('/credits/code');
	// Our own code's licence, and on About the source of the build that is running.
	await expect(main.getByRole('link', { name: /^Our own code/ })).toHaveAttribute(
		'href',
		/\/blob\/[0-9a-f]{40}\/NOTICE\.md$/
	);
	await expect(main).toContainText('webgl-noise');

	// About no longer holds them.
	await page.goto('/about');
	await expect(page.getByRole('heading', { level: 1, name: 'About' })).toBeVisible();
	await expect(page.getByTestId('about-maker')).toHaveText('Made by Wildheart');
	await expect(page.getByRole('main').getByRole('link', { name: 'Source code' })).toHaveAttribute(
		'href',
		/\/tree\/[0-9a-f]{40}$/
	);
	await expect(page.getByRole('main')).not.toContainText('Noto Emoji');
});

// Trevor (2026-11-05): "make sound credit menus and other potential credit menus in that
// area collapsible". Each list opens and closes from its header, and stays as it was left.
test('Each credit list opens and closes from its header and is remembered', async ({ page }) => {
	await page.goto('/credits/pictures-and-fonts');
	const main = page.getByRole('main');
	const fonts = main.getByRole('button', { name: /^Font credits/ });
	await expect(fonts).toHaveAttribute('aria-expanded', 'true');
	const font = main.getByRole('link', { name: 'Atkinson Hyperlegible Next', exact: true });

	await fonts.click();
	await expect(fonts).toHaveAttribute('aria-expanded', 'false');
	await expect(font).toBeHidden();

	await page.reload();
	await expect(fonts).toHaveAttribute('aria-expanded', 'false');

	await fonts.click();
	await expect(fonts).toHaveAttribute('aria-expanded', 'true');
});

// The code libraries' licences ask for their text to go with them.
test('A code library on Credits opens its licence', async ({ page }) => {
	await page.goto('/credits/code');
	const main = page.getByRole('main');
	await main.getByRole('button', { name: /^Website/ }).click();
	const row = main.getByRole('button', { name: 'svelte MIT', exact: true });
	await row.scrollIntoViewIfNeeded();
	expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await row.click();
	const licence = page.getByRole('dialog', { name: 'svelte' });
	await expect(licence).toContainText('Permission is hereby granted, free of charge');
	await expect(licence.getByRole('link', { name: 'Open its page' })).toHaveAttribute(
		'href',
		'https://www.npmjs.com/package/svelte'
	);
});
