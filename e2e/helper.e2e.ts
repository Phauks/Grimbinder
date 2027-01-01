import { expect, test, type Page } from '@playwright/test';
import type { HelperAnswer, HelperAsk } from '../src/lib/core/helper/helper.ts';
import { listedAdmin, signIn } from './admin.ts';
import { sayAdult } from './friends.ts';
import { itemAction, libraryItem } from './library-actions.ts';
import { pageAction, pageMore, titleLines } from './page-actions.ts';

// The Helper beside the Character builder and the Game designer (Trevor, 2026-12-23, "A: Helper
// beside the form"), for Pro. Admins only until Pro is sold. What a real model answers is not
// tested here: the server's answer is made up, and worker/helper.test.ts tests the server.

const GUARDIAN = {
	id: 'guardian',
	name: 'Guardian',
	team: 'townsfolk',
	ability: 'Each night, choose a player: the Beast cannot kill them tonight.',
	reminders: ['Safe'],
	otherNightReminder: 'The Guardian points to a player. Place the Safe token beside them.',
	rules: { protects: { who: 'marked', token: 'Safe', from: 'demon' } }
};

const STATION = {
	kind: 'game',
	format: 2,
	id: 'station',
	name: 'Station Nine',
	about: 'Aliens hide among a space station’s crew.',
	version: 1,
	sources: [],
	setup: {},
	game: {
		types: [
			{ id: 'crew', one: 'Crew Member', many: 'Crew Members', alignment: 'crew' },
			{ id: 'alien', one: 'Alien', many: 'Aliens', alignment: 'alien' }
		],
		alignments: [
			{ id: 'crew', name: 'Crew', informed: false, win: [{ eliminatedTag: 'alien' }] },
			{ id: 'alien', name: 'Aliens', informed: true, win: [{ matchesOthers: true }] }
		],
		setup: {
			min: 5,
			max: 5,
			counts: { crew: { kind: 'rest' }, alien: { kind: 'same', count: 1 } }
		},
		day: { kind: 'none' },
		host: { by: 'person' }
	}
};

/** A server that answers with each of these in turn, or fails; returns what it was asked. */
async function fakeHelper(
	page: Page,
	answers: ((HelperAnswer & { backup?: true }) | string)[],
	allowed = true
) {
	const asked: HelperAsk[] = [];
	let left = 74;
	await page.unroute('**/api/helper');
	await page.route('**/api/helper', async (route) => {
		if (route.request().method() === 'GET') return route.fulfill({ json: { allowed, left } });
		asked.push(route.request().postDataJSON() as HelperAsk);
		const answer = answers.shift()!;
		if (typeof answer === 'string') return route.fulfill({ status: 502, json: { error: answer } });
		left--;
		const { backup, ...said } = answer;
		return route.fulfill({ json: { allowed, left, answer: said, backup } });
	});
	return asked;
}

