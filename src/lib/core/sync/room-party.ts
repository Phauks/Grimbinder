/**
 * A party game in the live room (core/party): a game with no Storyteller, its hidden state
 * held here on the room server (Trevor, 2026-12-17), each phone sent only what its seat may
 * see. The device that opened the room is its host: it opens the lobby, starts the game with
 * the players who joined, and plays from its own phone like everyone else. Kept apart from
 * `room.ts` so each stays a readable size.
 */
import type { AnyPartyRules, Actor, Random } from '#lib/core/party/types.ts';
import { readPartyFile, rulesOfParty, type PartyFile } from '#lib/core/party/registry.ts';
import { seatNames } from '#lib/core/one-night/table-votes.ts';
import { closeLobby, lobbyPeople, type LobbyPerson } from './room-lobby.ts';
import type { RoomState } from './room.ts';
import type { Communication } from './room-voice.ts';

/**
 * How people talk in a party game: everyone aloud, on camera and in chat the whole way through,
 * as round one table. No private messages: a game with secret teams would be over in one.
 */
export const PARTY_COMMUNICATION: Communication = {
	day: { voice: 'open', video: 'open', chat: 'open', private: 'none' },
	night: { voice: 'open', video: 'open', chat: 'open', private: 'none' },
	chatOnMove: 'forget',
	spectatorChat: true,
	spectatorVoice: false,
	spectatorVideo: false,
	storyteller: { inPerson: 'one-way', online: 'two-way' }
};

export interface RoomParty {
	/** The game, by its file's id. */
	kind: string;
	/** The file the game is played from. */
	file: PartyFile;
	/** The game being played; none while the lobby gathers players. */
	game?: {
		gameId: string;
		/** Each seat's phone, by member id: seat numbers are places in this list. */
		members: string[];
		state: unknown;
	};
}

/** A party message as it arrives, every field unchecked. */
export type PartyMessage =
	/** From the host: open the lobby for the game in `file`. */
	| { type: 'party'; file: unknown }
	/** From the host: start (or start again) with these members in seat order. */
	| { type: 'party-start'; setup: unknown; members: unknown }
	/** From the host or a player: one move in the game. */
	| { type: 'party-act'; action: unknown }
	/** From the host: the party is over and the room goes back to waiting. */
	| { type: 'party-close' };

/** What a phone sees of the party. */
export interface PartyPlayerView {
	kind: string;
	/** The game's file, so a phone without it can show it. */
	file: PartyFile;
	/** In the lobby: the players who joined so far, by name. */
	lobby?: string[];
	/** In the lobby: the same players as everyone at its table sees them. */
	people?: LobbyPerson[];
	gameId?: string;
	/** This phone's seat, when it plays. */
	seat?: number;
	/** What its seat alone may see. */
	mine?: unknown;
	table?: unknown;
	waiting?: number[];
}

/** What the host's device sees: the lobby's members with their ids, so it can start. */
export interface PartyHostView {
	kind: string;
	file: PartyFile;
	lobby?: { memberId: string; name: string }[];
	gameId?: string;
	table?: unknown;
	waiting?: number[];
}

/** Named members still in the room, who can play. */
function players(room: RoomState, present?: ReadonlySet<string>) {
	return room.members.flatMap((m) =>
		m.name && (!present || present.has(m.memberId)) ? [{ memberId: m.memberId, name: m.name }] : []
	);
}

function running(
	room: RoomState
): { rules: AnyPartyRules; game: Required<RoomParty>['game'] } | undefined {
	const rules = rulesOfParty(room.party);
	const game = room.party?.game;
	return rules && game && rules.reads?.(game.state) !== false ? { rules, game } : undefined;
}

/** Whether a game is being played that isn't over; not one this build can no longer read. */
export function partyGoesOn(room: RoomState): boolean {
	const live = running(room);
	return !!live && !live.rules.over(live.game.state);
}

/**
 * The party without the names of players who left the room, each by their seat's number: a game's
 * state names its people in lists, `names` or `players`, in seat order.
 */
export function partyWithoutLeavers({ party, members }: RoomState): RoomParty | undefined {
	const { game } = party ?? {};
	const here = new Set(members.map((m) => m.memberId));
	if (!party || !game || game.members.every((id) => here.has(id))) return party;
	const named = (key: string, value: unknown): unknown => {
		const people = ['names', 'players'].includes(key) && Array.isArray(value) ? value : undefined;
		if (people?.length !== game.members.length || people.some((name) => typeof name !== 'string'))
			return value;
		return seatNames(people.map((name, seat) => (here.has(game.members[seat]) ? name : '')));
	};
	return { ...party, game: { ...game, state: JSON.parse(JSON.stringify(game.state, named)) } };
}

/**
 * The room with its party's clocks as they stood at `left`, when the last of its people went, and
 * going on from `now`: each game's clock says how long is `left` on it `since` when.
 */
export function partyAfter(room: RoomState, left: number, now: number): RoomState {
	const { party } = room;
	if (!party?.game) return room;
	let moved = false;
	const waited = (_key: string, value: unknown): unknown => {
		const clock = value as { left?: unknown; since?: unknown } | null;
		if (typeof clock?.left !== 'number' || typeof clock.since !== 'number') return value;
		moved = true;
		return { ...clock, since: clock.since + now - Math.max(left, clock.since) };
	};
	const state: unknown = JSON.parse(JSON.stringify(party.game.state, waited));
	return moved ? { ...room, party: { ...party, game: { ...party.game, state } } } : room;
}

