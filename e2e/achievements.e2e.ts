import { expect, test, type Page } from '@playwright/test';
import { startGame } from './night-two.ts';
import { paneButton } from './players.ts';
import { takeFirstSeat } from './player-name.ts';
import { expectInRoom } from './player-status.ts';
import { goTo, openSettingsDialog } from './shell.ts';
import { signInQuietly } from './sign-in.ts';

// Trevor (2026-12-18): "move achievements into their own workshop item class", and
// "achievements from the workshop don't unlock anything, they just give you the achievement and
// let you display that achievement on your profile if you wanted to". Trevor (2026-12-24): "Create
// separate achievements page, although profile can have it", "Allow achievements to be hidden (but
// players can choose to unhide)".

const SET = {
	kind: 'achievements',
	format: 1,
	id: 'storyteller-firsts',
	name: 'Storyteller firsts',
	author: 'Wildheart',
	game: 'wildheart-last-orders',
	achievements: [
		{
			id: 'first',
			name: 'First night',
			check: { kind: 'gamesPlayed', count: 1, as: 'storyteller' }
		},
		{ id: 'third', name: 'Regular', check: { kind: 'gamesPlayed', count: 3, as: 'storyteller' } },
		{
			id: 'outlaw',
			name: 'Outlaw',
			character: 'outlaw',
			check: { kind: 'playedAs', character: 'outlaw' }
		},
		{
			id: 'folkhero',
			name: 'Never trust a Folk Hero',
			hidden: true,
			check: { kind: 'playedAs', character: 'folkhero' }
		}
	]
};

const pane = (page: Page, name: string) =>
	page.getByRole('dialog', { name }).or(page.getByRole('region', { name }));

/** The set's file, added to the Library, with its pane open. */
async function addSet(page: Page) {
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'firsts.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(SET))
	});
	const set = pane(page, 'Storyteller firsts');
	await expect(set.getByTestId('library-achievements')).toBeVisible();
	return set;
}

async function openProfile(page: Page) {
	const settings = await openSettingsDialog(page);
	await settings.getByRole('button', { name: 'Profile', exact: true }).tap();
	const profile = page.getByRole('dialog', { name: 'Profile', exact: true });
	await expect(profile).toBeVisible();
	return profile;
}

const rows = (page: Page) => page.getByTestId('achievement');

/** Picks one option of one of the page's drop-downs. */
async function choose(page: Page, label: string, option: string) {
	await page.getByRole('combobox', { name: label, exact: true }).tap();
	await page.getByRole('option', { name: option, exact: true }).tap();
}