test('an admin has a character and a game written, changed and undone', async ({
	page
}, testInfo) => {
	test.slow();
	// Nobody else has it yet.
	await page.goto('/character-builder');
	await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Helper' })).toHaveCount(0);
	await pageMore(page).tap();
	await expect(page.getByRole('menuitem', { name: 'Clear' })).toBeVisible();
	await expect(page.getByRole('menuitem', { name: 'Helper' })).toHaveCount(0);

	await signIn(page, listedAdmin(testInfo, 13));
	// A server kept from an earlier run has the answer already.
	const headers = { Origin: new URL(page.url()).origin };
	const forgot = await page.request.put('/api/account/adult', { headers, data: { adult: false } });
	expect(forgot.ok()).toBe(true);
	const asked = await fakeHelper(page, [
		'The Helper isn’t answering. Try again in a minute.',
		{
			reply: 'Here is a Guardian.',
			draft: GUARDIAN,
			missing: ['Never the same player twice'],
			byHand: ['Acts when dead']
		},
		{
			reply: 'Now it wakes first.',
			draft: { ...GUARDIAN, name: 'Warden' },
			missing: [],
			byHand: [],
			backup: true
		},
		{ reply: 'Only characters here.', missing: ['Drafting a whole script'], byHand: [] }
	]);
	await page.goto('/character-builder');
	const name = page.getByTestId('character-name');
	const given = await name.inputValue();

	// The Helper leaves the title on one line, a narrow phone included.
	const size = page.viewportSize()!;
	await pageAction(page, 'Helper');
	await page.keyboard.press('Escape');
	for (const width of [size.width, Math.min(size.width, 360)]) {
		await page.setViewportSize({ ...size, width });
		await expect
			.poll(() => titleLines(page), { message: `lines of the title at ${width}` })
			.toBe(1);
	}
	await page.setViewportSize(size);

	// Phones and tablets: a sheet over the form.
	await (await pageAction(page, 'Helper')).tap();
	const helper = page.getByTestId('helper');
	await expect(helper).toContainText('74 of 100 left');
	const field = page.getByTestId('helper-field');
	const send = helper.getByRole('button', { name: 'Send' });
	await expect(send).toBeDisabled();
	await field.fill('A villager who saves someone each night');
	// The Helper is for people 18 or over (Trevor, 2026-12-25): asked once, before the first ask.
	await send.tap();
	const adult = page.getByRole('alertdialog', { name: 'Are you 18 or over?' });
	await expect(adult).toContainText("The companies behind the Helper's AI ask for this");
	await adult.getByRole('button', { name: 'Cancel' }).tap();
	await expect(field).toHaveValue('A villager who saves someone each night');
	expect(asked).toHaveLength(0);
	await send.tap();
	await sayAdult(page);
	// A failed ask keeps what was typed.
	await expect(page.getByTestId('helper-problem')).toContainText('Try again in a minute');
	await expect(field).toHaveValue('A villager who saves someone each night');
	await send.tap();
	const draft = page.getByTestId('helper-draft');
	await expect(draft).toContainText('Guardian');
	await expect(draft).toContainText('Protects');
	await expect(draft).toContainText('Never the same player twice');
	await expect(helper).toContainText('73 of 100 left');
	// What the app can't do is asked for in the Feedback window, filled in to read before it is sent
	// (Trevor, 2026-12-31: "B: a button on each missing thing"); a rule the app has isn't offered.
	const feedback = page.getByRole('dialog', { name: 'Feedback' });
	const askFor = helper.getByRole('button', { name: /^Ask for it/ });
	await expect(draft).toContainText('Acts when dead');
	await expect(askFor).toHaveCount(1);
	await askFor.tap();
	await expect(feedback.getByRole('combobox', { name: 'Ask for' })).toHaveText('New Feature');
	await expect(feedback.getByLabel('Title')).toHaveValue('Never the same player twice');
	await expect(feedback.getByRole('textbox', { name: 'Details' })).toHaveValue(
		'I asked the Helper for: “A villager who saves someone each night”'
	);
	await feedback.getByRole('button', { name: 'Cancel' }).tap();
	await expect(feedback).toBeHidden();
	// Nothing touches the form until it is used, and the sheet closes to show it.
	await expect(draft.getByRole('button', { name: 'Undo' })).toBeDisabled();
	await draft.getByRole('button', { name: 'Use this draft' }).tap();
	await expect(helper).toBeHidden();
	await expect(name).toHaveValue('Guardian');
	await expect(page.getByTestId('character-ability')).toHaveValue(GUARDIAN.ability);

	// What is in the form, changed by hand or not, is what the next ask is about.
	await page.getByTestId('character-ability').fill('Changed by hand.');
	await (await pageAction(page, 'Helper')).tap();
	await expect(draft.getByRole('button', { name: 'Undo' })).toBeDisabled();
	// Who writes it is the person's to choose, and an answer from the backup says so.
	await expect(helper).not.toContainText('our backup wrote this');
	const model = page.getByTestId('helper-model');
	await expect(model).toHaveText('GPT-6 Luna');
	const room = await model.boundingBox();
	await model.tap();
	await expect(page.getByRole('option', { name: 'GPT-6 Luna' })).toContainText('By OpenAI');
	await page.getByRole('option', { name: 'Claude Haiku 5.5' }).tap();
	await expect(model).toHaveText('Claude Haiku 5.5');
	expect(await model.boundingBox()).toEqual(room);
	expect(asked.at(-1)).toMatchObject({ model: 'gpt' });
	await field.fill('Call it Warden');
	await send.tap();
	await expect(draft).toHaveCount(2);
	await expect(helper).toContainText("Claude Haiku 5.5 didn't answer, so our backup wrote this.");
	expect(asked.at(-1)).toMatchObject({
		kind: 'character',
		model: 'haiku',
		draft: { name: 'Guardian', ability: 'Changed by hand.' }
	});
	expect(asked.at(-1)!.turns.map((turn) => turn.by)).toEqual(['person', 'helper', 'person']);
	await draft.nth(1).getByRole('button', { name: 'Use this draft' }).tap();
	await expect(name).toHaveValue('Warden');
	await (await pageAction(page, 'Helper')).tap();
	await draft.nth(1).getByRole('button', { name: 'Undo' }).tap();
	// An answer with no draft offers it too.
	await field.fill('Make me a whole script');
	await send.tap();
	await page
		.getByTestId('helper-missing')
		.getByRole('button', { name: /^Ask for it/ })
		.tap();
	await expect(feedback.getByLabel('Title')).toHaveValue('Drafting a whole script');
	await feedback.getByRole('button', { name: 'Cancel' }).tap();
	await page.keyboard.press('Escape');
	await expect(name).toHaveValue('Guardian');
	await expect(page.getByTestId('character-ability')).toHaveValue('Changed by hand.');
	expect(given).not.toBe('Guardian');

	// A laptop: a tab beside the form, in the Game designer.
	await page.setViewportSize({ width: 1440, height: 900 });
	await fakeHelper(page, [
		{ reply: 'Here is your game.', draft: STATION, missing: [], byHand: [] }
	]);
	await page.goto('/game-designer');
	await expect(page.getByRole('button', { name: 'Helper' })).toHaveCount(0);
	await page.getByRole('tab', { name: 'Helper' }).tap();
	// The same choice in both builders, kept after a reload.
	await expect(model).toHaveText('Claude Haiku 5.5');
	await field.fill('Aliens on a space station');
	await send.tap();
	await expect(draft).toContainText('Station Nine');
	const part = (title: string) => draft.locator('section').filter({ hasText: title });
	await expect(part('The app runs')).toContainText('Each player gets a secret');
	await expect(part('You run this by hand')).toContainText('The app doesn’t count votes');
	await draft.getByRole('button', { name: 'Use this draft' }).tap();
	await expect(draft.getByRole('button', { name: 'In the form' })).toBeDisabled();
	await expect(page.getByRole('textbox', { name: /^Name\b/ }).first()).toHaveValue('Station Nine');
	await page.getByRole('tab', { name: 'How it plays' }).tap();
	await expect(page.getByRole('complementary')).toContainText('Crew Member');

	// Without Pro it says what it is, and where Pro is.
	await fakeHelper(page, [], false);
	await page.goto('/character-builder');
	await page.getByRole('tab', { name: 'Helper' }).tap();
	await expect(helper).toContainText('The Helper is part of Pro.');
	await expect(helper.getByRole('link', { name: 'See the plans' })).toBeVisible();
	await expect(field).toHaveCount(0);
});