/**
 * Who plays the party, by member id, as the room's call needs them (Trevor, 2026-12-22: "We want
 * video and Audio for all games"): each player's seat number, and where the game has them when it
 * keeps players apart. In the lobby everyone named is in, with no seat yet. None with no party.
 */
export function partySeats(
	room: RoomState
): ReadonlyMap<string, { seat?: number; place?: number }> | undefined {
	if (!room.party) return undefined;
	const live = running(room);
	if (!live) return new Map(players(room).map((p) => [p.memberId, {}]));
	const places = live.rules.places?.(live.game.state);
	return new Map(
		live.game.members.map((id, seat) => [id, { seat, ...(places && { place: places[seat] }) }])
	);
}

/** What a party's views always say: which game it is, with its file. */
const gameOf = ({ kind, file }: RoomParty) => ({ kind, file });

/**
 * The host opens a lobby for the game in the file sent, once it reads; a game already running
 * from another file ends.
 */
export function openParty(room: RoomState, sent: unknown): RoomState {
	const file = readPartyFile(sent);
	if (!file || JSON.stringify(room.party?.file) === JSON.stringify(file)) return room;
	return { ...closeLobby(room), party: { kind: file.id, file } };
}

/** The host starts a game with `members` in seat order; anything wrong changes nothing. */
export function startParty(
	room: RoomState,
	sent: { setup: unknown; members: unknown },
	gameId: string,
	random: Random,
	now: number
): RoomState {
	const { party } = room;
	const rules = rulesOfParty(party);
	if (!party || !rules || !Array.isArray(sent.members)) return room;
	const ids = [...new Set(sent.members)];
	if (ids.length !== sent.members.length) return room;
	if (ids.length < rules.minPlayers || ids.length > rules.maxPlayers) return room;
	const named = new Map(players(room).map((p) => [p.memberId, p.name]));
	if (!ids.every((id) => typeof id === 'string' && named.has(id))) return room;
	const setup = rules.parseSetup(sent.setup, ids.length);
	if (!setup) return room;
	const names = ids.map((id) => named.get(id as string) ?? '');
	const state = rules.start(setup, names, random, now);
	return {
		...room,
		party: { ...gameOf(party), game: { gameId, members: ids as string[], state } }
	};
}

/** One move by `by` (a member id, or the host); a refused move changes nothing. */
export function partyAct(
	room: RoomState,
	by: { memberId: string } | 'host',
	raw: unknown,
	random: Random,
	now: number
): RoomState {
	const live = running(room);
	if (!live || !room.party) return room;
	const action = live.rules.parseAction(raw);
	if (!action) return room;
	let actor: Actor = 'host';
	if (by !== 'host') {
		const seat = live.game.members.indexOf(by.memberId);
		if (seat < 0) return room;
		actor = seat;
	}
	const next = live.rules.act(live.game.state, actor, action, random, now);
	if (typeof next === 'string') return room;
	return { ...room, party: { ...gameOf(room.party), game: { ...live.game, state: next } } };
}

/** The host ends the party. */
export function closeParty(room: RoomState): RoomState {
	if (!room.party) return room;
	const { party: _party, ...rest } = room;
	void _party;
	return rest;
}

/** What phone `memberId` sees of the party, if there is one. */
export function partyPlayerView(
	room: RoomState,
	memberId: string,
	now: number,
	present?: ReadonlySet<string>
): PartyPlayerView | undefined {
	if (!room.party) return undefined;
	const live = running(room);
	if (!live)
		return {
			...gameOf(room.party),
			lobby: players(room, present).map((p) => p.name),
			people: lobbyPeople(room, present)
		};
	const { rules, game } = live;
	const view: PartyPlayerView = {
		...gameOf(room.party),
		gameId: game.gameId,
		table: rules.tableView(game.state, now),
		waiting: rules.waitingOn(game.state, now)
	};
	const seat = game.members.indexOf(memberId);
	if (seat >= 0) {
		view.seat = seat;
		view.mine = rules.seatView(game.state, seat, now);
	}
	return view;
}

/** What the host's device, or a Public Town, sees of the party. */
export function partyHostView(
	room: RoomState,
	now: number,
	present?: ReadonlySet<string>
): PartyHostView | undefined {
	if (!room.party) return undefined;
	const live = running(room);
	if (!live) return { ...gameOf(room.party), lobby: players(room, present) };
	const { rules, game } = live;
	return {
		...gameOf(room.party),
		gameId: game.gameId,
		table: rules.tableView(game.state, now),
		waiting: rules.waitingOn(game.state, now)
	};
}

/** A message from the host, as the room applies it. */
export function partyHostMessage(
	room: RoomState,
	message: PartyMessage,
	gameId: () => string,
	random: Random,
	now: number
): RoomState {
	switch (message.type) {
		case 'party':
			return openParty(room, message.file);
		case 'party-start':
			return startParty(room, message, gameId(), random, now);
		case 'party-act':
			return partyAct(room, 'host', message.action, random, now);
		case 'party-close':
			return closeParty(room);
	}
}