test('an achievement is earned from games, and the Achievements page shows it on the profile', async ({
	page
}) => {
	// The Library's pane lists each achievement with how it is earned, in the app's own words.
	const listed = (await addSet(page)).getByTestId('achievement');
	await expect(listed).toHaveCount(4);
	await expect(listed.nth(0)).toContainText('Run 1 game as the Storyteller');
	await expect(listed.nth(2)).toContainText('Play a game as the Outlaw');

	await startGame(page);
	await paneButton(page, 'Session', 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await page.getByRole('option', { name: 'Evil', exact: true }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(page.getByTestId('game-over')).toBeVisible();
	// What the game unlocked comes up over the board, until it's pressed or has been read.
	const card = page.getByTestId('unlock-card');
	await expect(card).toContainText('Achievement unlocked');
	await expect(card).toContainText('First night');
	await card.tap();
	await expect(card).toBeHidden();

	// The Profile counts them and leads to the page, closing on the way.
	const profile = await openProfile(page);
	const all = profile.getByRole('link', { name: /All achievements/ });
	await expect(all).toContainText('1 of 4');
	await all.tap();
	// It leaves the game, which asks first as any link does.
	const leave = page.getByRole('alertdialog', { name: 'Leave the game?' });
	await leave.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(page.getByRole('heading', { name: 'Achievements', level: 1 })).toBeVisible();
	await expect(profile).toBeHidden();

	// One game run: the first is earned, the next part way, the Outlaw still locked.
	await expect(rows(page).nth(0)).toHaveAttribute('data-earned', '');
	await expect(rows(page).nth(0)).toContainText(/Earned/);
	await expect(rows(page).nth(1)).not.toHaveAttribute('data-earned');
	await expect(rows(page).nth(1)).toContainText('1 of 3');
	await expect(rows(page).nth(2).getByTitle('Not earned yet')).toBeVisible();

	// The eye shows an earned one on this player's profile.
	await rows(page).nth(0).getByRole('button', { name: 'Show on your profile' }).tap();
	const shown = rows(page).nth(0).getByRole('button', { name: 'Shown on your profile' });
	await expect(shown).toHaveAttribute('aria-pressed', 'true');
	await page.goto('/profile');
	await expect(page.getByTestId('profile-achievements').getByRole('listitem')).toHaveText(
		'First night'
	);
});

test('the Achievements page finds achievements by set, words and status, and keeps hidden ones secret', async ({
	page
}) => {
	await addSet(page);
	await page.goto('/');
	await goTo(page, 'You', 'Achievements');
	await expect(rows(page)).toHaveCount(4);

	// The sets: beside the list where there is room, else a drop-down.
	const sets = page.getByTestId('achievement-sets');
	if (await sets.isVisible()) {
		await sets.getByRole('button', { name: /Storyteller firsts/ }).tap();
	} else {
		await choose(page, 'Sets', 'Storyteller firsts');
	}
	await expect(page.getByRole('heading', { name: 'Storyteller firsts', level: 2 })).toBeVisible();

	// A hidden one says nothing of itself, and a search for its name doesn't find it.
	const secret = rows(page).nth(3);
	await expect(secret).toContainText('Hidden achievement');
	await expect(page.getByText('Never trust a Folk Hero')).toBeHidden();
	const search = page.getByRole('searchbox', { name: 'Search achievements' });
	await search.fill('Folk Hero');
	await expect(rows(page)).toHaveCount(0);
	await search.fill('');

	await secret.getByRole('button', { name: 'Reveal' }).tap();
	await expect(secret).toContainText('Never trust a Folk Hero');
	await expect(secret).toContainText('Play a game as the Folk Hero');
	await search.fill('Folk Hero');
	await expect(rows(page)).toHaveCount(1);
	// It stays revealed.
	await page.reload();
	await expect(rows(page).nth(3)).toContainText('Never trust a Folk Hero');

	await choose(page, 'Status', 'Earned');
	await expect(rows(page)).toHaveCount(0);
	await choose(page, 'Status', 'Not earned yet');
	await expect(rows(page)).toHaveCount(4);
});

test('each achievement says what share of people have it, counting only who turns that on', async ({
	page
}) => {
	// The set as downloaded from the Workshop, with shares only a real ten people would give.
	const item = 'abcdefghij';
	await addSet(page);
	await page.evaluate((id) => {
		const from = { [id]: { kind: 'achievements', version: 1, ref: 'storyteller-firsts' } };
		localStorage.setItem('grim-games:workshop:downloads:v1', JSON.stringify(from));
	}, item);
	await page.route('**/api/workshop/achievements', async (route) => {
		const answer = await (await route.fetch()).json();
		const shares = {
			[item]: {
				first: { percent: 95, end: 'over' },
				third: { percent: 40 },
				outlaw: { percent: 15 }
			}
		};
		await route.fulfill({ json: { ...answer, shares } });
	});
	await page.goto('/achievements');
	const share = (n: number) => rows(page).nth(n).getByTestId('achievement-share');
	await expect(share(0)).toContainText('Over 95%');
	await expect(share(1)).toContainText('40%');
	await expect(rows(page).nth(3).getByTestId('achievement-share')).toHaveCount(0);
	await choose(page, 'Order', 'Rarest first');
	await expect(rows(page).nth(0)).toContainText('Outlaw');

	// Off until someone turns it on, which needs an account.
	const count = page.getByRole('checkbox', { name: 'Count my achievements' });
	const press = () => page.getByText('Count my achievements', { exact: true }).tap();
	/** Presses it, and waits for the server's answer. */
	const change = async () => {
		const answer = page.waitForResponse('**/api/workshop/achievements/count');
		await press();
		expect((await answer).ok()).toBe(true);
	};
	await expect(count).not.toBeChecked();
	await press();
	await expect(page.getByText('Sign in to have your achievements counted.')).toBeVisible();

	await signInQuietly(page, `counted-${crypto.randomUUID()}@example.com`);
	await page.reload();
	const join = page.getByRole('alertdialog', { name: "Add this device's data to your account?" });
	await join.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(join).toBeHidden();
	await expect(share(0)).toBeVisible();
	await expect(count).not.toBeChecked();
	await change();
	await expect(count).toBeChecked();
	// The account keeps it, until it is turned off.
	await page.reload();
	await expect(count).toBeChecked();
	await change();
	await expect(count).not.toBeChecked();
	await page.reload();
	await expect(share(0)).toBeVisible();
	await expect(count).not.toBeChecked();
});

test.describe('with animations on', () => {
	test.use({ contextOptions: { reducedMotion: 'no-preference' } });

	test('the animation chosen for unlocking plays as it is chosen, and stays chosen', async ({
		page
	}) => {
		await addSet(page);
		await page.goto('/achievements');
		await choose(page, 'When you unlock one', 'Saloon doors');
		const card = page.getByTestId('unlock-card');
		await expect(card).toHaveAttribute('data-motion', 'doors');
		await expect(card).toBeInViewport({ ratio: 0.95 });
		// It leaves by itself.
		await expect(card).toBeHidden({ timeout: 10_000 });

		await page.reload();
		await page.getByRole('button', { name: 'Play it' }).tap();
		await expect(card).toHaveAttribute('data-motion', 'doors');
	});
});

test('a game someone joined counts for them, and more once the grimoire is shared @data-check', async ({
	page,
	browser
}, testInfo) => {
	// Trevor, 2026-12-24: achievements for playing a character are the players' to earn, not only
	// the Storyteller's. A whole game, with its grimoire shared.
	test.setTimeout(90_000);
	await startGame(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await addSet(phone);
	await phone.goto(`/join/${code}`);
	await expectInRoom(phone);
	await takeFirstSeat(phone, 'Ana');

	await page.goto(board);
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Choose character' }).first().tap();
	await page
		.getByRole('dialog', { name: /^Character for / })
		.getByRole('button', { name: 'Outlaw', exact: true })
		.tap();
	await page.keyboard.press('Escape');
	await expect(sheet).toHaveCount(0);
	await paneButton(page, 'Session', 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await page.getByRole('option', { name: 'Evil', exact: true }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(phone.getByTestId('join-status')).toHaveText('Game over: Evil won');

	// Never shown their character, they earn it when the Storyteller shares the grimoire.
	await page.getByTestId('game-over').tap();
	await page.getByRole('menuitem', { name: 'Share grim' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Share the grimoire?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expect(phone.getByTestId('unlock-card')).toContainText('Outlaw');

	const mine = await phoneContext.newPage();
	await mine.goto('/achievements');
	await expect(rows(mine).filter({ hasText: 'Play a game as the Outlaw' })).toHaveAttribute(
		'data-earned',
		''
	);
	// They ran nothing, so the Storyteller's stay locked.
	await expect(rows(mine).nth(0)).not.toHaveAttribute('data-earned');
	await phoneContext.close();
});
