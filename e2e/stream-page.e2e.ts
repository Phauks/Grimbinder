import { expect, test } from '@playwright/test';
import type { ShownPiece } from '../src/lib/core/open-table/pieces.ts';
import type { StreamTableMessage } from '../src/lib/core/stream/stream-table.ts';
import type { ShownStream, StreamSeat } from '../src/lib/core/stream/stream-view.ts';
import { expectWayBack } from './shell.ts';
import { streamRoom } from './stream-room.ts';

// The page a streamer adds to OBS (plan M175), at the size OBS gives it, with real voices and
// cameras from another page of this browser. What the room lets it know is tested in
// core/stream/stream-view.test.ts and worker/room-stream*.test.ts. Its size is OBS's, not the
// device's, so it runs once (@data-check).

const LINK = `/stream#482913.${'a'.repeat(64)}`;

const seats = ['Ana', 'Ben', 'Cat', 'Dev', '', 'Fay', 'Gus'].map((name, i): StreamSeat => ({
	seatId: `s${i + 1}`,
	number: i + 1,
	dead: name === 'Ben',
	...(name && { person: { speaker: `m${i + 1}`, name } })
}));
const game = (more: Partial<ShownStream> = {}): ShownStream => ({
	type: 'stream-view',
	layout: 'table',
	call: true,
	asleep: false,
	seats,
	storyteller: { person: { speaker: 'storyteller', name: 'Morgan' } },
	script: 'First Round',
	board: { now: { kind: 'day', number: 2 } },
	...more
});

test.use({ viewport: { width: 1920, height: 1080 } });

test('viewers see the cameras, hear who talks, and nothing at night @data-check', async ({
	page,
	context
}) => {
	const studio = await context.newPage();
	await studio.goto('/stream');
	const room = await streamRoom(page, studio, [
		{ speaker: 'm1', hum: 220, colour: 'teal' },
		{ speaker: 'm3', hum: 330, colour: 'slategray' },
		// Nobody the page was told of: never drawn.
		{ speaker: 'm5', colour: 'red' }
	]);
	room.show(game());
	await page.goto(LINK);
	const seat = page.getByTestId('stream-seat');
	await expect(seat).toHaveCount(7);
	await expect.poll(() => room.said).toContain('voice-connected');

	// Each camera is on its own seat, playing.
	const playing = () =>
		page
			.locator('video')
			.evaluateAll((all) => all.filter((v) => (v as HTMLVideoElement).currentTime > 0).length);
	await expect.poll(playing).toBe(2);
	await expect(seat.nth(0).locator('video')).toHaveCount(1);
	await expect(seat.nth(4)).toHaveText(/^\s*5\s*Player 5\s*$/);

	// Sound plays: whoever talks is ringed, and large in the middle.
	await expect
		.poll(() =>
			page.locator('audio').evaluateAll((all) => all.map((a) => (a as HTMLAudioElement).paused))
		)
		.toEqual([false, false]);
	await room.talk('m3');
	await expect(seat.nth(2)).toHaveAttribute('data-speaking', 'true');
	await expect(seat.nth(0)).not.toHaveAttribute('data-speaking', 'true');
	await expect(page.locator('.talker')).toHaveText(/Cat/);
	await room.talk('m1');
	await expect(page.locator('.talker')).toHaveText(/Ana/);

	// The streamer's choice of layout keeps the cameras.
	room.show(game({ layout: 'rows' }));
	await expect(page.getByTestId('stream-rows')).toBeVisible();
	await expect.poll(playing).toBe(2);

	// Whoever spoke last stays through a pause, but not into the next day.
	await room.talk();
	// The night drops every voice and camera, and the day brings them back.
	room.show(game({ call: false, asleep: true, board: { now: { kind: 'night', number: 3 } } }));
	await expect(page.getByText('The town is asleep')).toBeVisible();
	await expect(page.locator('video, audio')).toHaveCount(0);
	room.show(game());
	await expect.poll(playing).toBe(2);
	await expect(page.locator('.talker')).toHaveCount(0);

	// Nothing on the broadcast is the app's own: no button, link or dialog.
	await expect(page.locator('button, a[href], [role=dialog]')).toHaveCount(0);

	room.tell({ type: 'stream-over' });
	await expect(page.getByTestId('stream-over')).toBeVisible();
	await expect(page.locator('video, audio')).toHaveCount(0);
	await expectWayBack(page);
});

test('viewers see an open table, its moves and how many cards each person holds @data-check', async ({
	page,
	context
}) => {
	const studio = await context.newPage();
	await studio.goto('/stream');
	const room = await streamRoom(page, studio, []);
	const table = (more: Partial<ShownStream> = {}) =>
		game({
			call: false,
			seats: seats.slice(0, 5).map((seat) => ({ ...seat, dead: false })),
			storyteller: undefined,
			script: undefined,
			board: undefined,
			table: { name: 'Harbour market' },
			...more
		});
	const card = (id: string, x: number, more: Partial<ShownPiece> = {}): ShownPiece => ({
		id,
		shape: 'card',
		x,
		y: 50,
		z: x,
		turn: 0,
		count: 1,
		face: { words: id, colour: '#fbf6ea' },
		...more
	});
	room.show(table());
	await page.goto(LINK);
	await expect(page.getByTestId('stream-title')).toHaveText('Harbour market');
	room.tell({
		type: 'stream-table',
		size: { width: 160, height: 100 },
		pieces: [card('7♣', 40), card('back', 60, { down: true, count: 24, face: {} })],
		hands: { s1: 5 }
	} satisfies StreamTableMessage);
	const piece = page.getByTestId('stream-piece');
	await expect(piece).toHaveCount(2);
	await expect(piece.nth(1)).toHaveText('×24');
	const seat = page.getByTestId('stream-seat');
	await expect(seat).toHaveCount(5);
	await expect(seat.nth(0).getByTestId('stream-cards')).toHaveText('5');
	await expect(seat.nth(1).getByTestId('stream-cards')).toHaveCount(0);

	// Everything is on the page, and no face lies over the table.
	const inside = async () => {
		const felt = (await page.getByTestId('stream-open-table').boundingBox())!;
		for (const one of await seat.all()) {
			await expect(one).toBeInViewport({ ratio: 1 });
			const face = (await one.boundingBox())!;
			expect(face.x + face.width <= felt.x || face.x >= felt.x + felt.width).toBe(true);
		}
		return felt.width;
	};
	const small = await inside();

	const before = (await piece.nth(0).boundingBox())!.x;
	room.tell({
		type: 'stream-table-change',
		set: [card('7♣', 90)],
		gone: ['back'],
		hands: { s1: 5, s2: 1 }
	} satisfies StreamTableMessage);
	await expect(piece).toHaveCount(1);
	expect((await piece.boundingBox())!.x).toBeGreaterThan(before);
	await expect(seat.nth(1).getByTestId('stream-cards')).toHaveText('1');

	// Faces in rows leaves more room for the table.
	room.show(table({ layout: 'rows' }));
	const width = async () => (await page.getByTestId('stream-open-table').boundingBox())!.width;
	await expect.poll(width).toBeGreaterThan(small);
	await inside();
	await expect(page.locator('button, a[href], [role=dialog]')).toHaveCount(0);
});
