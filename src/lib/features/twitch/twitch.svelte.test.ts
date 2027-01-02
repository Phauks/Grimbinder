import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type {
	StreamClientMessage,
	StreamGame,
	StreamStatus
} from '#lib/core/stream/stream-protocol.ts';
import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
import { readPanel } from '#lib/core/twitch/panel.ts';
import { PANEL_KEY_API } from '#lib/core/twitch/panel-key.ts';
import { ChatReader } from './chat-reader.ts';
import StreamedOnTwitch from './StreamedOnTwitch.svelte';
import { prediction } from './prediction.ts';
import TwitchChoicesList from './TwitchChoices.svelte';
import { twitch, type TwitchChoices } from './twitch-account.svelte.ts';
import { ViewerPanel } from './viewer-panel.ts';
import WhoWonDialog from './WhoWonDialog.svelte';

const LEFT = 'grim-games:twitch-sign-in:v1';
const KEPT = 'grim-games:twitch:v1';

/** Twitch as its documents describe it: what the app asked of it, and what it answers. */
class FakeTwitch {
	asked: { path: string; body: Record<string, unknown> }[] = [];
	/** What the channel is to Twitch: '' for one that isn't an affiliate. */
	channel = 'affiliate';
	/** Keys it no longer takes. */
	stale = new Set<string>();
	refuses = false;
	/** It answers a request for a prediction once this has come. */
	slow?: Promise<void>;
	/** What it answers the viewer panel's game with. */
	panel = 204;
	/** Its own, so what the last test's panel still had to send isn't taken for this one's. */
	readonly panelKey = crypto.randomUUID();
	scopes = [
		'user:read:chat',
		'user:write:chat',
		'channel:manage:predictions',
		'channel:manage:broadcast'
	];

	fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
		const url = new URL(String(input), location.origin);
		const path = url.pathname.replace(/^\/(oauth2|helix)\//, '');
		const raw = init?.body;
		const body =
			raw instanceof URLSearchParams
				? Object.fromEntries(raw)
				: raw
					? (JSON.parse(String(raw)) as Record<string, unknown>)
					: {};
		const key = new Headers(init?.headers).get('Authorization')?.split(' ')[1];
		if (path.startsWith('extensions/') && key !== this.panelKey)
			return new Response(null, { status: 204 });
		this.asked.push({ path, body });
		if (key && this.stale.has(key)) return new Response('{}', { status: 401 });
		if (path === 'validate')
			return Response.json({ user_id: '42', login: 'morgan_tells', scopes: this.scopes });
		if (path === 'token')
			return this.refuses
				? new Response('{}', { status: 400 })
				: Response.json({ access_token: 'new-key', refresh_token: 'new-refresh' });
		if (path === 'extensions/pubsub' || path === 'extensions/configurations')
			return new Response(null, { status: this.panel });
		if (url.pathname === PANEL_KEY_API)
			return Response.json({ key: this.panelKey, until: Date.now() + 3_600_000 });
		if (path === 'users') return Response.json({ data: [{ broadcaster_type: this.channel }] });
		if (path === 'predictions' && init?.method === 'POST') {
			await this.slow;
			const asked = body.outcomes as { title: string }[];
			const outcomes = asked.map(({ title }) => ({ id: `${title} wins` }));
			return Response.json({ data: [{ id: 'p1', outcomes }] });
		}
		return Response.json({}, { status: path.startsWith('eventsub') ? 202 : 200 });
	};
	bodies = (path: string) => this.asked.filter((a) => a.path === path).map((a) => a.body);
}

