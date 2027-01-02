/**
 * Streaming a game (plan M175; rules in src/lib/core/stream): the room keeps who allowed it, who
 * streams it and who said yes, and tells everyone. The page a streamer opens in OBS joins with
 * the link's secret, gets the view stream-view.ts builds for it, and is sent sound and pictures
 * on a call session of its own, kept apart from the call's people so nobody there sees it. On
 * someone's own computer (call-host.ts) those are locked, and it gets the keys to no others.
 * Off without STREAM_VIEW (wrangler.jsonc), so a server can go without streaming.
 */
import {
	followRoom,
	leaveStream,
	newStreamState,
	streamAmong,
	STREAM_SCREENS,
	streamedSpeakers,
	type StreamedRoom,
	type StreamLink,
	type StreamState
} from '../src/lib/core/stream/stream-rules.ts';
import { shownChat, streamGame } from '../src/lib/core/stream/stream-chat.ts';
import type { StreamServerMessage, StreamStatus } from '../src/lib/core/stream/stream-protocol.ts';
import { streamedTable } from '../src/lib/core/stream/stream-table.ts';
import { streamView, townAsleep } from '../src/lib/core/stream/stream-view.ts';
import {
	everyTown,
	inTown,
	severalTowns,
	townCount
} from '../src/lib/core/sync/room-game-towns.ts';
import {
	isCamera,
	nextUnclosedRetry,
	unclosedAgain
} from '../src/lib/core/sync/room-voice-pulls.ts';
import type { VoiceServerMessage } from '../src/lib/core/sync/room-voice-protocol.ts';
import {
	carriesPeople,
	STORYTELLER,
	type MediaKind,
	type VoiceState
} from '../src/lib/core/sync/room-voice.ts';
import type { RoomState, ScriptView } from '../src/lib/core/sync/room.ts';
import { callHostId } from './call-host.ts';
import type { Sfu } from './realtime-sfu.ts';
import { tableName } from './room-table.ts';
import { accountOn, changedSeats, NO_ACCOUNT } from './record/seat-accounts.ts';
import { closeSocket, sendText, type Attachment } from './room-sockets.ts';
import { stopSending, syncOne, type SfuState, type SyncFor } from './room-voice-sync.ts';
import { namesOf } from './room-voice-roster.ts';
import { speakerOf } from './room-voice-sockets.ts';
import { callTown, heardIn, speakerTown } from './room-voice-towns.ts';
import { townContext } from './town-context.ts';
import { chatOf, forgetChat, tellStreamer } from './room-stream-chat.ts';
import { copyNotes, forgetStreamed, noteConsents, noteStreamed } from './stream-notes.ts';

export interface StreamEnv {
	/** `on` where games can be streamed. */
	STREAM_VIEW?: string;
	/** Where each yes is kept for its 30 days, beside the recordings' (its lifecycle rule). */
	RECORDINGS?: R2Bucket;
}

export interface StreamHost {
	ctx: DurableObjectState;
	env: StreamEnv;
}

const STATE_KEY = 'voice-stream';
/** The file this game's yeses are kept in. */
const FILE_KEY = 'voice-stream-file';
/** The account each person said yes, or started the stream, as; by speaker. */
const ACCOUNTS_KEY = 'voice-stream-accounts';
/** The pages' own sessions on the SFU, by page. */
const PAGES_KEY = 'voice-stream-pages';

export const streamAvailable = (env: StreamEnv): boolean => env.STREAM_VIEW === 'on';

/**
 * What of the room its stream follows: a game with no Storyteller has an id of its own, and so has
 * an open table, which is never over and ends its stream by being put away.
 */
function streamedRoom(room: RoomState): StreamedRoom {
	const table = streamedTable(room);
	if (table) return { gameId: table, over: false, host: room.hostKeyHash };
	const towns = everyTown(room);
	// With several towns it is one stream of them all, so moving between them never ends it.
	const gameId = severalTowns(room)
		? towns.map((town) => town.gameId).join('+')
		: room.party
			? room.party.game?.gameId
			: room.gameId;
	const over = towns.every((town) => town.ended?.gameId === (town.party?.game ?? town).gameId);
	return {
		...(gameId && { gameId }),
		over: !!gameId && over,
		host: room.hostKeyHash
	};
}

