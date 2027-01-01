import { expect, test, type Page } from '@playwright/test';
import { demoRoom, join } from './demo-room.ts';
import { closePane, openPane, sessionSection } from './players.ts';

// An online game goes on when its Storyteller vanishes (plan M232): after 3 minutes someone
// offers to run it and the players agree. The time is the room's, so that part is in
// worker/room-stand-in.test.ts; here the test tells a device what the room would.

interface StandIn {
	since: number;
	away: number;
	[more: string]: unknown;
}

/** `phone` as told `standIn` by its room; what it says about it is kept, not sent. */
async function told(phone: Page) {
	const said: object[] = [];
	let standIn: StandIn | undefined;
	let send: () => void = () => {};
	await phone.routeWebSocket(/\/api\/room\//, (ws) => {
		const server = ws.connectToServer();
		let view: object | undefined;
		ws.onMessage((data) => {
			const message = JSON.parse(String(data)) as { type: string };
			if (message.type.startsWith('stand-in')) said.push(message);
			else server.send(data);
		});
		server.onMessage((data) => {
			const message = JSON.parse(String(data)) as { type: string };
			if (message.type !== 'player-view') return ws.send(data);
			view = message;
			mine();
		});
		const mine = () => view && ws.send(JSON.stringify({ ...view, standIn }));
		send = mine;
	});
	return {
		said,
		tell(next: StandIn) {
			standIn = next;
			send();
		}
	};
}

test('the players choose someone to run a game whose Storyteller vanished', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	const code = await demoRoom(page);
	const phone = await join(browser, testInfo.project.use, code, 'Riley');
	const { said, tell } = await told(phone);
	await phone.reload();
	const card = phone.getByTestId('stand-in-card');
	const time = { since: Date.now() - 200_000, away: 200_000 };

	tell({ ...time, mayOffer: true });
	await expect(card).toContainText('Gone for 3 minutes. Offer to run the game,');
	await card.getByRole('button', { name: 'Offer to run it' }).tap();
	expect(said).toEqual([{ type: 'stand-in', on: true }]);

	// A player may only when nobody is watching, and is told what it costs.
	tell({ ...time, mayOffer: 'seat' });
	await expect(card).toContainText('you’d give up your seat');

	const offer = { name: 'Ana', agreed: 3, needed: 5, players: 8 };
	tell({ ...time, offer, asked: { agreed: false } });
	await expect(card).toContainText(
		'Ana, who is watching, offers to run the game. 3 of 8 agreed, 5 needed.'
	);
	await card.getByRole('button', { name: 'Agree' }).tap();
	expect(said.at(-1)).toEqual({ type: 'stand-in-agree', to: 'Ana', on: true });

	// Chosen: asked at once, and again from the card after a Cancel.
	tell({ ...time, offer: { ...offer, name: 'Riley', agreed: 5, mine: true }, take: true });
	const run = phone.getByRole('dialog', { name: 'Run this game?' });
	await expect(run).toContainText('5 of 8 players agreed. You’ll see everyone’s characters.');
	await run.getByRole('button', { name: 'Cancel' }).tap();
	await expect(run).toBeHidden();
	await card.getByRole('button', { name: 'Run the game' }).tap();
	await expect(run).toBeVisible();
	await phone.context().close();
});

test(
	'someone may run a game only while it is online, and the Storyteller allows it',
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		test.slow();
		/** The grimoire this device last sent the room to keep. */
		let kept: string | undefined;
		page.on('websocket', (ws) =>
			ws.on('framesent', ({ payload }) => {
				if (String(payload).startsWith('{"type":"stand-in-grimoire"')) kept = String(payload);
			})
		);
		const code = await demoRoom(page);
		// This Storyteller wasn't told yet (playwright.config.ts).
		await page.evaluate(() => localStorage.removeItem('grim-games:stand-in-told:v1'));
		await page.reload();
		const phone = await (await browser.newContext(testInfo.project.use)).newPage();
		let allowed: boolean | undefined;
		phone.on('websocket', (ws) =>
			ws.on('framereceived', ({ payload }) => {
				const message = JSON.parse(String(payload)) as {
					type: string;
					public?: { standIn?: true };
				};
				if (message.type === 'player-view') allowed = message.public?.standIn === true;
			})
		);
		await phone.goto(`/join/${code}`);
		// At a table, everyone sees the Storyteller.
		await expect.poll(() => allowed).toBe(false);
		expect(kept).toBeUndefined();

		await openPane(page, 'Call');
		await page.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
		await expect.poll(() => allowed).toBe(true);
		// The Storyteller is told once; their own notes stay on this device.
		await expect(page.getByText('If you vanish for 3 minutes, players can choose')).toBeVisible();
		await expect.poll(() => kept).toContain('"CharacterAssigned"');
		await expect(page.getByText('Something went wrong')).toHaveCount(0);
		expect(kept).not.toMatch(/"(SeatNoteSaved|GameNoteSet|ReminderNoteSet)"/);
		await closePane(page);

		const settings = await sessionSection(page, 'Players’ devices');
		await settings.getByText('Someone can run it if you’re away').tap();
		await expect.poll(() => allowed).toBe(false);
		await phone.context().close();
	}
);
