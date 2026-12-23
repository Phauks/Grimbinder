import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { PublicCorner } from '#lib/core/sync/public-projection.ts';
import BoardCorner from './BoardCorner.svelte';

// Trevor (2026-12-23): "Info at bottom left flashes in and out". The corner chose its lines from
// a height that changed with the choice, so on some boards it never settled.

const FRAMES = 12;
const frame = () => new Promise((done) => requestAnimationFrame(done));

const corner = (modes: string[]): PublicCorner => ({
	game: 'Blood on the Clocktower',
	modes,
	joinCode: true,
	phase: { kind: 'setup' },
	gameTime: { begun: false }
});

/** Where a seat stands, in px above the board's edge: the corner has room only below it. */
const SEATS = Array.from({ length: 81 }, (_, i) => 20 + 2 * i);

it.each([
	['no special rules', []],
	['a game mode', ['Sushi Buffet']],
	['three special rules', ['Sushi Buffet', 'One Day More', 'Seat 7']]
])('settles wherever the seat beside it stands, with %s', async (_, modes) => {
	const flashing = new Set<number>();
	const watches: { watch: MutationObserver; title: Element }[] = [];
	for (const seat of SEATS) {
		const { container } = await render(BoardCorner, {
			meta: { name: 'Trouble Brewing', author: 'The Pandemonium Institute' },
			storytellerName: 'Dana',
			corner: corner(modes),
			roomCode: '070601',
			watching: true,
			fitRoom: (height: number) => (height < seat ? 150 : 20),
			width: 412,
			rootFont: 16
		});
		const title = container.querySelector('[data-testid="script-title"]')!;
		watches.push({ watch: new MutationObserver(() => flashing.add(seat)), title });
	}
	for (let i = 0; i < FRAMES; i++) await frame();
	for (const { watch, title } of watches)
		watch.observe(title, { attributes: true, childList: true, subtree: true });
	for (let i = 0; i < FRAMES; i++) await frame();
	for (const { watch } of watches) watch.disconnect();
	expect([...flashing]).toEqual([]);
});
