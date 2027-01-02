import { expect, test, type Page } from '@playwright/test';
import { buildBag, openStep } from './bag-steps.ts';
import { demoRoom, enter, join } from './demo-room.ts';
import { addGameModes } from './game-mode-files.ts';
import { nameStoryteller, pickModes } from './new-game.ts';
import { closePane, openPane } from './players.ts';
import { answerSite, BOTC, botcAnswer } from './script-sites.ts';

// Two towns in one room, a Storyteller for each (plan M246; Trevor, 2027-01-01: "One room with both
// towns"). What the room keeps for each town is in worker/room-game-towns.test.ts.

async function pick(page: Page, names: readonly string[]) {
	await openStep(page, 'Characters');
	for (const name of names)
		await page.getByRole('button', { name, exact: true }).and(page.locator('[aria-pressed]')).tap();
}

/** Gives a seat on this board a player's name. */
async function nameSeat(page: Page, number: number, name: string) {
	await closePane(page);
	await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Edit player name' }).tap();
	await sheet.getByRole('textbox', { name: 'Player name' }).fill(name);
	await sheet.getByRole('textbox', { name: 'Player name' }).press('Enter');
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
}

/** Both towns' bags built by Morgan, whose room has the players `code` lets in. */
async function twoTowns(page: Page) {
	await addGameModes(page);
	const town = (number: number, name: string, demon: string) => ({
		number,
		name,
		author: 'Ekin',
		versions: {
			'1.0.0': [
				{ id: '_meta', name, author: 'Ekin' },
				...['barkeep', 'bookkeeper', 'privateeye', 'cardcounter', 'saloonowner', 'folkhero'],
				...['powderkeg', 'apothecary', demon]
			]
		}
	});
	const scripts = [
		town(6382, 'Revenant town', 'revenant'),
		town(6383, 'Doomsday Train town', 'doomsdaytrain')
	];
	await answerSite(page, BOTC, (asked) => botcAnswer(asked, scripts));
	await page.goto('/new-game');
	await pickModes(page, 'Two Towns and a Boomdandy (Beta)');
	await expect(page.getByTestId('town-1-player-count')).toHaveText('5');
	await page.getByRole('main').getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/setup$/);
	const first = page.url();
	await pick(page, ['Barkeep', 'Bookkeeper', 'Private Eye', 'Revenant']);
	await buildBag(page);
	await expect(page).not.toHaveURL(first);
	await pick(page, ['Card Counter', 'Bookkeeper', 'Apothecary', 'Doomsday Train']);
	await buildBag(page);
	await expect(page).toHaveURL(/review$/);
	const [one, two] = await page.evaluate(
		() => JSON.parse(localStorage.getItem('grim-games:town-groups:v1')!)[0].gameIds as string[]
	);
	await page.goto(`/game/${one}/room`);
	const share = page.getByTestId('share-code');
	await expect(share).toHaveText(/^\d{3} \d{3}$/);
	const code = (await share.textContent())!.replace(/\s/g, '');
	await page.goto(`/game/${one}`);
	return { one, two, code };
}