/** The stream as it stands in the room now, with nothing kept from an earlier game or person. */
function current(state: StreamState, room: RoomState, now: number): StreamState {
	const here = new Set([STORYTELLER, ...room.members.map((m) => m.memberId)]);
	let next = followRoom(state, streamedRoom(room));
	const known = [next.link?.by, ...next.optedIn, ...next.cameras];
	for (const speaker of new Set(known))
		if (speaker !== undefined && !here.has(speaker)) next = leaveStream(next, speaker, now);
	return next;
}

/** The room's stream now; `undefined` when nobody ever allowed one here. */
async function loadStream(
	storage: DurableObjectStorage,
	room: RoomState
): Promise<StreamState | undefined> {
	const state = await storage.get<StreamState>(STATE_KEY);
	return state && current(state, room, Date.now());
}

/** The link the game is streamed through now. */
export async function linkOf(
	storage: DurableObjectStorage,
	room: RoomState
): Promise<StreamLink | undefined> {
	return (await loadStream(storage, room))?.link;
}

/** The name of whoever streams the game now, for the join screen; empty when they gave none. */
export async function streamerOf(
	storage: DurableObjectStorage,
	room: RoomState
): Promise<string | undefined> {
	const by = (await linkOf(storage, room))?.by;
	return by && (namesOf(room)[by] ?? '');
}

/** The town the stream shows, as the room and the call have it; the whole of both with one game. */
function shownTown(
	ctx: DurableObjectState,
	room: RoomState,
	voice: VoiceState | undefined,
	state: StreamState
) {
	const { by = STORYTELLER, town: chosen } = state.link ?? {};
	const follows = chosen === undefined || chosen >= townCount(room);
	const at = callTown(room, follows ? speakerTown(ctx, room, by, voice) : chosen);
	const isHere = (who: string) => speakerTown(ctx, room, who, voice) === at.town;
	return {
		...at,
		voice: heardIn(voice, at.town),
		state: severalTowns(room) ? streamAmong(state, isHere) : state
	};
}

/** Applies `change` to the stream, keeps it and tells everyone; `true` when anything changed. */
export async function changeStream(
	host: StreamHost,
	room: RoomState,
	change: (state: StreamState) => StreamState = (state) => state
): Promise<boolean> {
	const { ctx } = host;
	const saved = await ctx.storage.get<StreamState>(STATE_KEY);
	const next = change(current(saved ?? newStreamState(), room, Date.now()));
	if (next === saved) return false;
	await ctx.storage.put(STATE_KEY, next);
	if (saved?.link && saved.link.hash !== next.link?.hash) {
		closePages(ctx);
		await forgetChat(ctx.storage);
	}
	tellStatus(ctx, room, next);
	await keepConsents(host, saved, next);
	return true;
}

/**
 * The room's game, people or Storyteller changed: the stream follows. Before the call is synced,
 * so nobody's voice from the last game is sent on.
 */
export async function followStream(host: StreamHost, room: RoomState): Promise<void> {
	if (!(await host.ctx.storage.get(STATE_KEY))) return;
	await changeStream(host, room);
	copyNotes(host);
}

/** Each yes and each streamer's agreement, for 30 days: the room itself forgets the game. */
async function keepConsents(
	host: StreamHost,
	saved: StreamState | undefined,
	{ game, consents, agreements }: StreamState
): Promise<void> {
	const { storage } = host.ctx;
	if (!host.env.RECORDINGS || !game || !(consents.length || agreements.length)) return;
	if (saved?.consents === consents && saved.agreements === agreements) return;
	let file = await storage.get<{ game: string; id: string }>(FILE_KEY);
	if (file?.game !== game) {
		file = { game, id: crypto.randomUUID() };
		await storage.put(FILE_KEY, file);
	}
	await noteConsents(host, file.id, { consents, agreements });
}

/** Tells everyone in the room, or only `to`, whether the game streams, and their own choices. */
function tellStatus(
	ctx: DurableObjectState,
	room: RoomState,
	state: StreamState,
	to?: WebSocket
): void {
	const { link } = state;
	const names = namesOf(room);
	for (const ws of to ? [to] : ctx.getWebSockets()) {
		const who = ws.deserializeAttachment() as Attachment | null;
		if (who?.role !== 'host' && who?.role !== 'player') continue;
		const speaker = who.role === 'host' ? STORYTELLER : who.memberId;
		const { ended } = inTown(room, speakerTown(ctx, room, speakerOf(who)));
		const status: StreamStatus = {
			type: 'stream-status',
			on: state.on,
			game: state.game !== undefined && !state.over,
			...(severalTowns(room) && { towns: townCount(room) }),
			...(link && {
				live: {
					by: link.by,
					name: names[link.by] ?? '',
					at: link.at,
					layout: link.layout,
					...(link.town !== undefined && { town: link.town })
				}
			}),
			me:
				who.role === 'host' && who.co
					? { voice: false, camera: false }
					: { voice: state.optedIn.includes(speaker), camera: state.cameras.includes(speaker) },
			...(state.over && { over: ended?.winner ? { winner: ended.winner } : {} })
		};
		sendText(ws, JSON.stringify(status));
	}
}