/** The chat's connection, driven by the test. */
class FakeSocket extends EventTarget {
	static all: FakeSocket[] = [];
	closed = false;
	readonly url: string;
	constructor(url: string) {
		super();
		this.url = url;
		FakeSocket.all.push(this);
	}
	close() {
		if (this.closed) return;
		this.closed = true;
		this.dispatchEvent(new Event('close'));
	}
	say(type: string, payload: unknown = {}) {
		const data = JSON.stringify({ metadata: { message_type: type }, payload });
		this.dispatchEvent(new MessageEvent('message', { data }));
	}
	welcome = (id = 's1') =>
		this.say('session_welcome', { session: { id, keepalive_timeout_seconds: 10 } });
	chat = (viewer: string, text: string) =>
		this.say('notification', { event: { chatter_user_id: viewer, message: { text } } });
}

let there: FakeTwitch;
beforeEach(() => {
	there = new FakeTwitch();
	FakeSocket.all = [];
	vi.stubGlobal('fetch', there.fetch);
	vi.stubGlobal('WebSocket', FakeSocket);
});
afterEach(async () => {
	await twitch.disconnect();
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

/** Back from Twitch's page, with what was asked for. */
async function connected(choices: Partial<TwitchChoices> = { guesses: true }) {
	localStorage.setItem(LEFT, JSON.stringify({ verifier: 'v', state: 'mine', choices }));
	expect(await twitch.finish(new URLSearchParams('code=c&state=mine'))).toBe(true);
}

describe('connecting', () => {
	it('keeps the account on this device, and Disconnect forgets it here and there', async () => {
		await connected();
		expect(twitch.login).toBe('morgan_tells');
		expect(there.bodies('token')[0]).toMatchObject({ code: 'c', code_verifier: 'v' });
		expect(localStorage.getItem(LEFT)).toBeNull();
		await twitch.disconnect();
		expect(twitch.login).toBeUndefined();
		expect(localStorage.getItem(KEPT)).toBeNull();
		expect(there.bodies('revoke')).toMatchObject([{ token: 'new-key' }]);
	});

	it('takes no answer it didn’t ask for, nor one that was refused', async () => {
		expect(await twitch.finish(new URLSearchParams('code=c&state=mine'))).toBe(false);
		localStorage.setItem(LEFT, JSON.stringify({ verifier: 'v', state: 'mine', choices: {} }));
		expect(await twitch.finish(new URLSearchParams('code=c&state=other'))).toBe(false);
		localStorage.setItem(LEFT, JSON.stringify({ verifier: 'v', state: 'mine', choices: {} }));
		expect(await twitch.finish(new URLSearchParams('error=access_denied&state=mine'))).toBe(false);
		expect(there.asked).toEqual([]);
	});

	it('gets a new key when the old one runs out, and lets go when Twitch gives none', async () => {
		await connected();
		there.stale.add('new-key');
		// The new key is the same one here, so Twitch refuses it again: asked once, not for ever.
		expect((await twitch.ask('POST', 'chat/messages', () => ({})))?.status).toBe(401);
		expect(there.bodies('token')).toHaveLength(2);
		there.refuses = true;
		expect(await twitch.ask('POST', 'chat/messages', () => ({}))).toBeUndefined();
		expect(twitch.login).toBeUndefined();
	});
});

describe('reading the chat', () => {
	it('asks for the streamer’s own chat, moves when told to, and connects again', async () => {
		await connected();
		vi.useFakeTimers();
		const heard: string[] = [];
		const reader = new ChatReader((viewer, text) => heard.push(`${viewer}: ${text}`));
		const [first] = FakeSocket.all;
		first.welcome();
		await vi.waitFor(() => expect(there.bodies('eventsub/subscriptions')).toHaveLength(1));
		expect(there.bodies('eventsub/subscriptions')[0]).toMatchObject({
			type: 'channel.chat.message',
			condition: { broadcaster_user_id: '42', user_id: '42' },
			transport: { method: 'websocket', session_id: 's1' }
		});
		first.chat('v1', '!evil Dev');
		expect(heard).toEqual(['v1: !evil Dev']);

		for (const elsewhere of ['wss://moved.example/ws', 'wss://eventsub.wss.twitch.tv/other'])
			first.say('session_reconnect', { session: { reconnect_url: elsewhere } });
		expect(FakeSocket.all).toHaveLength(1);
		const moved = 'wss://eventsub.wss.twitch.tv/ws?challenge=a1&id=b2';
		first.say('session_reconnect', { session: { reconnect_url: moved } });
		expect(FakeSocket.all[1].url).toBe(moved);
		expect(first.closed).toBe(false);
		FakeSocket.all[1].welcome('s1');
		expect(first.closed).toBe(true);
		expect(there.bodies('eventsub/subscriptions')).toHaveLength(1);

		// Nothing heard for longer than Twitch promises: a new connection asks again.
		await vi.advanceTimersByTimeAsync(17_000);
		expect(FakeSocket.all).toHaveLength(3);
		reader.stop();
		await vi.advanceTimersByTimeAsync(120_000);
		expect(FakeSocket.all).toHaveLength(3);
	});
});

/** A new one for each game streamed: the app goes on with the last one in the same room. */
let room = 482_900;

/** This device streams a game, as its call tells it. */
function streaming() {
	const sent: StreamClientMessage[] = [];
	const call = $state({
		you: 'me',
		code: `${++room}`,
		stream: {
			type: 'stream-status',
			on: true,
			game: true,
			me: { voice: false, camera: false },
			live: { by: 'me', name: 'Morgan', at: 1, layout: 'table' }
		} as Partial<StreamStatus>,
		streamGame: {
			type: 'stream-game',
			now: { kind: 'night', number: 1 },
			seats: ['Dev', undefined, 'Fay', 'Gus', 'Hal'].map((name, i) => ({
				seatId: 'abcde'[i],
				number: i + 1,
				dead: false,
				...(name && { name })
			}))
		} as StreamGame,
		streamOwn: (message: StreamClientMessage) => sent.push(message)
	});
	render(StreamedOnTwitch, { call: call as unknown as VoiceCall });
	return { sent, call };
}

describe('chat on a streamed game', () => {
	it('sends the room totals alone, never who said what', async () => {
		await connected();
		const { sent } = streaming();
		await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(1));
		expect(sent).toMatchObject([{ type: 'stream-chat', chat: { when: 'live', voters: 0 } }]);
		const [socket] = FakeSocket.all;
		socket.chat('viewer-1', '!evil dev');
		socket.chat('viewer-1', '!evil 2');
		socket.chat('viewer-2', '!evil dev');
		socket.chat('viewer-3', 'nothing to count');
		await vi.waitFor(() => expect(sent).toHaveLength(2), { timeout: 5000 });
		expect(sent[1]).toMatchObject({ chat: { voters: 2, seats: { a: 1, b: 1 } } });
		expect(JSON.stringify(sent)).not.toContain('viewer');
	});

	it('guesses who will win a game with no board, and answers !game with its name', async () => {
		await connected({ guesses: true, script: true, panel: true });
		const { sent, call } = streaming();
		call.streamGame = { type: 'stream-game', party: 'Hearts', seats: call.streamGame.seats };
		await vi.waitFor(() => expect(FakeSocket.all.at(-1)?.closed).toBe(false));
		await vi.waitFor(() =>
			expect(sent.at(-1)).toMatchObject({ chat: { title: 'Who will win?', voters: 0 } })
		);
		const socket = FakeSocket.all.at(-1)!;
		socket.chat('viewer-1', '!guess dev');
		socket.chat('viewer-2', '!game');
		await vi.waitFor(() => expect(sent.at(-1)).toMatchObject({ chat: { seats: { a: 1 } } }), 5000);
		await vi.waitFor(() => expect(there.bodies('chat/messages')).toHaveLength(1));
		expect(there.bodies('chat/messages')[0].message).toMatch(/^Hearts: .*\/play$/);
		await vi.waitFor(async () => {
			const last = there.bodies('extensions/pubsub').at(-1);
			const shown = await readPanel(String(last?.message));
			expect(shown).toMatchObject({ party: 'Hearts', votes: [], guess: 'Who will win?' });
		}, 5000);
	});

	it('predicts which player wins a game with no board, naming only who said yes', async () => {
		await connected({ predict: true });
		const { call } = streaming();
		const party = { type: 'stream-game' as const, party: '', seats: call.streamGame.seats };
		call.streamGame = party;
		await vi.waitFor(() => expect(twitch.login).toBeDefined());
		expect(there.bodies('predictions')).toEqual([]);
		const later = Date.now() + 61_000;
		vi.spyOn(Date, 'now').mockImplementation(() => later);
		call.streamGame = { ...party };
		await vi.waitFor(() => expect(there.bodies('predictions')).toHaveLength(1));
		expect(there.bodies('predictions')[0]).toMatchObject({
			title: 'Who wins this game?',
			outcomes: ['Dev', 'Player 2', 'Fay', 'Gus', 'Hal'].map((title) => ({ title }))
		});
		// The stream ends with nobody saying who won: everyone gets their points back.
		await vi.waitFor(() => expect(prediction.runs(call.code)).toBe(true));
		call.stream = { type: 'stream-status', on: true, game: true };
		await vi.waitFor(() => expect(there.bodies('predictions')).toHaveLength(2));
		expect(there.bodies('predictions')[1]).toMatchObject({ id: 'p1', status: 'CANCELED' });
		vi.restoreAllMocks();
	});

	it('ends a prediction that names someone who takes their yes back', async () => {
		await connected({ predict: true });
		const { call } = streaming();
		const party = { type: 'stream-game' as const, party: 'Hearts', seats: call.streamGame.seats };
		call.streamGame = party;
		await vi.waitFor(() => expect(there.asked.length).toBeGreaterThan(0));
		const later = Date.now() + 61_000;
		vi.spyOn(Date, 'now').mockImplementation(() => later);
		call.streamGame = { ...party };
		await vi.waitFor(() => expect(prediction.runs(call.code)).toBe(true));
		call.streamGame = {
			...party,
			seats: party.seats.map(({ name, ...seat }) => (name === 'Dev' ? seat : { name, ...seat }))
		};
		await vi.waitFor(() => expect(there.bodies('predictions')).toHaveLength(2));
		expect(there.bodies('predictions')[1]).toMatchObject({ id: 'p1', status: 'CANCELED' });
		vi.restoreAllMocks();
	});

	it('ends one left from before a reload once someone it names said no since', async () => {
		await connected({ predict: true });
		// The room the next stream gets.
		await prediction.open(`${room + 1}`, 'Who wins this game?', [
			{ id: 'a', name: 'Dev', person: true },
			{ id: 'b', name: 'Player 2' }
		]);
		const { call } = streaming();
		const party = { type: 'stream-game' as const, party: 'Hearts', seats: call.streamGame.seats };
		call.streamGame = party;
		await new Promise((done) => setTimeout(done, 100));
		expect(prediction.runs(call.code)).toBe(true);
		call.streamGame = {
			...party,
			seats: party.seats.map((seat) => ({ ...seat, name: undefined }))
		};
		await vi.waitFor(() => expect(there.bodies('predictions')).toHaveLength(2));
		expect(there.bodies('predictions')[1]).toMatchObject({ id: 'p1', status: 'CANCELED' });
	});

	it('ends one whose person says no while Twitch is still answering', async () => {
		await connected({ predict: true });
		let answer = () => {};
		there.slow = new Promise((done) => (answer = done));
		const opened = prediction.open('482915', 'Who wins this game?', [
			{ id: 'a', name: 'Dev', person: true },
			{ id: 'b', name: 'Player 2' }
		]);
		const kept = prediction.keepNamed('482915', []);
		await vi.waitFor(() => expect(there.bodies('predictions')).toHaveLength(1));
		answer();
		await Promise.all([opened, kept]);
		expect(there.bodies('predictions')[1]).toMatchObject({ id: 'p1', status: 'CANCELED' });
		expect(prediction.runs('482915')).toBe(false);
	});

	it('settles on who the streamer says won as they end the stream', async () => {
		await connected({ predict: true });
		await prediction.open('482914', 'Who wins this game?', [
			{ id: 'a', name: 'Dev' },
			{ id: 'b', name: 'Player 2' }
		]);
		const ended = vi.fn();
		const seats = [
			{ seatId: 'a', number: 1, dead: false, name: 'Dev' },
			{ seatId: 'b', number: 2, dead: false }
		];
		const screen = render(WhoWonDialog, { open: true, room: '482914', seats, onend: ended });
		const end = screen.getByRole('button', { name: 'End stream' });
		await expect.element(end).toBeDisabled();
		await screen.getByText('Player 2', { exact: true }).click();
		await end.click();
		expect(ended).toHaveBeenCalledOnce();
		await vi.waitFor(() => expect(there.bodies('predictions')).toHaveLength(2));
		expect(there.bodies('predictions')[1]).toMatchObject({
			status: 'RESOLVED',
			winning_outcome_id: 'Player 2 wins'
		});
	});

	it('posts the guesses once the game is over, for a streamer who waits until then', async () => {
		await connected({ guesses: true, when: 'end' });
		const { call } = streaming();
		await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(1));
		FakeSocket.all[0].chat('viewer-1', '!evil dev');
		call.stream = { over: {} };
		await vi.waitFor(() => expect(there.bodies('chat/messages')).toHaveLength(1));
		expect(there.bodies('chat/messages')[0]).toEqual({
			broadcaster_id: '42',
			sender_id: '42',
			message: 'Chat’s guesses: Dev 100%'
		});
	});

	it('opens a prediction on the first day and settles it on who won', async () => {
		await connected({ predict: true });
		const { call } = streaming();
		await new Promise((done) => setTimeout(done, 300));
		expect(there.bodies('predictions')).toEqual([]);
		call.streamGame = { ...call.streamGame, now: { kind: 'day', number: 1 } };
		await vi.waitFor(() => expect(there.bodies('predictions')).toHaveLength(1));
		expect(there.bodies('predictions')[0]).toMatchObject({
			title: 'Who wins this game?',
			outcomes: [{ title: 'Good' }, { title: 'Evil' }]
		});
		call.streamGame = { ...call.streamGame, now: { kind: 'day', number: 2 } };
		await vi.waitFor(() => expect(prediction.runs(String(room))).toBe(true));
		call.stream = { over: { winner: 'evil' as never } };
		await vi.waitFor(() => expect(there.bodies('predictions')).toHaveLength(2));
		expect(there.bodies('predictions')[1]).toMatchObject({
			id: 'p1',
			status: 'RESOLVED',
			winning_outcome_id: 'Evil wins'
		});
		expect(prediction.runs(String(room))).toBe(false);
	});

	it('says nothing after the game once the stream was ended before it', async () => {
		await connected({ guesses: true, when: 'end', marks: true });
		const { call } = streaming();
		await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(1));
		FakeSocket.all[0].chat('viewer-1', '!evil dev');
		call.stream = { on: true };
		await vi.waitFor(() => expect(FakeSocket.all[0].closed).toBe(true));
		call.stream = { over: {} };
		await new Promise((done) => setTimeout(done, 300));
		expect(there.bodies('chat/messages')).toEqual([]);
		expect(there.bodies('streams/markers')).toEqual([]);
	});

	it('gives the points back when the streamer disconnects', async () => {
		await connected({ predict: true });
		const teams = ['Good', 'Evil'].map((name) => ({ id: name.toLowerCase(), name }));
		await prediction.open('482913', 'Who wins?', teams);
		await prediction.cancel();
		expect(there.bodies('predictions')[1]).toMatchObject({ id: 'p1', status: 'CANCELED' });
		expect(prediction.runs('482913')).toBe(false);
		await prediction.cancel();
		expect(there.bodies('predictions')).toHaveLength(2);
	});

	it('gives the points back when nobody is said to have won', async () => {
		await connected({ predict: true });
		const teams = [
			{ id: 'good', name: 'Good' },
			{ id: 'evil', name: 'Evil' }
		];
		await prediction.open('482913', 'Who wins?', teams);
		await prediction.settle('another room', 'good');
		await prediction.settle('482913', undefined);
		expect(there.bodies('predictions').slice(1)).toMatchObject([{ id: 'p1', status: 'CANCELED' }]);
	});

	it('marks what happens, by the names the page shows', async () => {
		await connected({ marks: true });
		const { call } = streaming();
		await vi.waitFor(() => expect(call.streamGame).toBeDefined());
		await new Promise((done) => setTimeout(done, 300));
		const seats = call.streamGame.seats.map((s) => ({ ...s, dead: s.number < 3 }));
		call.streamGame = { ...call.streamGame, seats, now: { kind: 'day', number: 1 } };
		await vi.waitFor(() => expect(there.bodies('streams/markers')).toHaveLength(1));
		expect(there.bodies('streams/markers')[0]).toEqual({
			user_id: '42',
			description: 'Day 1, Dev died, and Player 2 died'
		});
	});
});

