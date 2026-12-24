import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { pickOption } from './new-game.ts';
import { partsOf } from './shell.ts';
import { silence } from './silence.ts';
import { readJson } from './table-designer.ts';

// How a game's night is paced, in the Game designer (Trevor, 2026-12-17: "for designing games, we
// will need to be able to design cadence of audio as well"; he picked A, 2026-12-23: "On the lines
// themselves": the usual pauses, then each pause on the night's own lines).

const werewolf = JSON.parse(
	readFileSync(new URL('../src/lib/core/data/ruleset/werewolf.json', import.meta.url), 'utf8')
);

const SEER = {
	id: 'stargazer',
	name: 'Stargazer',
	team: 'villager',
	ability: 'Each night, choose a player: you learn their team.',
	firstNight: 10,
	otherNight: 10,
	firstNightReminder: 'The Stargazer chooses a player.',
	otherNightReminder: 'The Stargazer chooses a player.'
};

/** Opens the designer on a game with Werewolf's parts and one character who wakes. */
async function openGame(page: Page) {
	const file = {
		kind: 'game',
		format: 2,
		id: 'star-wolves',
		name: 'Star Wolves',
		version: 1,
		sources: [],
		setup: {},
		game: partsOf(werewolf),
		characters: [SEER]
	};
	await page.addInitScript((f) => {
		const key = 'grim-games:mode-builder:v1';
		if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ file: f }));
	}, file);
	await page.goto('/build-game');
	await expect(page.getByTestId('narrator-lines')).toBeVisible();
}

/** The file's narrator part, from the Output tab, back on the settings after. */
async function narratorOf(page: Page) {
	const text = await readJson(page);
	await page.getByRole('tab', { name: 'Settings', exact: true }).tap();
	return JSON.parse(text).game.narrator;
}

test('a designer sets the usual pauses, then one pause on a line of its own', async ({ page }) => {
	await openGame(page);
	const card = page.locator('[data-path="game.narrator"]');
	const lines = page.getByTestId('narrator-lines');
	await expect(lines.getByRole('listitem')).toHaveCount(3);
	await expect(lines).toContainText('20 seconds to act');
	// Left out of the file until something changes.
	expect(await narratorOf(page)).toBeUndefined();

	await pickOption(page, card.getByRole('combobox', { name: 'After a comma' }), '1.5 seconds');
	await pickOption(page, card.getByRole('combobox', { name: 'Time to act' }), '30 seconds');
	await expect(lines).toContainText('30 seconds to act');
	const usual = { comma: 1.5, colon: 0.5, sentence: 1, line: 2, act: 30 };
	expect(await narratorOf(page)).toEqual(usual);

	// One pause: only it changes, and Reset gives it back to the usual ones.
	const dusk = lines.locator('[data-step="dusk"]');
	await dusk.getByRole('button', { name: 'Pause after “Night falls.”: 1 second' }).tap();
	const one = page.getByRole('dialog', { name: 'Pause after “Night falls.”' });
	const reset = one.getByRole('button', { name: 'Reset' });
	await expect(reset).toBeDisabled();
	await pickOption(page, one.getByRole('combobox'), '3 seconds');
	await expect(reset).toBeEnabled();
	await one.getByRole('button', { name: 'Close' }).tap();
	await expect(dusk.locator('[data-own]')).toHaveText('3 s');
	const dawn = lines.locator('[data-step="dawn"]');
	await expect(
		dawn.getByRole('button', { name: 'Pause after “Morning comes.”: 1 second' })
	).toBeVisible();
	expect(await narratorOf(page)).toEqual({
		...usual,
		pauses: [{ line: 'Night falls. Everyone, close your eyes.', phrase: 1, seconds: 3 }]
	});
	await dusk.locator('[data-own]').tap();
	await reset.tap();
	await expect(dusk.locator('[data-own]')).toHaveCount(0);
	await one.getByRole('button', { name: 'Close' }).tap();
	expect(await narratorOf(page)).toEqual(usual);
});

test('a designer hears a step in the narrator’s voice, and a game with a host has no lines', async ({
	page
}) => {
	const asked: string[] = [];
	await page.route('**/api/narrator-voice', async (route) => {
		asked.push((route.request().postDataJSON() as { text: string }).text);
		await route.fulfill({ contentType: 'audio/mpeg', body: silence(0.1) });
	});
	await openGame(page);
	const lines = page.getByTestId('narrator-lines');
	await lines.getByRole('button', { name: 'Play Dusk' }).tap();
	await expect(lines.getByRole('button', { name: 'Stop Dusk' })).toBeVisible();
	await expect.poll(() => asked).toEqual(['Night falls.', 'Everyone,', 'close your eyes.']);
	// It ends by itself; another can be stopped part-way.
	const again = lines.getByRole('button', { name: 'Play Dusk' });
	await expect(again).toBeVisible({ timeout: 10_000 });
	const night = page.getByRole('button', { name: 'Play the night' });
	await night.tap();
	await page.getByRole('button', { name: 'Stop', exact: true }).tap();
	await expect(night).toBeVisible();

	// Nobody would hear them with a host running every game.
	const host = page.locator('[data-path="game.host"]').getByRole('combobox');
	await host.tap();
	await page.getByRole('option').first().tap();
	await expect(lines).toContainText('Nobody hears these lines');
	await expect(night).toBeDisabled();
	await expect(lines.getByRole('listitem')).toHaveCount(0);
});