/**
 * Someone's choice, or the stream they started, is for the account they gave it as (`ws`). With a
 * `yes`, deleting that account finds this room.
 */
export async function noteAccount(
	host: StreamHost,
	ws: WebSocket,
	speaker: string,
	yes: boolean
): Promise<void> {
	const { ctx } = host;
	const accounts = (await ctx.storage.get<Record<string, string>>(ACCOUNTS_KEY)) ?? {};
	const now = accountOn(ctx, ws);
	if (accounts[speaker] !== now)
		await ctx.storage.put(ACCOUNTS_KEY, { ...accounts, [speaker]: now });
	if (yes && now !== NO_ACCOUNT) await noteStreamed(host, now);
}

/**
 * An account was deleted (account/delete.ts): its yes goes, and the stream it made. A new yes on
 * its sockets can't count (checkedChoice). `true` when the call has to follow.
 */
export async function streamAccountGone(
	host: StreamHost,
	room: RoomState,
	account: string
): Promise<boolean> {
	if (!streamAvailable(host.env) || account === NO_ACCOUNT) return false;
	const accounts = (await host.ctx.storage.get<Record<string, string>>(ACCOUNTS_KEY)) ?? {};
	const theirs = Object.keys(accounts).filter((speaker) => accounts[speaker] === account);
	await forgetStreamed(host, account);
	return (
		theirs.length > 0 &&
		changeStream(host, room, (state) =>
			theirs.reduce((next, speaker) => leaveStream(next, speaker, Date.now()), state)
		)
	);
}

/**
 * A device listens to the call (`voice-ready`): it is told, so a late joiner sees the mark too.
 * Should its person have signed in to another account, or in or out, since they said yes, that
 * yes and any stream of theirs go first. `true` when they did, so the call has to follow.
 */
export async function welcomeToStream(
	host: StreamHost,
	ws: WebSocket,
	speaker: string,
	room: RoomState
): Promise<boolean> {
	const { ctx, env } = host;
	if (!streamAvailable(env)) return false;
	const accounts = (await ctx.storage.get<Record<string, string>>(ACCOUNTS_KEY)) ?? {};
	const left =
		changedSeats(ctx, [speaker], accounts).length > 0 &&
		(await changeStream(host, room, (state) => leaveStream(state, speaker, Date.now())));
	tellStatus(ctx, room, (await loadStream(ctx.storage, room)) ?? newStreamState(), ws);
	return left;
}

/** The pages open now, leaving out one that is closing. */
function pageSockets(ctx: DurableObjectState): { ws: WebSocket; page: string }[] {
	return ctx.getWebSockets().flatMap((ws) => {
		const who = ws.deserializeAttachment() as Attachment | null;
		return who?.role === 'stream' && ws.readyState === WebSocket.OPEN
			? [{ ws, page: who.page }]
			: [];
	});
}

export function tellPage(ws: WebSocket, message: StreamServerMessage | VoiceServerMessage): void {
	sendText(ws, JSON.stringify(message));
}

/** The link no longer holds. What the pages are still sent stops with the call's next sync. */
function closePages(ctx: DurableObjectState): void {
	for (const { ws } of pageSockets(ctx)) {
		tellPage(ws, { type: 'stream-over' });
		closeSocket(ws, 1000, 'Stream over');
	}
}

/** What each page was last told, so it hears only of changes; forgotten when the room sleeps. */
const told = new WeakMap<WebSocket, string>();

/**
 * Tells the pages what the game shows now. Without `call` they leave it: it is off, or moves to
 * another computer or our servers, where they connect again once they are told of it.
 */
