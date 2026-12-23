import { expect, test, type Page } from '@playwright/test';
import { workshopChecksum } from '../src/lib/core/workshop/workshop.ts';
import { liveRoom, sayAdult, signedIn } from './friends.ts';
import { pickOption } from './new-game.ts';
import { openSettingsDialog } from './shell.ts';

// Items people pay for (Trevor, 2026-12-23), on screen, through the practice company, which only a
// local server runs (`WORKSHOP_SALES` in playwright.config.ts). What the server decides is
// worker/workshop-sales.test.ts.

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAFUlEQVR4nGM8wcXFwMDAwMDAxAADABByAOAp6i43AAAAAElFTkSuQmCC';

/** Publishes an art pack for a game whose items may be sold; its item page's address. */
async function publishArt(page: Page, name: string): Promise<string> {
	const id = `${name.toLowerCase()}-${Date.now()}`;
	const file = { kind: 'art-pack', format: 1, id, name, pictures: { seer: PNG } };
	const answer = await page.request.post('/api/workshop/publish', {
		headers: { Origin: new URL(page.url()).origin },
		data: {
			kind: 'art-pack',
			name,
			about: '',
			game: 'werewolf',
			tags: [],
			ai: [],
			notes: '',
			access: 'everyone',
			needs: [],
			file,
			checksum: await workshopChecksum(file, undefined)
		}
	});
	const result = (await answer.json()) as { ok: boolean; id: string };
	expect(result).toMatchObject({ ok: true });
	return `/workshop/${result.id}`;
}

test('a creator sells an item, its buyer hosts with it, then gets a refund', async ({
	browser
}, testInfo) => {
	test.slow();
	const { page: seller } = await signedIn(browser, 'maker');
	const item = await publishArt(seller, 'Engraved');

	// Being paid is set up once, on My items.
	await seller.goto('/workshop/mine');
	const selling = seller.getByTestId('workshop-selling');
	await expect(selling).toContainText('Set this up to sell');
	await seller.getByRole('button', { name: 'Set up' }).tap();
	await sayAdult(seller);
	await expect(selling).toContainText('You can be paid');

	// The price, with what each sale is made of.
	await seller.goto(item);
	const price = seller.getByTestId('workshop-price');
	await expect(price).toContainText('Free');
	await price.getByRole('button', { name: 'Change the price' }).tap();
	const change = seller.getByRole('dialog', { name: 'Change the price' });
	const confirm = change.getByRole('button', { name: 'Confirm' });
	const before = await confirm.boundingBox();
	await pickOption(seller, change.getByRole('combobox', { name: 'Price' }), '$5');
	await expect(change.getByTestId('receipt-total')).toHaveText(/You get\s*\$4\.05/);
	// Choosing one moves nothing.
	expect(await confirm.boundingBox()).toEqual(before);
	await confirm.tap();
	await expect(price).toContainText('$5');

	const { page: buyer } = await signedIn(browser, 'buyer');
	await buyer.goto(item);
	await expect(buyer.getByRole('button', { name: 'Download' })).toHaveCount(0);
	await buyer.getByRole('button', { name: 'Buy $5' }).tap();
	const sheet = buyer.getByTestId('workshop-buy');
	await expect(sheet).toContainText('All your money back for 14 days');
	await sheet.getByRole('button', { name: 'Continue to payment' }).tap();
	await sayAdult(buyer);
	await expect(buyer.getByText('Engraved is yours')).toBeVisible();
	await buyer.getByRole('button', { name: 'Download' }).tap();
	await expect(buyer.getByRole('button', { name: 'In your Library' })).toBeVisible();

	// Everyone in the buyer's room can play with it; only the buyer keeps it.
	const dialog = await openSettingsDialog(buyer);
	await dialog
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Icons' })
		.tap();
	await pickOption(buyer, buyer.getByRole('combobox', { name: 'Character art' }), 'Engraved');
	await buyer.keyboard.press('Escape');
	const { code } = await liveRoom(buyer);
	const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await phone.goto(`/join/${code}`);
	const ask = phone.getByRole('dialog', { name: 'This game uses' });
	await expect(ask.getByTestId('room-own-files')).toContainText('For this game only');
	await ask.getByText('I trust these files from the Storyteller').tap();
	await expect(ask.getByRole('button', { name: 'Add to Library' })).toBeDisabled();
	await ask.getByRole('button', { name: 'Add for this Session' }).tap();
	await expect(ask).toBeHidden();

	await buyer.goto('/workshop/mine');
	const bought = buyer.getByTestId('workshop-bought');
	await expect(bought).toContainText('$5, refund until');
	await bought.getByRole('button', { name: 'Refund Engraved' }).tap();
	await buyer.getByRole('button', { name: 'Confirm' }).tap();
	await expect(bought).toHaveCount(0);
	await buyer.goto(item);
	await expect(buyer.getByTestId('workshop-price')).toContainText('$5');
});