test('a Storyteller for each town, and either can open the other', async ({
	page: morgan,
	browser
}, info) => {
	test.setTimeout(150_000);
	const { one, two, code } = await twoTowns(morgan);
	await nameStoryteller(morgan, 'Morgan');
	await expect(morgan.getByTestId('board-town')).toHaveText('Town 1');

	const riley = await (await browser.newContext(info.project.use)).newPage();
	await enter(riley, code, 'Riley');

	await openPane(morgan, 'Towns');
	const towns = morgan.getByTestId('towns-panel');
	await expect(towns.getByTestId('town-1')).toContainText('Morgan');
	await towns.getByRole('button', { name: 'Add a Storyteller to town 2' }).tap();
	await expect(morgan.getByRole('radio', { name: 'Town 2' })).toBeChecked();
	await morgan
		.getByTestId('ask-storyteller')
		.filter({ hasText: 'Riley' })
		.getByRole('button', { name: 'Ask' })
		.tap();
	await riley
		.getByRole('dialog', { name: 'Run this game together?' })
		.getByRole('button', { name: 'Join them' })
		.tap();
	await expect(riley).toHaveURL(new RegExp(two));
	await expect(riley.getByTestId('board-town')).toHaveText('Town 2');
	await expect(towns.getByTestId('town-2')).toContainText('Riley');

	// Each names a player at their own table, whose device sits down there.
	const ana = await (await browser.newContext(info.project.use)).newPage();
	await enter(ana, code, 'Ana');
	const ben = await (await browser.newContext(info.project.use)).newPage();
	await enter(ben, code, 'Ben');
	await nameSeat(morgan, 1, 'Ana');
	await nameSeat(riley, 1, 'Ben');
	await expect(ana.getByRole('main')).toContainText('Revenant town');
	await expect(ben.getByRole('main')).toContainText('Doomsday Train town');

	// What Riley does in town 2 is in Morgan's Towns, and Morgan can go there.
	await openPane(morgan, 'Towns');
	await expect(towns).toContainText('Ben');
	if (process.env.SHOT) await morgan.screenshot({ path: process.env.SHOT });
	await towns.getByRole('button', { name: 'Open town 2' }).tap();
	await expect(morgan).toHaveURL(new RegExp(two));
	await expect(morgan.getByTestId('board-town')).toHaveText('Town 2');
	await expect(morgan.getByRole('button', { name: /^Seat 1: Ben/ })).toBeVisible();
	await nameSeat(morgan, 2, 'Cleo');
	await closePane(riley);
	await expect(riley.getByRole('button', { name: /^Seat 2: Cleo/ })).toBeVisible();

	// Nobody in town 1 noticed, and it is as it was when Morgan comes back.
	await expect(ana.getByRole('main')).toContainText('Revenant town');
	await openPane(morgan, 'Towns');
	await towns.getByRole('button', { name: 'Open town 1' }).tap();
	await expect(morgan).toHaveURL(new RegExp(one));
	await expect(morgan.getByRole('button', { name: /^Seat 1: Ana/ })).toBeVisible();
});

test('players go to a place in the other town, with their seat and their notes', async ({
	page: morgan,
	browser
}, info) => {
	test.setTimeout(90_000);
	const shots = process.env.SHOTS && `${process.env.SHOTS}/${info.project.name}`;
	const code = await demoRoom(morgan, 'towns');
	const gus = await join(browser, info.project.use, code, 'Gus');
	const kai = await join(browser, info.project.use, code, 'Kai');
	await expect(gus.getByTestId('board-town')).toHaveText('Town 1');
	await expect(kai.getByTestId('board-town')).toHaveText('Town 2');

	await openPane(morgan, 'Towns');
	await morgan.getByRole('button', { name: 'Move players' }).tap();
	const dialog = morgan.getByRole('dialog', { name: 'Move players' });
	const narrow = info.project.name === 'phone';
	const town = (number: number) =>
		dialog.getByTestId(`move-town-${number}`).filter({ visible: true });
	const show = async (number: number) => {
		if (narrow)
			await dialog.getByText(`Town ${number}`, { exact: true }).filter({ visible: true }).tap();
	};
	await expect(dialog.getByRole('button', { name: 'Move 0 players' })).toBeDisabled();
	await town(1).getByRole('button', { name: /Gus/ }).tap();
	await expect(town(2)).toContainText('Where does Gus sit?');
	if (shots) await morgan.screenshot({ path: `${shots}-1.png` });
	await town(2).getByRole('button', { name: 'Place between Ivy and Jon' }).tap();
	const moves = dialog.getByTestId('planned-moves');
	await expect(moves).toContainText('to Town 2, between Ivy and Jon');
	await show(1);
	await expect(town(1).getByRole('button', { name: /Cat/ })).toBeVisible();
	await show(2);
	await town(2).getByRole('button', { name: /Kai/ }).tap();
	await town(1).getByRole('button', { name: 'Place between Hal and Ana' }).tap();
	if (shots) await morgan.screenshot({ path: `${shots}-2.png` });
	await dialog.getByRole('button', { name: 'Move 2 players' }).tap();
	await expect(dialog).toBeHidden();

	const moved = gus.getByRole('dialog', { name: 'You’re in Town 2' });
	await expect(moved).toContainText('Jon');
	if (shots) await gus.screenshot({ path: `${shots}-3.png` });
	await moved.getByRole('button', { name: 'Done' }).tap();
	await expect(gus.getByTestId('board-town')).toHaveText('Town 2');
	await expect(kai.getByRole('dialog', { name: 'You’re in Town 1' })).toContainText('Ana');

	// Both boards seat them where they were put.
	await closePane(morgan);
	await expect(morgan.getByRole('button', { name: /^Seat 8: Kai/ })).toBeVisible();
	await openPane(morgan, 'Towns');
	await morgan.getByRole('button', { name: 'Open town 2' }).tap();
	await expect(morgan.getByRole('button', { name: /^Seat 2: Gus/ })).toBeVisible();
	if (shots) await morgan.screenshot({ path: `${shots}-4.png` });

	// Going back in a town's history takes them back in both.
	await openPane(morgan, 'History');
	const change = morgan.getByRole('listitem').filter({ hasText: 'from another town' });
	await change.getByRole('button', { name: 'Restore' }).tap();
	const ask = morgan.getByRole('alertdialog', { name: 'Restore?' });
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	await expect(gus.getByTestId('board-town')).toHaveText('Town 1');
	await expect(kai.getByTestId('board-town')).toHaveText('Town 2');
});

