import { expect, test, type Page } from '@playwright/test';
import { expectAccessible } from './accessible.ts';
import { importTableFile } from './library-actions.ts';
import { expectWayBack } from './shell.ts';
import { openTableSession } from './table-rooms.ts';

// An imported table's scripts to read, step by step (Trevor, 2027-01-02, picked "B: Steps
// first"; plan M264). What is read from a script is tested in src/lib/core/tabletop-simulator/
// scripts/script-list.test.ts; this one checks the screens.

const TABLE_SCRIPT = `function onLoad()
	self.createButton({ label = 'Start round', click_function = 'start' })
end

function start()
	gather()
	deck.shuffle()
	deck.deal(5)
	MusicPlayer.play()
end

function gather()
	for _, card in ipairs(getObjectsWithTag('Card')) do
		deck.putObject(card)
	end
end
${'\n-- Notes'.repeat(80)}
`;
const table = {
	SaveName: 'The Frozen Inn',
	LuaScript: TABLE_SCRIPT,
	ObjectStates: [
		{
			...{ Name: 'Custom_Tile', GUID: 'be1100', Nickname: 'Bell' },
			Transform: { posX: 5, posZ: -3 },
			CustomImage: { ImageURL: 'https://gone.example/bell.png' },
			LuaScript: 'function onDrop() broadcastToAll("Ring") end'
		}
	]
};

async function importTable(page: Page, json: object = table) {
	await page.route('https://gone.example/**', (route) => route.fulfill({ status: 404 }));
	await page.goto('/library');
	await importTableFile(page, json);
}
const list = (page: Page) => page.getByTestId('scripts-list');
const steps = (page: Page) => page.getByTestId('script-steps').getByRole('button');
const code = (page: Page) => page.getByTestId('script-code');

test('each button of an imported table is read step by step, with its code', async ({ page }) => {
	await importTable(page);
	await page.getByRole('button', { name: 'Scripts', exact: true }).tap();
	await expect(page).toHaveURL(/\/import-table\/scripts$/);
	await expect(page.getByRole('heading', { name: 'Scripts', level: 1 })).toBeVisible();
	await expectWayBack(page);
	await expect(list(page).getByRole('button')).toHaveText([
		'Start round',
		'When the table opens',
		'When a piece is put down'
	]);
	await expectAccessible(page);

	// By what is on its button, and by what its code says.
	const search = page.getByTestId('scripts-search');
	await search.fill('ring');
	await expect(list(page).getByRole('button')).toHaveText(['When a piece is put down']);
	await search.fill('PUTOBJECT');
	await expect(list(page).getByRole('button')).toHaveText(['Start round']);

	await list(page).getByRole('button', { name: 'Start round' }).tap();
	await expect(steps(page)).toHaveText([
		/Gather\s*Puts in a pile/,
		/Shuffles/,
		/Deals cards/,
		/MusicPlayer\.play\s*Does nothing here/
	]);
	await expectAccessible(page);

	// A step that is a function of the script's own shows that one.
	await steps(page).first().tap();
	await expect(code(page).getByText('gather', { exact: true }).last()).toBeInViewport();
	await expect(code(page)).toContainText('deck.putObject(card)');
	await expectAccessible(page);

	// Where only one fits, the list is a press away.
	const back = page.getByRole('button', { name: 'All scripts' });
	if (await back.isVisible()) await back.tap();
	await expect(list(page)).toBeVisible();
	await page.getByRole('link', { name: 'The Frozen Inn' }).tap();
	await expect(page).toHaveURL(/\/import-table$/);
});

test('the scripts of the table in a room are read from its Session', async ({ page }) => {
	await importTable(page);
	await page.evaluate(() => localStorage.setItem('grim-games-room-name', '"Ann"'));
	await page.reload();
	await page.getByRole('button', { name: 'Open on table' }).tap();
	const asks = page.getByRole('alertdialog', { name: "Run this table's scripts?" });
	await asks.getByRole('button', { name: 'Cancel' }).tap();
	await openTableSession(page);
	await page.getByRole('link', { name: 'Read scripts' }).tap();
	await expect(list(page).getByRole('button', { name: 'Start round' })).toBeVisible();
	// It is there again after a refresh, and the table is still where it was.
	await page.reload();
	await expect(list(page).getByRole('button', { name: 'Start round' })).toBeVisible();
	await page.getByRole('link', { name: 'Open table' }).tap();
	await expect(page).toHaveURL(/\/open-table/);
	await expect(page.getByTestId('open-table-surface')).toBeVisible();
});

test('a table with no scripts has none to read', async ({ page }) => {
	const bell = { ...table.ObjectStates[0], LuaScript: '' };
	await importTable(page, { SaveName: 'The Frozen Inn', ObjectStates: [bell] });
	await expect(page.getByRole('button', { name: 'Scripts', exact: true })).toBeDisabled();
	await page.goto('/import-table/scripts');
	await expect(page.getByTestId('scripts-none')).toBeVisible();
	await expectWayBack(page);
});
