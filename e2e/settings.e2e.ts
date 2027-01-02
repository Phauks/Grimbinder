import { addBackgrounds } from './backgrounds.ts';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import { APP_NAME } from '../src/lib/core/brand.ts';
import { menuButton, openMenu, openSettingsDialog, goTo } from './shell.ts';
import { openTheme } from './theme.ts';

/** Opens settings from the menu and goes to a section (drill-in on phones). */
async function openSettings(page: Page, section: string) {
	await openSettingsDialog(page);
	const dialog = page.getByRole('dialog', { name: 'Settings' });
	await expect(dialog).toBeVisible();
	await dialog
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: section, exact: true })
		.tap();
	await expect(dialog.getByRole('heading', { name: section, level: 2 })).toBeVisible();
	return dialog;
}

/** Opens a font role's dropdown and taps one font, as a finger would. */
async function chooseFont(page: Page, role: string, font: RegExp) {
	await page.getByRole('combobox', { name: role }).tap();
	const option = page.getByRole('option', { name: font });
	const box = await option.boundingBox();
	// 44px tap target; allow sub-pixel rounding from the list's fixed positioning.
	expect(box?.height).toBeGreaterThanOrEqual(43.9);
	await option.tap();
	await expect(page.getByRole('listbox')).toBeHidden();
}

/** Sets a size slider, as a finished drag (input then change). */
async function slide(page: Page, name: string, value: number) {
	const slider = page.getByRole('slider', { name });
	await slider.fill(String(value));
	// The size applies on the next animation frame.
	await expect(slider).toHaveAttribute('aria-valuetext', `${Math.round(value * 100)}%`);
}

/** The reset icon beside a setting's name (named "Reset to default", described by the name). */
async function resetButton(scope: Locator, name: string) {
	const id = await scope
		.getByText(name, { exact: true })
		.and(scope.locator('[id]:not(h2)'))
		.getAttribute('id');
	return scope
		.getByRole('button', { name: 'Reset to default' })
		.and(scope.locator(`[aria-describedby="${id}"]`));
}

const rootStyle = (page: Page, name: string) =>
	page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n), name);

test('the grimoire theme is on every page, and the menu ends with Profile and Settings', async ({
	page
}) => {
	await page.goto('/');
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'grimoire');
	expect(await rootStyle(page, '--font-heading')).toContain('Atkinson Hyperlegible Next');
	// No app header (2026-10-22): the app's name heads the menu.
	await expect(page.getByRole('banner')).toHaveCount(0);
	const menu = await openMenu(page);
	await expect(menu.getByRole('heading', { name: APP_NAME })).toBeVisible();
	await expect(menu.getByRole('button', { name: 'Settings' })).toBeVisible();

	await goTo(page, 'You', 'Profile');
	await expect(page).toHaveURL(/\/profile$/);
});

test('/settings deep-links to the settings modal', async ({ page }) => {
	await page.goto('/settings');
	const dialog = page.getByRole('dialog', { name: 'Settings' });
	await expect(dialog).toBeVisible();
	await dialog.getByRole('button', { name: 'Close' }).tap();
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(/\/$/);
});

test('a font chosen for one role from its dropdown applies to that role only and survives a reload', async ({
	page
}) => {
	await page.goto('/');
	const dialog = await openSettings(page, 'Text');
	const headingBefore = await rootStyle(page, '--font-heading');
	const trigger = dialog.getByRole('combobox', { name: 'Ability and rules text' });
	expect((await trigger.boundingBox())?.height).toBeGreaterThanOrEqual(44);
	await expect(trigger).toContainText('Atkinson Hyperlegible Next');

	await chooseFont(page, 'Ability and rules text', /^Lexend/);
	expect(await rootStyle(page, '--font-ability')).toContain('Lexend');
	expect(await rootStyle(page, '--font-heading')).toBe(headingBefore);
	expect(await rootStyle(page, '--font-body')).not.toContain('Lexend');
	// The closed dropdown shows the chosen font, drawn in that font.
	await expect(trigger).toContainText('Lexend');
	expect(
		await trigger.getByText('Lexend').evaluate((el) => getComputedStyle(el).fontFamily)
	).toContain('Lexend');
	await expect(dialog.locator('.line[data-role="ability"] dd.sample')).toHaveCSS(
		'font-family',
		/Lexend/
	);

	await page.reload();
	await expect.poll(() => rootStyle(page, '--font-ability')).toContain('Lexend');
	expect(await rootStyle(page, '--font-heading')).toBe(headingBefore);

	const again = await openSettings(page, 'Text');
	await expect(again.getByRole('combobox', { name: 'Ability and rules text' })).toContainText(
		'Lexend'
	);
});

