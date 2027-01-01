/** The room's side of moving between a browser and our own app (core/sync/room-move.ts). */
import { isStoryteller, runsRoom } from '../src/lib/core/sync/room-storytellers.ts';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import { readCappedBytes, readCappedJson } from '../src/lib/core/sync/request-body.ts';
import { normaliseRoomCode } from '../src/lib/core/sync/room-code.ts';
import {
	BOX_MS,
	isMoveId,
	MAX_BOX_BYTES,
	OFFER_MS,
	parseMovePath,
	type MoveAbout,
	type MoveClaim,
	type MoveLook
} from '../src/lib/core/sync/room-move.ts';
import { parsePlayersPhase } from '../src/lib/core/rules/game-phase.ts';
import { roomPreview } from '../src/lib/core/sync/room-preview.ts';
import type { RoomState, ScriptView } from '../src/lib/core/sync/room.ts';
import { clientAddress, noStore, text } from './http.ts';
import { allowed, type LimitsEnv } from './rate-limits.ts';
import type { RoomEnv } from './room-env.ts';
import { linkGame } from './room-preview.ts';
import { refuseMoved, send, type Attachment } from './room-sockets.ts';

/** Where each person who moved is now, by `personOf`. Nobody who never moved is in it. */
const PLACES = 'places';
type Places = Record<string, string>;

/** The start of a key's hash: a player's id in the room, and the Storyteller's key's likewise. */
const personOf = (hash: string) => hash.slice(0, 24);

/** The keys of one browser: the room's own and a player's, on the device that opened its room. */
const MAX_KEYS = 2;

/**
 * Whether the person with this key moved, and `place` isn't where they went: one side at a time is
 * let in, so nobody is in the room twice.
 */
export async function movedAway(
	ctx: DurableObjectState,
	hash: string,
	place: unknown
): Promise<boolean> {
	const now = (await ctx.storage.get<Places>(PLACES))?.[personOf(hash)];
	return now !== undefined && now !== place;
}

/** Someone's device is about to open the other side with a link. */
export function offerMove(ws: WebSocket, who: Attachment, ticket: unknown): void {
	if ((who.role !== 'host' && who.role !== 'player') || !isMoveId(ticket)) return;
	ws.serializeAttachment({ ...who, move: { ticket, until: Date.now() + OFFER_MS } });
}

const personOn = (room: RoomState, who: Attachment | null): string | undefined => {
	if (who?.role === 'host') return who.id;
	return who?.role === 'player' ? who.memberId : undefined;
};

const isMember = (room: RoomState, id: string) =>
	room.members.some(({ memberId }) => memberId === id);

interface Waiting {
	give: (box: ArrayBuffer | undefined) => void;
}
/** The boxes a room waits for now, passed straight on: none is ever stored. */
const waiting = new WeakMap<DurableObjectState, Map<string, Waiting>>();

function askForBox(
	ctx: DurableObjectState,
	ws: WebSocket,
	how: Pick<MoveClaim, 'ticket' | 'nonce'>
): Promise<ArrayBuffer | undefined> {
	const boxes = waiting.get(ctx) ?? new Map<string, Waiting>();
	waiting.set(ctx, boxes);
	const id = crypto.randomUUID();
	return new Promise((resolve) => {
		const give = (box: ArrayBuffer | undefined) => {
			clearTimeout(timer);
			boxes.delete(id);
			resolve(box);
		};
		const timer = setTimeout(() => give(undefined), BOX_MS);
		boxes.set(id, { give });
		send(ws, { type: 'move-asked', id, ...how });
	});
}

/** The box the room asked for as `id`; false when it asked for none, or stopped waiting. */
export function takeBox(ctx: DurableObjectState, id: string, box: ArrayBuffer): boolean {
	const asked = waiting.get(ctx)?.get(id);
	asked?.give(box);
	return !!asked;
}

/** Everyone's open sockets, as people. */
const peopleHere = (ctx: DurableObjectState, room: RoomState) =>
	ctx.getWebSockets().flatMap((ws) => {
		const who = ws.deserializeAttachment() as Attachment | null;
		if (who?.role !== 'host' && who?.role !== 'player') return [];
		const person = personOn(room, who)!;
		return ws.readyState === WebSocket.OPEN ? [{ ws, who, person }] : [];
	});

/** The sockets of whoever offered `ticket`, while it lasts. */
const offeredWith = (ctx: DurableObjectState, room: RoomState, ticket: string) =>
	peopleHere(ctx, room).filter(
		({ who }) => who.move?.ticket === ticket && who.move.until > Date.now()
	);

/** What a link's question says of the game (`MoveAbout`); undefined with no such ticket. */
export async function aboutMove(
	ctx: DurableObjectState,
	room: RoomState | undefined,
	ticket: string
): Promise<MoveAbout | undefined> {
	if (!room) return undefined;
	const people = offeredWith(ctx, room, ticket).map(({ person }) => person);
	if (!people.length) return undefined;
	const script = (await ctx.storage.get<ScriptView>('script'))?.script;
	const { storyteller, seats, seated, script: shown } = roomPreview(room, script);
	const game = (await linkGame(ctx.storage, room))?.name;
	const phase = parsePlayersPhase(room.public?.now);
	const now: MoveAbout['now'] =
		phase && phase.kind !== 'setup'
			? { kind: phase.kind === 'town' ? 'day' : phase.kind, number: phase.number }
			: phase;
	const you = room.members.find(({ memberId }) => people.includes(memberId))?.name;
	return {
		...(game && { game }),
		...(shown?.name && { script: shown.name }),
		...(storyteller && { storyteller }),
		...(seats !== undefined && { seats, seated }),
		...(now && { now }),
		...(you && { you }),
		...(people.some((id) => isStoryteller(room, id)) && { runs: true })
	};
}

