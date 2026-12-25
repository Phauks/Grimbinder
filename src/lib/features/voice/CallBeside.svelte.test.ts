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