test('with three towns, players move between any two of them', async ({ page }, info) => {
	const shots = process.env.SHOTS && `${process.env.SHOTS}/${info.project.name}`;
	await page.goto('/features');
	const demo = () => page.evaluate(() => localStorage.getItem('grim-games:showcase:v1'));
	await expect.poll(demo).toContain('day');
	const { towns, secondTown, day } = JSON.parse((await demo())!);
	await page.evaluate(
		(gameIds) =>
			localStorage.setItem(
				'grim-games:town-groups:v1',
				JSON.stringify([{ groupId: 'three', modeId: '', gameIds, createdAt: 1 }])
			),
		[towns, secondTown, day]
	);
	await page.goto(`/game/${day}`);
	await expect(page.getByTestId('board-town')).toHaveText('Town 3');
	await openPane(page, 'Towns');
	await expect(page.getByTestId('towns-panel').getByTestId(/^town-\d$/)).toHaveCount(3);
	if (shots) await page.screenshot({ path: `${shots}-5.png` });
	await page.getByRole('button', { name: 'Move players' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Move players' });
	const shown = (number: number) =>
		dialog.getByTestId(`move-town-${number}`).filter({ visible: true });
	await shown(3).getByRole('button', { name: /Cat/ }).tap();
	// It opens on this town and the first. The second is chosen in the first one's place.
	await dialog.getByRole('combobox').filter({ hasText: 'Town 1', visible: true }).tap();
	await page.getByRole('option', { name: 'Town 2' }).tap();
	if (shots) await page.screenshot({ path: `${shots}-6.png` });
	await shown(2).getByRole('button', { name: 'Place between Ivy and Jon' }).tap();
	await expect(dialog.getByTestId('planned-moves')).toContainText('to Town 2, between Ivy and Jon');
	await dialog.getByRole('button', { name: 'Move 1 player' }).tap();
	await expect(dialog).toBeHidden();
	await page.getByRole('button', { name: 'Open town 2' }).tap();
	await expect(page.getByTestId('board-town')).toHaveText('Town 2');
	await closePane(page);
	await expect(page.getByRole('button', { name: /^Seat 2: Cat/ })).toBeVisible();
	await expect(page.getByTestId('seat')).toHaveCount(9);
});
