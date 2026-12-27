import { expect, test } from '@playwright/test';
import { goTo } from './shell.ts';

// Trevor (2026-10-28): the credits get their own page in the menu, not a part of About.

test('Credits sits beneath About and holds the credits About used to', async ({ page }) => {
	await page.goto('/');
	await goTo(page, 'App', 'Credits');
	await expect(page).toHaveURL(/\/credits$/);
	const main = page.getByRole('main');
	await expect(main.getByRole('heading', { level: 1, name: 'Credits' })).toBeVisible();
	await expect(main).toContainText('Character icons: Noto Emoji by Google');
	await expect(main).toContainText('Linux’s penguin: Larry Ewing');
	await expect(main).toContainText('Phosphor Icons, MIT License');
	// Our own code's licence, and on About the source of the build that is running.
	await expect(main.getByRole('link', { name: 'Read the licence' })).toHaveAttribute(
		'href',
		/\/blob\/[0-9a-f]{40}\/NOTICE\.md$/
	);
	await expect(main.getByRole('heading', { name: 'Sound credits' })).toBeVisible();

	// About no longer holds them.
	await page.goto('/about');
	await expect(page.getByRole('heading', { level: 1, name: 'About' })).toBeVisible();
	await expect(page.getByRole('main').getByRole('link', { name: 'Source code' })).toHaveAttribute(
		'href',
		/\/tree\/[0-9a-f]{40}$/
	);
	await expect(page.getByRole('main')).not.toContainText('Noto Emoji');
	await expect(page.getByRole('main').getByText('Sound credits')).toHaveCount(0);
});

// Trevor (2026-11-05): "make sound credit menus and other potential credit menus in that
// area collapsible". Each list starts closed with its count, opens from its header, and
// stays as it was left.
test('Each credit list opens and closes from its header and is remembered', async ({ page }) => {
	await page.goto('/credits');
	const main = page.getByRole('main');
	const sound = main.getByRole('button', { name: /^Sound credits/ });
	const day = main.getByRole('button', { name: /^Day and night sound/ });
	const board = main.getByRole('button', { name: /^Soundboard/ });
	await expect(sound).toHaveAttribute('aria-expanded', 'true');
	await expect(day).toHaveAttribute('aria-expanded', 'false');
	await expect(board).toHaveAttribute('aria-expanded', 'false');
	await expect(main.locator('.credits li').first()).toBeHidden();

	await day.click();
	await expect(day).toHaveAttribute('aria-expanded', 'true');
	await expect(main.locator('.credits li').first()).toBeVisible();

	await page.reload();
	await expect(day).toHaveAttribute('aria-expanded', 'true');
	await expect(board).toHaveAttribute('aria-expanded', 'false');

	await sound.click();
	await expect(sound).toHaveAttribute('aria-expanded', 'false');
	await expect(day).toBeHidden();
});

// The code libraries' licences ask for their text to go with them.
test('A code library on Credits opens its licence', async ({ page }) => {
	await page.goto('/credits');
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