/** Who `claim` speaks for, and the devices they are on now. */
async function claimed(ctx: DurableObjectState, room: RoomState, claim: MoveClaim) {
	if (claim.ticket) {
		const offered = offeredWith(ctx, room, claim.ticket);
		// Used once, whatever comes of it.
		for (const { ws, who } of offered) {
			who.move = undefined;
			ws.serializeAttachment(who);
		}
		return { people: offered.map(({ person }) => person), sockets: offered };
	}
	const hashes = await Promise.all((claim.keys ?? []).map((key) => sha256Hex(key)));
	const people = hashes
		.filter((hash) => runsRoom(room, hash) || isMember(room, personOf(hash)))
		.map(personOf);
	const sockets = peopleHere(ctx, room).filter(({ person }) => people.includes(person));
	return { people, sockets };
}

export type Moved =
	/** Theirs now, with the box; none when a player's other side wasn't there to lock one. */
	| { box?: ArrayBuffer }
	/** `gone`: no such ticket or person. `away`: the other side didn't answer, so ask first. */
	| 'gone'
	| 'away';

/** Gives whoever `claim` speaks for to the place it comes from. */
export async function claimMove(
	ctx: DurableObjectState,
	room: RoomState | undefined,
	claim: MoveClaim
): Promise<Moved> {
	if (!room) return 'gone';
	const { people, sockets } = await claimed(ctx, room, claim);
	if (!people.length) return 'gone';
	const { ticket, nonce } = claim;
	const holder = sockets[0]?.ws;
	const box = holder && (await askForBox(ctx, holder, ticket ? { ticket } : { nonce }));
	const runs = people.some((id) => isStoryteller(room, id));
	// A player's notes at worst stay where they were; a whole game would go back to an older one.
	if (!box && (ticket || (runs && !claim.anyway))) return 'away';
	const places = (await ctx.storage.get<Places>(PLACES)) ?? {};
	for (const person of people) places[person] = claim.place;
	await ctx.storage.put(PLACES, places);
	for (const ws of ctx.getWebSockets()) {
		const person = personOn(room, ws.deserializeAttachment() as Attachment | null);
		if (person && people.includes(person)) refuseMoved(ws);
	}
	return box ? { box } : {};
}

function parseLook(raw: unknown): MoveLook | undefined {
	const { look, ticket } = (raw ?? {}) as Partial<Record<keyof MoveLook, unknown>>;
	return look === true && isMoveId(ticket) ? { look, ticket } : undefined;
}

function parseClaim(raw: unknown): MoveClaim | undefined {
	const { place, ticket, keys, nonce, anyway } = (raw ?? {}) as Partial<
		Record<keyof MoveClaim, unknown>
	>;
	if (!isMoveId(place)) return undefined;
	if (isMoveId(ticket)) return { place, ticket };
	if (!Array.isArray(keys) || keys.length > MAX_KEYS || !isMoveId(nonce)) return undefined;
	const own = keys.filter((key) => typeof key === 'string' && key.length <= 128) as string[];
	return { place, keys: own, nonce, ...(anyway === true && { anyway }) };
}

/**
 * `POST /api/room/<code>/move` claims someone's place in the room and answers with their box, or
 * with `look` only says which game it is;
 * `PUT /api/room/<code>/move/<id>` is the box, from the side being left. Undefined for other paths.
 */
export async function handleMove(
	request: Request,
	env: RoomEnv & LimitsEnv,
	url: URL
): Promise<Response | undefined> {
	const path = parseMovePath(url.pathname);
	if (!path) return undefined;
	const code = normaliseRoomCode(path.code);
	if (!code) return text('Invalid room code', 400);
	if (request.method !== (path.id ? 'PUT' : 'POST')) return text('Method not allowed', 405);
	if (!(await allowed(env, env.ROOM_JOINS, clientAddress(request))))
		return text('Too many tries', 429);
	const room = env.ROOMS.get(env.ROOMS.idFromName(code));
	if (path.id) {
		const box = await readCappedBytes(request, MAX_BOX_BYTES);
		if (!box) return text('Too large', 413);
		const taken = await room.moveBox(path.id, box.slice().buffer as ArrayBuffer);
		return taken ? new Response(null, { status: 204 }) : text('Not asked for', 404);
	}
	const body = await readCappedJson(request, 2000);
	const look = parseLook(body);
	if (look) {
		const about = await room.aboutMove(look.ticket);
		return about ? Response.json(about, { headers: noStore }) : text('Nobody to move', 404);
	}
	const claim = parseClaim(body);
	if (!claim) return text('Bad request', 400);
	const moved = await room.move(claim);
	if (moved === 'gone') return text('Nobody to move', 404);
	if (moved === 'away') return text('The other side is not open', 409);
	return new Response(moved.box ?? null, { status: moved.box ? 200 : 204, headers: noStore });
}