test('what the Helper drafted says AI helped when it is published', async ({ page }, testInfo) => {
	await signIn(page, listedAdmin(testInfo, 37 + testInfo.retry));
	const name = `Guardian ${Date.now()}`;
	await fakeHelper(page, [
		{ reply: 'Here it is.', draft: { ...GUARDIAN, name }, missing: [], byHand: [] }
	]);
	await page.goto('/character-builder');
	await (await pageAction(page, 'Helper')).tap();
	await page.getByTestId('helper-field').fill('A villager who saves someone each night');
	await page.getByTestId('helper').getByRole('button', { name: 'Send' }).tap();
	const adult = page.getByRole('alertdialog', { name: 'Are you 18 or over?' });
	const draft = page.getByTestId('helper-draft');
	await expect(adult.or(draft)).toBeVisible();
	if (await adult.isVisible()) await sayAdult(page);
	await draft.getByRole('button', { name: 'Use this draft' }).tap();
	// Changed by hand and opened again, it is still partly the Helper's.
	await page.getByTestId('character-ability').fill('Each night, choose a player to keep safe.');
	await page.reload();
	await expect(page.getByTestId('character-name')).toHaveValue(name);
	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await page.goto('/library');
	await page
		.getByRole('button', { name: new RegExp(`^${name}`) })
		.first()
		.tap();
	await (await itemAction(libraryItem(page, name), 'Publish to the Workshop')).tap();
	const publish = page.getByRole('dialog', { name: `Publish ${name}` });
	const use = publish.getByRole('combobox', { name: 'AI use' });
	await expect(use).toContainText('AI helped create it');
	await expect(publish).toContainText('The Helper wrote some of this, so it says AI helped.');
	for (const made of ['Words', 'Rules']) {
		const part = publish.getByRole('button', { name: made, exact: true });
		await expect(part).toHaveAttribute('aria-pressed', 'true');
		await expect(part).toBeDisabled();
	}
	await use.tap();
	await expect(page.getByRole('option', { name: 'No AI used' })).toHaveAttribute(
		'aria-disabled',
		'true'
	);
});