test('one Font sets the whole app, and stays when picked on purpose', async ({ page }) => {
	await page.goto('/');
	const dialog = await openSettings(page, 'Text');
	const font = dialog.getByRole('combobox', { name: 'Font', exact: true });
	const pickFont = async (name: RegExp) => {
		await font.tap();
		await page.getByRole('option', { name }).tap();
		await expect(page.getByRole('listbox')).toBeHidden();
	};
	await pickFont(/^Andika/);
	for (const role of ['heading', 'character', 'reminder', 'ability', 'player', 'control', 'body']) {
		expect(await rootStyle(page, `--font-${role}`)).toContain('Andika');
	}
	// One part changed: Font says so, and the other parts keep theirs.
	await chooseFont(page, 'Headings', /^Creepster/);
	await expect(font).toContainText('Different for each part');
	expect(await rootStyle(page, '--font-body')).toContain('Andika');

	const saved = () =>
		page.evaluate(() => JSON.parse(localStorage.getItem('grim-games:preferences:v1')!).fonts);
	await pickFont(/^Atkinson Hyperlegible Next/);
	expect((await saved()).body).toBe('atkinson-hyperlegible-next');
	await pickFont(/^Theme's font/);
	expect(await saved()).toEqual({});
	await expect(font).toContainText('Atkinson Hyperlegible Next');
});

test('letter spacing, line spacing and bolder text change the text and stay after a reload', async ({
	page
}) => {
	await page.goto('/');
	const dialog = await openSettings(page, 'Text');
	const hint = dialog.getByText('Games and scripts can use their own fonts.');
	const look = () =>
		hint.evaluate((el) => {
			const { letterSpacing, lineHeight, fontSize, fontWeight } = getComputedStyle(el);
			const size = parseFloat(fontSize);
			return {
				letters: Math.round((parseFloat(letterSpacing) / size || 0) * 100) / 100,
				line: Math.round((parseFloat(lineHeight) / size) * 100) / 100,
				weight: fontWeight
			};
		});
	const plain = await look();
	expect(plain).toMatchObject({ letters: 0, weight: '400' });
	const letters = dialog.getByRole('slider', { name: 'Letter spacing' });
	await letters.fill('0.12');
	await expect(letters).toHaveAttribute('aria-valuetext', '+12%');
	await slide(page, 'Line spacing', 1.5);
	await dialog.getByText('Bolder text', { exact: true }).tap();
	await expect.poll(look).toEqual({
		letters: 0.12,
		line: Math.round(plain.line * 1.5 * 100) / 100,
		weight: '600'
	});
	await page.reload();
	await openSettings(page, 'Text');
	expect((await look()).letters).toBe(0.12);
});

test("a game's settings are a list of switches, saved on the device", async ({ page }) => {
	await page.goto('/');
	const dialog = await openSettings(page, 'Last Orders');
	await expect(dialog.getByRole('radiogroup')).toHaveCount(0);
	const walkthrough = dialog.getByRole('checkbox', {
		name: 'Walk me through the night',
		includeHidden: true
	});
	await expect(walkthrough).toBeChecked();
	await dialog.getByText('Walk me through the night', { exact: true }).tap();
	await expect(walkthrough).not.toBeChecked();

	await page.reload();
	const again = await openSettings(page, 'Last Orders');
	await expect(
		again.getByRole('checkbox', { name: 'Walk me through the night', includeHidden: true })
	).not.toBeChecked();
	await expect(
		again.getByRole('checkbox', { name: 'Work out night answers', includeHidden: true })
	).toBeChecked();
});

// Trevor (2026-10-17): settings appear where they act; these are the same values as the
// board's own Background row. They left Settings for the game's Theme (Trevor, 2026-11-18).
test('the board looks and background are in Theme, saved for the board', async ({ page }) => {
	await addBackgrounds(page);
	const theme = await openTheme(page, 'Background');
	const cloth = theme.getByRole('button', { name: 'Green cloth', exact: true });
	await expect(cloth).toHaveAttribute('aria-pressed', 'false');
	await cloth.tap();
	await expect(cloth).toHaveAttribute('aria-pressed', 'true');
	// None is the first background in the list, not a separate button (Trevor, 2026-10-18).
	const backgrounds = theme.getByRole('group', { name: 'Background for all games' });
	await expect(backgrounds.getByRole('button').first()).toHaveAccessibleName('None');
	await expect(theme.getByRole('button', { name: 'None', exact: true })).toHaveCount(1);
	// One band open at a time: Board closes Background.
	await theme.getByRole('button', { name: 'Board', exact: true }).tap();
	await expect(cloth).toBeHidden();
	const vignette = theme.getByRole('checkbox', { name: 'Vignette', includeHidden: true });
	await expect(vignette).toBeChecked();
	await slide(page, 'Vignette strength', 0.3);
	await theme.getByText('Vignette', { exact: true }).tap();
	await expect(vignette).not.toBeChecked();
	// Shown but disabled while the vignette is off (Trevor, 2026-10-18).
	const strength = theme.getByRole('slider', { name: 'Vignette strength' });
	await expect(strength).toBeDisabled();
	await theme.getByText('Vignette', { exact: true }).tap();
	await expect(strength).toBeEnabled();
	await theme.getByText('Vignette', { exact: true }).tap();
	// The player name badge is set in Character tokens (Trevor, 2026-10-20).
	await expect(theme.getByRole('slider', { name: 'Player name distance' })).toHaveCount(0);
	// The Omen and Edicts are always in the corner (Trevor, 2026-10-30: "only corner").
	await expect(theme.getByRole('combobox', { name: 'Location', exact: true })).toHaveCount(0);

	const saved = await page.evaluate(() =>
		JSON.parse(localStorage.getItem('grim.boardLooks') ?? 'null')
	);
	expect(saved).toEqual({
		vignette: false,
		vignetteStrength: 0.3,
		logo: true,
		logoOpacity: 0.3,
		nameSize: 1,
		nameOffset: 0,
		reminderLines: 'always',
		usedGhostVote: 'hollow',
		abilityLook: 'grimbinder',
		bigToken: 'truth',
		clock: ''
	});

	await page.reload();
	const again = await openTheme(page, 'Background');
	await expect(again.getByRole('button', { name: 'Green cloth', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
});

// Trevor (2026-10-17): every setting is in Settings too, including the day timer's. Its sound
// is in Sound with every other sound (plan U1), its mode in Hosting.
test('the day timer sound is in Sound settings and its mode in Hosting', async ({ page }) => {
	await page.goto('/');
	const sound = await openSettings(page, 'Sound');
	await sound.getByRole('combobox', { name: 'Timer sound' }).tap();
	await page.getByRole('option', { name: 'Chime', exact: true }).tap();
	await page.reload();
	const dialog = await openSettings(page, 'Hosting');
	await expect(dialog.getByRole('combobox', { name: 'Timer sound' })).toHaveCount(0);
	// Two states, so a switch under the Day timer heading (Trevor, 2026-11-06).
	await dialog.getByText('Stopwatch', { exact: true }).tap();
	// Players' phones always show a sun (Trevor, 2026-10-29), so there is no choice of it.
	await expect(dialog.getByRole('combobox', { name: 'Day timer on players’ phones' })).toHaveCount(
		0
	);
	await page.reload();
	const again = await openSettings(page, 'Hosting');
	await expect(
		again.getByRole('checkbox', { name: 'Stopwatch', includeHidden: true })
	).toBeChecked();
	// The time per living player too (Trevor, 2026-10-19), from a drop-down (2026-10-30).
	const length = again.getByRole('combobox', { name: 'Day timer length' });
	await expect(length).toHaveText('30 s a player');
	await length.tap();
	await page.getByRole('option', { name: '45 s a player', exact: true }).tap();
	await expect(length).toHaveText('45 s a player');
	// A stopwatch has no sound (Trevor, 2026-10-23), so its choice shows disabled.
	await page.reload();
	const soundAgain = await openSettings(page, 'Sound');
	await expect(soundAgain.getByRole('combobox', { name: 'Timer sound' })).toContainText('Chime');
	await expect(soundAgain.getByRole('combobox', { name: 'Timer sound' })).toBeDisabled();
});

// Trevor (2026-10-23): About has no settings, so it is its own page in the menu.
test('About is not a settings section', async ({ page }) => {
	await page.goto('/');
	await openSettingsDialog(page);
	const nav = page
		.getByRole('dialog', { name: 'Settings' })
		.getByRole('navigation', { name: 'Settings sections' });
	await expect(nav.getByRole('button', { name: 'Theme', exact: true })).toBeVisible();
	await expect(nav.getByRole('button', { name: 'Data' })).toBeVisible();
	await expect(nav.getByRole('button', { name: 'About' })).toHaveCount(0);
	await expect(nav.getByRole('button', { name: 'Reset settings' })).toHaveCount(0);
});

test('interface icon size changes interface icons only, not text or character icons', async ({
	page
}) => {
	await page.goto('/');
	const settingsIcon = menuButton(page).locator('.icon');
	const before = await settingsIcon.boundingBox();
	const text = await page.evaluate(() => getComputedStyle(document.body).fontSize);

	const dialog = await openSettings(page, 'Icons');
	await slide(page, 'Interface icon size', 1.5);
	expect(await rootStyle(page, '--character-icon-scale')).toBe('1');
	await dialog.getByRole('button', { name: 'Close' }).tap();

	const after = await settingsIcon.boundingBox();
	expect(after!.width).toBeCloseTo(before!.width * 1.5, 0);
	expect(await page.evaluate(() => getComputedStyle(document.body).fontSize)).toBe(text);
});

test("the rules term switch is with theme and text, not a game's settings", async ({ page }) => {
	await page.goto('/');
	const help = await openSettings(page, 'Last Orders');
	await expect(
		help.getByRole('region', { name: 'Last Orders', exact: true }).getByText(/rules terms/i)
	).toHaveCount(0);
	await page.reload();
	const terms = await openSettings(page, 'Text');
	await expect(
		terms.getByRole('checkbox', {
			name: 'Underline rules terms',
			includeHidden: true
		})
	).toBeChecked();
});

test('settings are one list by topic, with no audience groups or Applies to lines', async ({
	page
}) => {
	await addGameFiles(page, 'werewolf');
	await page.goto('/');
	await openSettingsDialog(page);
	const dialog = page.getByRole('dialog', { name: 'Settings' });
	const nav = dialog.getByRole('navigation', { name: 'Settings sections' });
	// Trevor, 2026-12-18: the app's settings and the games' in two parts of the list; what any
	// host uses in Hosting, and each game's own settings in its own tab. (Install app, where
	// offered, sits below the list.)
	await expect(nav.getByRole('list', { name: 'App' }).getByRole('button')).toHaveText([
		'Theme',
		'Text',
		'Icons',
		'Sound',
		'Notifications',
		'Print',
		'Language',
		'Streaming',
		'Data'
	]);
	await expect(nav.getByRole('list', { name: 'Storyteller games' }).getByRole('button')).toHaveText(
		[
			'Hosting',
			'Player',
			'Last Orders',
			// The Library's games come after the app's own.
			'Werewolf'
		]
	);
	await expect(nav.getByRole('heading')).toHaveCount(0);
	await nav.getByRole('button', { name: 'Last Orders', exact: true }).tap();
	await expect(dialog).not.toContainText('Applies to');
	await expect(dialog.getByRole('heading', { level: 3 })).toHaveText([
		// Reminders has its own heading (Trevor, 2026-11-06).
		'Night',
		'Bag draw',
		'Day',
		// What only changes players' screens (Trevor, 2026-12-22).
		'Players’ devices',
		'Reminders'
	]);
	const back = dialog.getByRole('button', { name: 'All settings' });
	if (await back.isVisible()) await back.tap();
	await nav.getByRole('button', { name: 'Hosting', exact: true }).tap();
	await expect(dialog.getByRole('heading', { level: 3 })).toHaveText([
		'Day timer',
		// Someone takes over when the Storyteller disappears (plan M232).
		'Online games',
		'PIN and locks',
		'Share',
		'QR codes'
	]);
});

// Trevor picked a Settings tab per game (2026-12-18): a game keeps its own settings, and shows
// none of the help that works from characters it doesn't have.
test("each game's tab keeps its own settings", async ({ page }) => {
	await addGameFiles(page, 'werewolf');
	await page.goto('/');
	const werewolf = await openSettings(page, 'Werewolf');
	await expect(werewolf.getByText('Suggest two statements', { exact: true })).toHaveCount(0);
	await werewolf.getByText('Walk me through the night', { exact: true }).tap();
	await page.reload();
	const again = await openSettings(page, 'Werewolf');
	await expect(
		again.getByRole('checkbox', { name: 'Walk me through the night', includeHidden: true })
	).not.toBeChecked();
	await page.reload();
	const botc = await openSettings(page, 'Last Orders');
	await expect(botc.getByText('Suggest two statements', { exact: true })).toBeVisible();
	await expect(
		botc.getByRole('checkbox', { name: 'Walk me through the night', includeHidden: true })
	).toBeChecked();
});

test('text alignment switches body text between left aligned and justified', async ({ page }) => {
	await page.goto('/faq');
	const paragraph = page.locator('main p').last();
	const align = () => paragraph.evaluate((el) => getComputedStyle(el).textAlign);
	expect(await align()).toBe('start');

	const dialog = await openSettings(page, 'Text');
	// Two states, so a switch (Trevor, 2026-11-06).
	await dialog.getByText('Justify text', { exact: true }).tap();
	await dialog.getByRole('button', { name: 'Close' }).tap();
	expect(await align()).toBe('justify');

	// Headings and buttons keep their own alignment; the choice survives a reload.
	await page.reload();
	expect(await align()).toBe('justify');
	const button = menuButton(page);
	expect(await button.evaluate((el) => getComputedStyle(el).textAlign)).toBe('center');
});

// Trevor (2026-12-25): "On pages with important legal info like terms and conditions, use
// justified text format". Left aligned for someone who gave their text more room.
test('legal pages are justified, unless the reader spaced their text out', async ({ page }) => {
	for (const route of ['/terms', '/privacy', '/security-and-rules', '/age-requirements']) {
		await page.goto(route);
		const text = page.locator('main').locator('section p, section li').first();
		await expect(text).toHaveCSS('text-align', 'justify');
		await expect(text).toHaveCSS('hyphens', 'auto');
		for (const heading of await page.locator('main :is(h2, h3)').all())
			await expect(heading).not.toHaveCSS('text-align', 'justify');
	}
	const dialog = await openSettings(page, 'Text');
	await dialog.getByRole('slider', { name: 'Line spacing' }).press('ArrowRight');
	await dialog.getByRole('button', { name: 'Close' }).tap();
	await expect(page.locator('main section p').first()).toHaveCSS('text-align', 'start');
});

// Trevor (2026-12-28): "privacy and terms use different formatting and spacing, unify".
test('Terms and Privacy space their paragraphs and lists the same', async ({ page }) => {
	for (const route of ['/terms', '/privacy']) {
		await page.goto(route);
		await expect(page.locator('main section p').first()).toBeVisible();
		const margins = (selector: string) =>
			page
				.locator(`main section ${selector}`)
				.evaluateAll((all) => [...new Set(all.map((el) => getComputedStyle(el).margin))]);
		expect(await margins(':is(p, ul)')).toEqual(['0px']);
		expect(await margins('li + li')).toEqual(['8px 0px 0px']);
	}
});

test('text size is a percentage slider that applies while it moves', async ({ page }) => {
	await page.goto('/');
	const dialog = await openSettings(page, 'Text');
	const slider = dialog.getByRole('slider', { name: 'Text size' });
	await expect(slider).toHaveAttribute('aria-valuetext', '100%');
	// The reset icon beside the label is always there, and disabled at the default.
	await expect(await resetButton(dialog, 'Text size')).toBeDisabled();

	// Each step applies as it is reached, without letting go.
	await slider.focus();
	await page.keyboard.press('ArrowRight');
	await expect(slider).toHaveAttribute('aria-valuetext', '105%');
	expect(await rootStyle(page, '--text-scale')).toBe('1.05');
	await slider.fill('1.2');
	await expect(slider).toHaveAttribute('aria-valuetext', '120%');
	expect(await rootStyle(page, '--text-scale')).toBe('1.2');

	await page.reload();
	const again = await openSettings(page, 'Text');
	await expect(again.getByRole('slider', { name: 'Text size' })).toHaveAttribute(
		'aria-valuetext',
		'120%'
	);

	// Tapping the reset icon puts the default back at once.
	await (await resetButton(again, 'Text size')).tap();
	await expect(again.getByRole('slider', { name: 'Text size' })).toHaveAttribute(
		'aria-valuetext',
		'100%'
	);
	expect(await rootStyle(page, '--text-scale')).toBe('1');
	await expect(await resetButton(again, 'Text size')).toBeDisabled();
});

// Plan U1 (Trevor, 2026-10-26): one volume for every sound, kept on this device.
test('Sound has one volume for every sound, saved on the device', async ({ page }) => {
	await page.goto('/');
	const dialog = await openSettings(page, 'Sound');
	const slider = dialog.getByRole('slider', { name: 'Volume', exact: true });
	await expect(slider).toHaveAttribute('aria-valuetext', '100%');
	await expect(dialog.getByRole('checkbox', { name: 'Vibrate' })).toBeVisible();
	// No Back to town sound of the phone's own: the Storyteller picks it (Trevor, 2026-11-06).
	await expect(dialog.getByRole('combobox', { name: 'Back to town sound' })).toHaveCount(0);
	await slider.fill('0.4');
	await expect(slider).toHaveAttribute('aria-valuetext', '40%');

	await page.reload();
	const again = await openSettings(page, 'Sound');
	await expect(again.getByRole('slider', { name: 'Volume', exact: true })).toHaveAttribute(
		'aria-valuetext',
		'40%'
	);
	await (await resetButton(again, 'Volume')).tap();
	await expect(again.getByRole('slider', { name: 'Volume', exact: true })).toHaveAttribute(
		'aria-valuetext',
		'100%'
	);
});

// Plan U11 (Trevor, 2026-10-27: "options for output (eg device speakers, external speakers")):
// Chrome and Edge on a computer can choose; a phone's own output switcher decides there.
test('Sound has a speaker choice, disabled where the browser cannot choose', async ({ page }) => {
	await page.goto('/');
	const dialog = await openSettings(page, 'Sound');
	const speaker = dialog.getByRole('combobox', { name: 'Speaker', exact: true });
	await expect(speaker).toContainText('Device default');
	const can = await page.evaluate(
		() => 'setSinkId' in AudioContext.prototype && !/Android/i.test(navigator.userAgent)
	);
	if (can) await expect(speaker).toBeEnabled();
	else await expect(speaker).toBeDisabled();
});

test('every theme, text and icon size setting has a reset icon beside its name', async ({
	page
}) => {
	await page.goto('/');
	const theme = await openSettings(page, 'Theme');
	await expect(await resetButton(theme, 'Theme')).toBeDisabled();
	const back0 = theme.getByRole('button', { name: 'All settings' });
	if (await back0.isVisible()) await back0.tap();
	await theme
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Text', exact: true })
		.tap();
	const dialog = theme;
	await expect(await resetButton(dialog, 'Text size')).toBeDisabled();
	const back = dialog.getByRole('button', { name: 'All settings' });
	if (await back.isVisible()) await back.tap();
	await dialog.getByRole('button', { name: 'Icons' }).tap();
	await expect(await resetButton(dialog, 'Interface icon size')).toBeDisabled();
});

test('each settings section opens at its top, wherever the last one was scrolled', async ({
	page
}, testInfo) => {
	await page.goto('/');
	const dialog = await openSettings(page, 'Text');
	const content = dialog.locator('section.content');
	await content.evaluate((el) => (el.scrollTop = el.scrollHeight));
	expect(await content.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);

	if (testInfo.project.name === 'phone') {
		await dialog.getByRole('button', { name: 'All settings' }).tap();
	}
	await dialog
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Icons' })
		.tap();
	await expect(dialog.getByRole('heading', { name: 'Icons', level: 2 })).toBeVisible();
	expect(await content.evaluate((el) => el.scrollTop)).toBe(0);
});

// Trevor (2026-10-18): each font sits beside its own sample, so nothing above the font list is
// pinned; the section's name row still stays at the top while the section scrolls.
test('the font list scrolls with the Text section, under its sticky name row', async ({ page }) => {
	await page.setViewportSize({ width: page.viewportSize()!.width, height: 480 });
	await page.goto('/');
	const dialog = await openSettings(page, 'Text');
	const first = dialog.getByRole('combobox', { name: 'Font', exact: true });
	const content = dialog.locator('section.content');
	await content.evaluate((el) => el.scrollTo(0, el.scrollHeight));
	expect(await content.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
	await expect(first).not.toBeInViewport();
	const heading = dialog.getByRole('heading', { name: 'Text', exact: true, level: 2 });
	await expect(heading).toBeInViewport();
	const row = (await heading.locator('..').boundingBox())!;
	expect(Math.abs(row.y - (await content.boundingBox())!.y)).toBeLessThan(2);
	const back = dialog.getByRole('button', { name: 'All settings' });
	if (await back.isVisible()) {
		await expect(back).toHaveText('');
		expect(Math.abs((await back.boundingBox())!.y - row.y)).toBeLessThan(2);
	}
});

// Trevor (2026-12-22) picked "Themes first, styles later": more built-in themes. A light one
// colours the whole app, and is kept on this device.
test('a theme colours the whole app at once and is still there after a reload', async ({
	page
}) => {
	await page.goto('/');
	const html = page.locator('html');
	const dialog = await openSettings(page, 'Theme');
	await dialog.getByText('Daylight', { exact: true }).tap();
	await expect(html).toHaveAttribute('data-theme', 'daylight');
	expect(await html.evaluate((el) => getComputedStyle(el).colorScheme)).toBe('light');
	await page.reload();
	await expect(html).toHaveAttribute('data-theme', 'daylight');
	const again = await openSettings(page, 'Theme');
	await (await resetButton(again, 'Theme')).tap();
	await expect(html).toHaveAttribute('data-theme', 'grimoire');
});

test('every theme colour is its own setting, warns on low contrast, and Reset Theme puts them back', async ({
	page
}) => {
	// Trevor (2026-10-18): a custom value for every theme colour; a reset in each section header.
	await page.goto('/');
	const dialog = await openSettings(page, 'Theme');
	await dialog.getByRole('button', { name: 'Accents and buttons' }).tap();
	const accent = dialog.getByLabel('Accent', { exact: true });
	const onAccent = dialog.getByLabel('Text on accent', { exact: true });
	const original = (await rootStyle(page, '--on-accent')).trim();
	const warning = dialog.getByRole('button', { name: 'Low contrast' });
	await expect(warning).toHaveCount(0);
	// Text the same colour as the accent can't be read: warned in place, never blocked.
	await onAccent.fill(await accent.inputValue());
	expect((await rootStyle(page, '--on-accent')).trim()).toBe(await accent.inputValue());
	await expect(warning.first()).toBeVisible();

	await dialog.getByRole('button', { name: 'Reset Theme' }).tap();
	const confirm = page.getByRole('alertdialog', { name: 'Reset Theme?' });
	await confirm.getByRole('button', { name: 'Confirm' }).tap();
	await expect(confirm).toBeHidden();
	expect((await rootStyle(page, '--on-accent')).trim()).toBe(original);
	await expect(warning).toHaveCount(0);
});

// Trevor (2026-12-22, picked "A: Buttons, tabs and headings"): mixed freely, kept in a saved theme.
test('buttons, tabs and headings each take a style of their own, kept when saved as a theme', async ({
	page
}) => {
	await page.goto('/');
	const dialog = await openSettings(page, 'Theme');
	const save = dialog.getByRole('button', { name: 'Save theme' });
	const styles = async () => [
		await save.evaluate((el) => getComputedStyle(el).clipPath !== 'none'),
		await dialog
			.getByRole('button', { name: 'Styles', exact: true })
			.evaluate((el) => getComputedStyle(el, '::after').content !== 'none')
	];
	await expect(save).toBeDisabled();
	expect(await styles()).toEqual([false, false]);
	await dialog.getByText('Plate', { exact: true }).tap();
	await dialog.getByText('Ruled', { exact: true }).tap();
	expect(await styles()).toEqual([true, true]);

	await save.tap();
	const naming = page.getByRole('dialog', { name: 'Save theme' });
	await naming.getByRole('textbox', { name: 'Name' }).fill('Engraved');
	await naming.getByRole('button', { name: /^(Save|Confirm)$/ }).tap();
	await expect(naming).toBeHidden();
	// The styles are the theme's own now, so nothing is left to save or put back.
	await expect(save).toBeDisabled();
	await expect(await resetButton(dialog, 'Buttons')).toBeDisabled();
	expect(await styles()).toEqual([true, true]);
	await page.reload();
	await openSettings(page, 'Theme');
	expect(await styles()).toEqual([true, true]);

	await dialog.getByText('Grimoire', { exact: true }).tap();
	expect(await styles()).toEqual([false, false]);
});

// Trevor (2026-10-19): two thumbs on the board zoomed the whole app by accident, so a game's
// screens never zoom unless Pinch to zoom in games is on. Every other page does (2026-12-23).
test('two fingers zoom a page, and a game only with Pinch to zoom in games on', async ({
	page
}) => {
	await addGameFiles(page, 'imposter');
	// Chromium's emulated touch pinch never zooms, even when allowed, so this pinches the way a
	// trackpad does, which obeys the same viewport limits as Android. iOS ignores those limits;
	// there base.css's touch-action and the cancelled gesture events stop it (not testable here).
	const cdp = await page.context().newCDPSession(page);
	const scale = () => page.evaluate(() => window.visualViewport?.scale ?? 1);
	const pinch = async () => {
		await cdp.send('Input.synthesizePinchGesture', {
			x: 150,
			y: 300,
			scaleFactor: 2,
			gestureSourceType: 'mouse'
		});
		return scale();
	};
	await page.goto('/faq');
	await expect(page.locator('html')).toHaveAttribute('data-zoom', 'on');
	expect(await pinch()).toBeGreaterThan(1.5);
	// Zoomed in is no on-screen keyboard: nothing lifts away from the foot of the screen.
	expect(
		await page.evaluate(() =>
			parseFloat(document.documentElement.style.getPropertyValue('--keyboard-inset'))
		)
	).toBe(0);

	// A game opened from a zoomed page is back at its own size, and stays there.
	await page.evaluate(() => {
		const link = Object.assign(document.createElement('a'), {
			href: '/word-games/wildheart-imposter'
		});
		document.body.append(link);
		link.click();
	});
	await expect(page).toHaveURL(/\/word-games\/wildheart-imposter$/);
	await expect(page.locator('html')).toHaveAttribute('data-zoom', 'off');
	await expect.poll(scale).toBe(1);
	expect(await pinch()).toBe(1);
	expect(await page.evaluate(() => getComputedStyle(document.documentElement).touchAction)).toBe(
		'pan-x pan-y'
	);

	await page.goto('/');
	await expect(menuButton(page)).toBeVisible();
	const dialog = await openSettings(page, 'Text');
	const zoom = dialog.getByRole('checkbox', {
		name: 'Pinch to zoom in games',
		includeHidden: true
	});
	await expect(zoom).not.toBeChecked();
	await dialog.getByText('Pinch to zoom in games', { exact: true }).tap();
	await expect(zoom).toBeChecked();
	await page.goto('/word-games/wildheart-imposter');
	await expect(page.locator('html')).toHaveAttribute('data-zoom', 'on');
	expect(await pinch()).toBeGreaterThan(1.5);
});

// Trevor (2026-10-20): an Install app button at the very bottom of Settings, so installing
// needs no know-how. The phone project is an iPhone (Safari: written steps); the tablet is
// Android (Chrome: the browser's own prompt).
test('Install app at the bottom of Settings uses the browser prompt, or the iPhone steps', async ({
	page
}, testInfo) => {
	await page.goto('/');
	await expect(menuButton(page)).toBeVisible();
	if (testInfo.project.name !== 'phone') {
		// What Chrome sends when the app can be installed, once the app is listening for it.
		await expect
			.poll(() =>
				page.evaluate(() => {
					const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
						prompt: async () => {
							(window as { __prompted?: number }).__prompted = 1;
						},
						userChoice: Promise.resolve({ outcome: 'accepted' })
					});
					dispatchEvent(event);
					return event.defaultPrevented;
				})
			)
			.toBe(true);
	}
	await openSettingsDialog(page);
	const nav = page
		.getByRole('dialog', { name: 'Settings' })
		.getByRole('navigation', { name: 'Settings sections' });
	const install = nav.getByRole('button', { name: 'Install app' });
	// Last in the list, below every section.
	const lastSection = await nav.getByRole('listitem').last().boundingBox();
	const button = await install.boundingBox();
	expect(button!.y).toBeGreaterThan(lastSection!.y + lastSection!.height - 1);
	expect(button!.height).toBeGreaterThanOrEqual(43.9);
	await install.tap();
	if (testInfo.project.name === 'phone') {
		const steps = page.getByRole('dialog', { name: 'Install app' }).getByTestId('install-steps');
		await expect(steps.getByRole('listitem')).toHaveText([
			/Tap ⋯ beside the address/,
			/Tap Share/,
			/Tap Add to Home Screen/,
			/Tap Add/
		]);
	} else {
		await expect
			.poll(() => page.evaluate(() => (window as { __prompted?: number }).__prompted))
			.toBe(1);
		// Installed: no button.
		await expect(install).toHaveCount(0);
	}
});

test('opened as an installed app, Settings has no Install app button', async ({ page }) => {
	await page.addInitScript(() =>
		Object.defineProperty(navigator, 'standalone', { value: true, configurable: true })
	);
	await page.goto('/');
	await openSettingsDialog(page);
	const nav = page.getByRole('navigation', { name: 'Settings sections' });
	await expect(nav.getByRole('button', { name: 'Data' })).toBeVisible();
	await expect(nav.getByRole('button', { name: 'Install app' })).toHaveCount(0);
});

// Trevor, 2026-10-27: Print has its own settings section; Player keeps Sheet background.
test('Print has its own section with the printed sheet settings and a reset', async ({ page }) => {
	await page.goto('/');
	const dialog = await openSettings(page, 'Print');
	const fields = dialog.getByTestId('print-settings');
	await expect(fields.getByRole('combobox', { name: 'Columns' })).toBeVisible();
	// The Front's Clashes; the Back has its own (Trevor, 2026-10-29).
	const jinxes = fields.getByRole('checkbox', { name: 'Clashes', includeHidden: true }).first();
	await expect(jinxes).toBeChecked();
	await fields.getByText('Clashes', { exact: true }).first().tap();
	await expect(jinxes).not.toBeChecked();
	await page.reload();
	const again = await openSettings(page, 'Player');
	await expect(again.getByTestId('print-settings')).toHaveCount(0);
	await expect(again.getByRole('combobox', { name: 'Sheet background' })).toBeVisible();
	await page.reload();
	const print = await openSettings(page, 'Print');
	await expect(
		print
			.getByTestId('print-settings')
			.getByRole('checkbox', { name: 'Clashes', includeHidden: true })
			.first()
	).not.toBeChecked();
});