export async function tellPages(
	ctx: DurableObjectState,
	room: RoomState,
	voice: VoiceState | undefined,
	call = carriesPeople(voice)
): Promise<void> {
	// Its phones have left a call that is off, and a new one sends everything afresh.
	if (!call) await ctx.storage.delete(PAGES_KEY);
	const state = await loadStream(ctx.storage, room);
	if (!state?.link) return;
	const chat = await chatOf(ctx.storage, state.link);
	const shown = shownTown(ctx, room, voice, state);
	const { storage } = townContext(ctx, shown.town);
	const title = streamedTable(shown.room)
		? await tableName(storage)
		: (await storage.get<ScriptView>('script'))?.script.meta?.name;
	const view = streamView(shown.state, shown.room, shown.voice, Date.now(), title);
	if (!view) return;
	const game = streamGame(view);
	tellStreamer(ctx, state.link.by, game);
	const text = JSON.stringify({
		...view,
		call,
		...(chat && { chat: shownChat(chat, game) })
	});
	for (const { ws } of pageSockets(ctx)) {
		if (told.get(ws) === text) continue;
		told.set(ws, text);
		sendText(ws, text);
	}
}

/**
 * A page says hello with its link's secret, by its hash: let in while that is the link now and
 * there is room for its screen. `false` when it is turned away.
 */
export async function pageJoins(
	{ ctx, env }: StreamHost,
	ws: WebSocket,
	room: RoomState,
	hash: string
): Promise<boolean> {
	const state = streamAvailable(env) ? await loadStream(ctx.storage, room) : undefined;
	if (!state?.link || state.link.hash !== hash || pageSockets(ctx).length >= STREAM_SCREENS) {
		tellPage(ws, { type: 'stream-over' });
		closeSocket(ws, 4403, 'No such stream');
		return false;
	}
	ws.serializeAttachment({
		role: 'stream',
		page: `stream-${crypto.randomUUID()}`
	} satisfies Attachment);
	return true;
}

type Pages = Pick<SfuState, 'pubs' | 'pulls' | 'pending' | 'dirty' | 'unclosed' | 'onHost'>;

/** The pages' connections on what carries the call now, as `loadSfu` has everyone else's. */
export async function loadPages(ctx: DurableObjectState): Promise<Pages> {
	const onHost = callHostId(ctx);
	const kept = await ctx.storage.get<Pages>(PAGES_KEY);
	if (kept && kept.onHost === onHost) return kept;
	return { pubs: {}, pulls: {}, pending: {}, dirty: {}, ...(onHost && { onHost }) };
}

export const savePages = (ctx: DurableObjectState, pages: Pages): Promise<void> =>
	ctx.storage.put(PAGES_KEY, pages);

/**
 * A page connects afresh: its last session goes on as that of a page that has gone, so the next
 * sync stops what it still receives, even should the page keep the old connection open.
 */
export function putAside(pages: Pages, page: string): void {
	const pub = pages.pubs[page];
	if (pub && pages.pulls[page]?.length) {
		const gone = `${page}-${pub.sessionId}`;
		pages.pubs[gone] = pub;
		pages.pulls[gone] = pages.pulls[page];
	}
	forgetPage(pages, page);
}

function forgetPage(pages: Pages, page: string): void {
	for (const part of [pages.pubs, pages.pulls, pages.pending, pages.dirty, pages.unclosed])
		delete part?.[page];
}

type Streams = (speaker: string, kind: MediaKind) => boolean;

/**
 * Whose voice and camera the pages may have now: only those who said yes, by day, in the open.
 * It is night when the call or the Storyteller's board says so, whichever the room hears first.
 */
function mayStream(
	ctx: DurableObjectState,
	saved: StreamState | undefined,
	whole: RoomState,
	{ voice: call, roster: everyone }: Pick<SyncFor, 'voice' | 'roster'>
): Streams {
	if (!saved) return () => false;
	const at = shownTown(ctx, whole, call, saved);
	const { room, voice = call, state: shown } = at;
	const roster = severalTowns(whole) ? at.roster : everyone;
	const state = townAsleep(room, voice) ? undefined : shown;
	const yes = {
		audio: new Set(state ? streamedSpeakers(state, voice, roster, 'audio') : []),
		video: new Set(state ? streamedSpeakers(state, voice, roster, 'video') : [])
	};
	return (speaker, kind) => yes[kind].has(speaker);
}

/**
 * What a page may be sent now. Of a picture, only the camera they said yes to: nothing else they
 * send, such as a shared screen, is ever streamed.
 */
function streamed(may: Streams, pubs: SfuState['pubs']): NonNullable<SyncFor['only']> {
	return ({ speaker, track }) => {
		const kind = pubs[speaker]?.tracks.find((t) => t.name === track)?.kind;
		if (kind === 'audio') return may(speaker, kind);
		return kind === 'video' && isCamera(track) && may(speaker, kind);
	};
}