describe('the viewer panel', () => {
	const shownIn = (body: Record<string, unknown>) =>
		readPanel(String(body.message ?? body.content));

	it('is sent the game, by names the page shows, and emptied when the stream ends', async () => {
		await connected({ panel: true });
		const { call } = streaming();
		await vi.waitFor(() => expect(there.bodies('extensions/pubsub')).toHaveLength(1));
		const [said] = there.bodies('extensions/pubsub');
		expect(said).toMatchObject({ target: ['broadcast'], broadcaster_id: '42' });
		const game = await shownIn(said);
		expect(game).toMatchObject({ phase: 'Night 1', votes: [] });
		expect(game?.seats.slice(0, 2)).toEqual([{ number: 1, name: 'Dev' }, { number: 2 }]);
		const [kept] = there.bodies('extensions/configurations');
		expect(kept).toMatchObject({ segment: 'broadcaster', broadcaster_id: '42', version: '1' });
		expect(await shownIn(kept)).toEqual(game);

		call.streamGame = {
			...call.streamGame,
			now: { kind: 'day', number: 1 },
			vote: { nominee: 'b', votes: 2, needed: 3 }
		};
		await vi.waitFor(() => expect(there.bodies('extensions/pubsub')).toHaveLength(2), 3000);
		expect((await shownIn(there.bodies('extensions/pubsub')[1]))?.votes).toEqual([
			{ seat: 2, when: 'Day 1', votes: 2, needed: 3 }
		]);
		// One key does for all of it.
		expect(there.asked.filter((a) => a.path === PANEL_KEY_API)).toHaveLength(1);

		call.stream = { over: {} };
		await vi.waitFor(() => expect(there.bodies('extensions/pubsub')).toHaveLength(3), 3000);
		expect(await shownIn(there.bodies('extensions/pubsub')[2])).toBeUndefined();
	});

	it('takes a name off at once when its yes is taken back', async () => {
		await connected({ panel: true, marks: true });
		const { call } = streaming();
		await vi.waitFor(() => expect(there.bodies('extensions/pubsub')).toHaveLength(1));
		const seats = call.streamGame.seats.map(({ name, ...s }) =>
			s.number === 1 ? s : { ...s, ...(name && { name }) }
		);
		call.streamGame = { ...call.streamGame, seats };
		await vi.waitFor(() => expect(there.bodies('extensions/pubsub')).toHaveLength(2), 3000);
		expect((await shownIn(there.bodies('extensions/pubsub')[1]))?.seats[0]).toEqual({ number: 1 });
		call.streamGame = {
			...call.streamGame,
			seats: seats.map((s) => ({ ...s, dead: s.number === 1 }))
		};
		await vi.waitFor(() => expect(there.bodies('streams/markers')).toHaveLength(1));
		expect(there.bodies('streams/markers')[0]).toMatchObject({ description: 'Player 1 died' });
	});

	it('is emptied when the streamer disconnects', async () => {
		await connected({ panel: true });
		streaming();
		await vi.waitFor(() => expect(there.bodies('extensions/pubsub')).toHaveLength(1));
		await twitch.disconnect();
		await vi.waitFor(() => expect(there.bodies('extensions/configurations')).toHaveLength(2), 7000);
		for (const path of ['extensions/pubsub', 'extensions/configurations']) {
			const last = there.bodies(path).at(-1)!;
			expect(last.broadcaster_id).toBe('42');
			expect(await shownIn(last)).toBeUndefined();
		}
	}, 10_000);

	it('is emptied as the page closes, and only if it held a game', async () => {
		await connected({ panel: true });
		const panel = new ViewerPanel();
		panel.leave();
		expect(there.bodies('extensions/pubsub')).toEqual([]);
		await panel.show({ seats: [{ number: 1 }], votes: [] });
		await vi.waitFor(() => expect(there.bodies('extensions/configurations')).toHaveLength(1));
		panel.leave();
		for (const path of ['extensions/pubsub', 'extensions/configurations']) {
			expect(there.bodies(path)).toHaveLength(2);
			expect(await shownIn(there.bodies(path)[1])).toBeUndefined();
		}
	});

	it('hears again of a game that goes on unchanged', async () => {
		await connected({ panel: true });
		vi.useFakeTimers();
		const panel = new ViewerPanel();
		await panel.show({ phase: 'Day 1', seats: [{ number: 1 }], votes: [] });
		await vi.advanceTimersByTimeAsync(6000);
		await panel.renew();
		await vi.advanceTimersByTimeAsync(6000);
		const sent = there.bodies('extensions/configurations');
		expect(sent).toHaveLength(2);
		const [first, again] = [await shownIn(sent[0]), await shownIn(sent[1])];
		expect(again).toMatchObject({ phase: 'Day 1' });
		expect(again!.at).toBeGreaterThan(first!.at);
		await panel.show(undefined);
		await vi.advanceTimersByTimeAsync(6000);
		await panel.renew();
		await vi.advanceTimersByTimeAsync(6000);
		expect(there.bodies('extensions/configurations')).toHaveLength(3);
		panel.stop();
	});

	it('tries again when Twitch can’t take it, with the newest game alone', async () => {
		await connected({ panel: true });
		vi.useFakeTimers();
		there.panel = 503;
		const panel = new ViewerPanel();
		const seats = [{ number: 1 }];
		await panel.show({ phase: 'Night 1', seats, votes: [] });
		await vi.waitFor(() => expect(there.bodies('extensions/pubsub')).toHaveLength(1));
		await panel.show({ phase: 'Day 1', seats, votes: [] });
		there.panel = 204;
		await vi.advanceTimersByTimeAsync(21_000);
		const sent = there.bodies('extensions/pubsub');
		expect(sent).toHaveLength(2);
		expect((await shownIn(sent[1]))?.phase).toBe('Day 1');
		panel.stop();
	});
});

describe('predictions', () => {
	it('stay off for a channel Twitch keeps them from', async () => {
		await connected();
		there.channel = '';
		const screen = render(TwitchChoicesList);
		const predict = screen.getByRole('checkbox', { name: 'Predict who wins' });
		await screen.getByText('Predict who wins').click();
		await vi.waitFor(() => expect(there.bodies('users')).toHaveLength(1));
		await expect.element(predict).not.toBeChecked();
		there.channel = 'affiliate';
		await screen.getByText('Predict who wins').click();
		await expect.element(predict).toBeChecked();
		expect(twitch.choices.predict).toBe(true);
	});
});
