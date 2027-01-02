import { electionRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { ShownStream, StreamSeat } from '#lib/core/stream/stream-view.ts';
import type { RemoteMedia } from '#lib/features/voice/voice-call.svelte.ts';
import StreamView from './StreamView.svelte';

const NAMES = ['Ana', 'Ben', 'Cat', 'Dev', '', 'Fay', 'Gus', 'Hal'];

/** Eight players by day, the fifth of whom said no; Ben and Hal are dead. */
function game(more: Partial<ShownStream> = {}): ShownStream {
	const seats = NAMES.map((name, i): StreamSeat => ({
		seatId: `s${i + 1}`,
		number: i + 1,
		dead: name === 'Ben' || name === 'Hal',
		...(name === 'Hal' && { ghostVote: 'used' }),
		...(name && { person: { speaker: `m${i + 1}`, name } })
	}));
	return {
		type: 'stream-view',
		layout: 'table',
		call: true,
		asleep: false,
		seats,
		storyteller: { person: { speaker: 'storyteller', name: 'Morgan' } },
		script: 'First Round',
		board: { now: { kind: 'day', number: 2 } },
		...more
	} as ShownStream;
}

const vote: ShownStream['vote'] = {
	voteId: 'v1',
	nominator: 's4',
	nominee: 's7',
	counting: 'sequence',
	order: ['s8', 's1', 's2', 's3', 's4', 's5', 's6', 's7'],
	hands: ['s1', 's3', 's5'],
	counted: 4,
	needed: 3
};

/** A camera that draws one colour. */
function camera(speaker: string, colour: string): RemoteMedia {
	const canvas = document.createElement('canvas');
	canvas.width = 320;
	canvas.height = 240;
	const pen = canvas.getContext('2d')!;
	const draw = () => {
		pen.fillStyle = colour;
		pen.fillRect(0, 0, 320, 240);
	};
	draw();
	const timer = setInterval(draw, 50);
	timers.push(timer);
	return { mid: speaker, speaker, kind: 'video', stream: canvas.captureStream(20) };
}
const timers: ReturnType<typeof setInterval>[] = [];
afterEach(() => timers.splice(0).forEach(clearInterval));

describe('what viewers of a stream see', () => {
	it('draws the table: a number for whoever said no, a camera for whoever sends one', async () => {
		await page.viewport(1280, 720);
		const screen = render(StreamView, {
			view: game(),
			code: '482913',
			media: [camera('m1', 'teal'), camera('stranger', 'red')],
			stats: () => undefined
		});
		const seats = screen.getByTestId('stream-seat');
		await expect.poll(() => seats.elements().length).toBe(8);
		await expect.element(seats.nth(4)).toHaveTextContent('5 Player 5');
		await expect.element(seats.nth(5)).toHaveTextContent('F Fay');
		// A camera nobody at the table is matched to is never drawn.
		await expect.poll(() => document.querySelectorAll('video').length).toBe(1);
		expect(seats.nth(0).element().querySelector('video')).not.toBeNull();
		await expect.element(screen.getByText('6 alive, 1 ghost vote')).toBeVisible();
		await expect.element(screen.getByTestId('stream-storyteller')).toHaveTextContent('Morgan');
	});

	it('shows a vote in either layout, and the night', async () => {
		await page.viewport(1280, 720);
		const screen = render(StreamView, {
			view: game({ vote }),
			code: '482913',
			media: [],
			stats: () => undefined
		});
		await expect.element(screen.getByTestId('nomination-vote')).toBeVisible();
		await screen.rerender({ view: game({ vote, layout: 'rows' }) });
		const now = screen.getByTestId('stream-now');
		await expect.element(now).toHaveTextContent('Dev nominates Gus 2 votes, 3 needed');
		await expect.poll(() => screen.getByTestId('stream-seat').elements().length).toBe(9);
		await screen.rerender({ view: game({ layout: 'rows', asleep: true }) });
		await expect.element(now).toHaveTextContent('The town is asleep');
		await screen.rerender({ view: game({ asleep: true }) });
		await expect.element(screen.getByText('The town is asleep')).toBeVisible();
	});

	it('shows an election game’s tracks', async () => {
		const council = electionRules('crooked-council');
		await page.viewport(1280, 720);
		const view = game({
			storyteller: undefined,
			script: undefined,
			board: undefined,
			party: { kind: council.id, file: council },
			election: {
				round: 4,
				phase: 'vote',
				leader: 3,
				nominated: [6],
				voted: [],
				quests: [],
				failed: 1,
				enacted: { crooked: 2 },
				deck: 8,
				discard: 5
			}
		});
		const screen = render(StreamView, { view, code: '482913', media: [], stats: () => undefined });
		await expect.element(screen.getByTestId('election-tracks')).toBeVisible();
		await expect.element(screen.getByTestId('stream-title')).toHaveTextContent('Crooked Council');
		await expect.element(screen.getByText('8 players')).toBeVisible();
	});

	it.each(['table', 'rows'] as const)('shows chat’s guesses by each seat, %s', async (layout) => {
		await page.viewport(1280, 720);
		const chat = { title: 'Who is evil?', voters: 214, shares: { s4: 41, s5: 14 } };
		const screen = render(StreamView, {
			view: game({ layout, chat }),
			code: '482913',
			media: [],
			stats: () => undefined
		});
		const shares = screen.getByTestId('chat-share');
		await expect.element(shares.first()).toHaveTextContent('41%');
		await expect.element(shares.last()).toHaveTextContent('14%');
		await expect.element(shares.first()).toHaveAttribute('data-most');
		await expect.element(shares.last()).not.toHaveAttribute('data-most');
		await expect.element(screen.getByTestId('stream-chat')).toHaveTextContent('Type !guess');
	});
});