/** An open page, as one who only listens: by its connection, so each new one gets new keys. */
export interface PageListener {
	id: string;
	hears: Streams;
	tell: (message: VoiceServerMessage) => void;
}

/** The pages that get keys to a locked call (room-voice-locks.ts). */
export async function pageListeners(
	ctx: DurableObjectState,
	room: RoomState,
	rules: Pick<SyncFor, 'voice' | 'roster'>
): Promise<PageListener[]> {
	const { pubs } = await loadPages(ctx);
	const hears = mayStream(ctx, await loadStream(ctx.storage, room), room, rules);
	return pageSockets(ctx).flatMap(({ ws, page }) =>
		pubs[page] ? [{ id: pubs[page].sessionId, hears, tell: (m) => tellPage(ws, m) }] : []
	);
}

/**
 * Brings what each page is sent in line with who may be streamed now, as part of the call's own
 * sync (room-voice.ts syncAll). What someone took back stops at the call server whatever the
 * page does: also when it hasn't answered its last offer, or has gone. Returns when to look
 * again, should the server not have stopped something.
 */
export async function syncStreamPages(
	ctx: DurableObjectState,
	sfu: Sfu,
	call: SfuState,
	rules: Omit<SyncFor, 'speaker' | 'only'>,
	room: RoomState
): Promise<number | undefined> {
	const pages = await loadPages(ctx);
	if (!Object.keys(pages.pubs).length) return undefined;
	const saved = await loadStream(ctx.storage, room);
	const may = mayStream(ctx, saved, room, rules);
	const place = saved && severalTowns(room) && shownTown(ctx, room, rules.voice, saved).town;
	const only = streamed(may, call.pubs);
	const open = new Map(pageSockets(ctx).map(({ page, ws }) => [page, ws]));
	const state: SfuState = { ...pages, pubs: { ...call.pubs, ...pages.pubs } };
	await Promise.all(
		Object.keys(pages.pubs).map(async (page) => {
			const ws = open.get(page);
			try {
				if (!ws || state.pending[page])
					await stopStreamed(sfu, state, page, ws ? only : () => false);
				if (!ws) {
					if (!state.pulls[page]?.length) forgetPage(state, page);
					return;
				}
				const listener = {
					memberId: page,
					seated: false,
					...(typeof place === 'number' && { place })
				};
				const roster = [...rules.roster, listener];
				await syncOne(sfu, state, { ...rules, roster, speaker: page, only }, (m) =>
					tellPage(ws, m)
				);
			} catch (error) {
				console.error('stream sync', String(error));
			}
		})
	);
	const { pulls, pending, dirty, unclosed, onHost } = state;
	const pubs = Object.fromEntries(
		Object.entries(pages.pubs).filter(([page]) => page in state.pubs)
	);
	await savePages(ctx, {
		pubs,
		pulls,
		pending,
		dirty,
		...(unclosed && { unclosed }),
		...(onHost && { onHost })
	});
	return nextUnclosedRetry(unclosed ?? {}, Date.now());
}

/** Stops at the call server what `page` receives and `only` no longer lets it. */
async function stopStreamed(
	sfu: Sfu,
	state: SfuState,
	page: string,
	only: (pull: { speaker: string; track: string; sessionId: string }) => boolean
): Promise<void> {
	const pub = state.pubs[page];
	const have = state.pulls[page] ?? [];
	const stop = have.filter((pull) => !only({ ...pull, sessionId: pub.sessionId }));
	if (!stop.length) return;
	const { closed, failed } = await stopSending(
		sfu,
		pub.sessionId,
		stop.map((pull) => pull.mid)
	);
	state.pulls[page] = have.filter((pull) => !closed.includes(pull.mid));
	const unclosed = { ...state.unclosed };
	if (failed.length) unclosed[page] = unclosedAgain(unclosed[page], Date.now());
	else delete unclosed[page];
	state.unclosed = unclosed;
}

/** Whether everything offered to `page` may still be sent to it. */
export async function offerHolds(
	ctx: DurableObjectState,
	room: RoomState,
	call: SfuState['pubs'],
	rules: Pick<SyncFor, 'voice' | 'roster'>,
	page: string
): Promise<boolean> {
	const only = streamed(mayStream(ctx, await loadStream(ctx.storage, room), room, rules), call);
	const offered = (await loadPages(ctx)).pending[page] ?? [];
	return offered.every((pull) => only({ ...pull, sessionId: '' }));
}
