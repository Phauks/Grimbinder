import { beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { deviceAge } from '#lib/features/account/device-age.svelte.ts';
import CallBesideTest from './CallBeside.test-support.svelte';
import { fullScreenPart } from '#lib/ui/full-screen.svelte.ts';
import { callSettings } from './call-settings.svelte.ts';
import type { VoiceSocket } from './voice-call.svelte.ts';

type Listener = Parameters<VoiceSocket['listenForVoice']>[0];

/** A room whose call the test turns on and off. */
function room() {
	let listener: Listener | undefined;
	const socket = {
		listenForVoice(given: Listener) {
			listener = given;
			return () => {};
		},
		send: () => {}
	} as unknown as VoiceSocket;
	const call = (on: boolean, screen?: string) => {
		const view = { here: 'town', rooms: [], communication: {} };
		listener?.receive({
			type: 'voice-view',
			on,
			you: 'me',
			view,
			names: { ann: 'Ann' },
			...(screen && { screens: true, screen })
		} as never);
	};
	/** The room says whose cameras to show mirrored. */
	const mirror = (speakers: string[]) =>
		listener?.receive({ type: 'voice-mirrors', speakers } as never);
	/** The room says whose connection is slow. */
	const slow = (speakers: string[]) =>
		listener?.receive({ type: 'voice-slows', speakers } as never);
	return { socket, call, mirror, slow };
}

describe('the faces beside the board', () => {
	beforeEach(async () => {
		vi.restoreAllMocks();
		vi.spyOn(deviceAge, 'atLeast').mockReturnValue(true);
		callSettings.update({ view: 'beside', ready: true });
		await page.viewport(1280, 720);
	});

	it('are one across for up to three, then two across until the call ends', async () => {
		const { socket, call } = room();
		const people = $state({ here: ['ann', 'bob'] });
		const screen = render(CallBesideTest, { socket, people });
		call(true);
		const faces = screen.getByTestId('call-panel');
		await expect.element(faces).toHaveClass('narrow');
		const board = () => screen.getByTestId('board').element().getBoundingClientRect().width;
		const roomy = board();

		people.here = ['ann', 'bob', 'cat'];
		await expect.element(faces).toHaveClass('column');
		expect(board()).toBeLessThan(roomy);

		// Someone leaving never moves the board back under the Storyteller's finger.
		people.here = ['ann'];
		await expect.element(faces).toHaveClass('column');

		call(false);
		await expect.element(faces).not.toBeInTheDocument();
		call(true);
		await expect.element(faces).toHaveClass('narrow');
		expect(board()).toBe(roomy);
	});

	it('show the camera of someone who chose Mirror my camera left-right swapped', async () => {
		const { socket, call, mirror } = room();
		const screen = render(CallBesideTest, {
			socket,
			people: { here: ['ann', 'bob'], kind: 'video' }
		});
		call(true);
		const swapped = () =>
			screen
				.getByTestId('call-tile')
				.elements()
				.filter((tile) => getComputedStyle(tile.querySelector('video')!).transform !== 'none')
				.map((tile) => (tile as HTMLElement).dataset.reorderId);
		await expect.poll(() => screen.getByTestId('call-tile').elements().length).toBe(2);
		expect(swapped()).toEqual([]);
		mirror(['ann']);
		await expect.poll(swapped).toEqual(['ann']);
		mirror([]);
		await expect.poll(swapped).toEqual([]);
	});

	it('mark the name of someone on a slow connection, camera or not, until it is fine', async () => {
		const { socket, call, slow } = room();
		const screen = render(CallBesideTest, { socket, people: { here: ['ann', 'bob'] } });
		call(true);
		const marked = () =>
			screen
				.getByTestId('call-tile')
				.elements()
				.filter((tile) => tile.querySelector('[data-testid="signal-bars"]'))
				.map((tile) => (tile as HTMLElement).dataset.reorderId);
		await expect.poll(() => screen.getByTestId('call-tile').elements().length).toBe(2);
		expect(marked()).toEqual([]);
		slow(['ann']);
		await expect.poll(marked).toEqual(['ann']);
		await expect.element(screen.getByRole('img', { name: 'Slow connection' })).toBeVisible();
		slow([]);
		await expect.poll(marked).toEqual([]);
	});
});

// Trevor, 2026-12-31: "placement of videos beneath the game in a row", picked "Under the board only".
describe('the faces under the board', () => {
	const NAMES = Array.from({ length: 15 }, (_, i) => `p${i}`);
	const box = (element: Element) => element.getBoundingClientRect();

	beforeEach(async () => {
		vi.restoreAllMocks();
		vi.spyOn(deviceAge, 'atLeast').mockReturnValue(true);
		callSettings.update({ view: 'below', shape: 'video', ready: true });
		await page.viewport(1280, 720);
	});

	/** How many lines the faces are on, and whether they all lie under the board. */
	function lines(screen: ReturnType<typeof render>) {
		const tiles = screen.getByTestId('call-face').elements().map(box);
		const foot = box(screen.getByTestId('board').element()).bottom;
		expect(tiles.every((tile) => tile.top >= foot)).toBe(true);
		return new Set(tiles.map((tile) => Math.round(tile.top + tile.height / 2))).size;
	}

	it('are one row in a small game and two in a full one, all in sight, the board as wide', async () => {
		const { socket, call } = room();
		const people = $state({ here: NAMES.slice(0, 5) });
		const screen = render(CallBesideTest, { socket, people });
		call(true);
		await expect.poll(() => screen.getByTestId('call-face').elements().length).toBe(6);
		const board = () => box(screen.getByTestId('board').element()).width;
		const across = board();
		await expect.poll(() => lines(screen)).toBe(1);

		people.here = NAMES;
		await expect.poll(() => screen.getByTestId('call-face').elements().length).toBe(16);
		await expect.poll(() => lines(screen)).toBe(2);
		expect(board()).toBe(across);
		const panel = screen.getByTestId('call-panel').element();
		expect(panel.scrollWidth).toBe(panel.clientWidth);
	});

	it('are one row to swipe on a phone', async () => {
		await page.viewport(390, 720);
		const { socket, call } = room();
		const screen = render(CallBesideTest, { socket, people: { here: NAMES }, narrow: true });
		call(true);
		await expect.poll(() => screen.getByTestId('call-face').elements().length).toBe(16);
		await expect.poll(() => lines(screen)).toBe(1);
		const panel = screen.getByTestId('call-panel').element();
		expect(panel.scrollWidth).toBeGreaterThan(panel.clientWidth);
	});

	it('show the one pressed big over the board, which keeps its size', async () => {
		const { socket, call } = room();
		const screen = render(CallBesideTest, { socket, people: { here: ['ann', 'bob'] } });
		call(true);
		const board = box(screen.getByTestId('board').element());
		const face = screen.getByRole('button', { name: 'Show Ann big' });
		await expect.element(face).toBeVisible();
		// Not a pointer's press: with no styles for icons here, the pin's covers the whole face.
		(face.element() as HTMLElement).click();
		await expect.element(screen.getByTestId('call-spotlight')).toBeVisible();
		expect(box(screen.getByTestId('board').element()).width).toBe(board.width);
		await screen.getByRole('button', { name: 'Back to small' }).click();
		await expect.element(screen.getByTestId('call-spotlight')).not.toBeInTheDocument();
	});
});

// Trevor, 2026-12-23: "Build functionality so ppl can share screens".
describe('a shared screen', () => {
	it('takes the place of the board, which stays as it was until it is back', async () => {
		vi.spyOn(deviceAge, 'atLeast').mockReturnValue(true);
		callSettings.update({ view: 'seats', ready: true });
		const { socket, call } = room();
		const screen = render(CallBesideTest, { socket, people: { here: ['ann'] } });
		call(true);
		const board = screen.getByTestId('board').element();
		call(true, 'ann');
		await expect.element(screen.getByRole('heading', { name: "Ann's screen" })).toBeVisible();
		await expect.element(screen.getByTestId('board')).not.toBeVisible();

		await screen.getByRole('button', { name: 'Show the board' }).click();
		await expect.element(screen.getByTestId('shared-screen')).not.toBeInTheDocument();
		expect(screen.getByTestId('board').element()).toBe(board);
		await screen.getByRole('button', { name: 'Show the shared screen' }).click();
		await expect.element(screen.getByTestId('shared-screen')).toBeVisible();

		call(true);
		await expect.element(screen.getByTestId('shared-screen')).not.toBeInTheDocument();
		expect(screen.getByTestId('board').element()).toBe(board);
	});

	// Trevor, 2026-12-24: "Allow both".
	it('stays beside the board for someone who has it in the middle, until Full screen', async () => {
		vi.spyOn(deviceAge, 'atLeast').mockReturnValue(true);
		callSettings.update({ view: 'seats', screen: 'middle', ready: true });
		const { socket, call } = room();
		const screen = render(CallBesideTest, { socket, people: { here: ['ann'] }, middle: true });
		call(true, 'ann');
		await expect.element(screen.getByTestId('shared-screen')).toBeVisible();
		await expect.element(screen.getByTestId('board')).toBeVisible();

		fullScreenPart.current = screen.container.querySelector<HTMLElement>('.stage')!;
		await expect.element(screen.getByRole('button', { name: 'Show the board' })).toBeVisible();
		fullScreenPart.current = undefined;
		await expect.element(screen.getByTestId('board')).toBeVisible();
	});

	it('goes over a board whose middle the game needs, wherever its owner has it', async () => {
		vi.spyOn(deviceAge, 'atLeast').mockReturnValue(true);
		callSettings.update({ view: 'seats', screen: 'middle', ready: true });
		const { socket, call } = room();
		const screen = render(CallBesideTest, { socket, people: { here: ['ann'] } });
		call(true, 'ann');
		await expect.element(screen.getByRole('button', { name: 'Show the board' })).toBeVisible();
		await expect.element(screen.getByTestId('board')).not.toBeVisible();
	});

	it('gives way to a vote, and is back after it', async () => {
		vi.spyOn(deviceAge, 'atLeast').mockReturnValue(true);
		callSettings.update({ view: 'seats', screen: 'over', ready: true });
		const { socket, call } = room();
		const people = { here: ['ann'] };
		const screen = render(CallBesideTest, { socket, people });
		call(true, 'ann');
		await expect.element(screen.getByTestId('shared-screen')).toBeVisible();
		await screen.rerender({ socket, people, vote: true });
		await expect.element(screen.getByTestId('board')).toBeVisible();
		await expect.element(screen.getByTestId('shared-screen')).not.toBeInTheDocument();
		await screen.rerender({ socket, people, vote: false });
		await expect.element(screen.getByTestId('shared-screen')).toBeVisible();
	});
});
