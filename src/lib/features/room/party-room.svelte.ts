/**
 * A party game's room on this device (core/party): the host's own room made the game's lobby,
 * or the room a phone joined from Join game. Every party game's screen opens it the same way:
 * the host's device opens its room and the lobby for `kind`, each phone (the host's too)
 * connects as a player, names itself, and gets its own seat's view once the game starts. Call
 * it while a component starts, as it runs effects for as long as that component is shown.
 */
import { untrack } from 'svelte';
import type { ElectionRules } from '#lib/core/data/ruleset/read-election.ts';
import type { PartyPlayerView } from '#lib/core/sync/room-party.ts';
import { roomHost } from './host.svelte.ts';
import { playerName, type RoomPlayer } from './player.svelte.ts';
import { releaseRoom, useRoom } from './room-connection.ts';

export interface PartyRoom<Table, Mine> {
	/** This device opened the room, so it starts the game. */
	readonly hosting: boolean;
	readonly code: string | undefined;
	/** The host's room could not be opened. */
	readonly offline: boolean;
	/** The file the room plays the game from, when the app doesn't bring the game. */
	readonly file: ElectionRules | undefined;
	/** In the lobby: who joined, by name, as this phone sees it. */
	readonly joined: readonly string[];
	/** In the lobby, on the host's device: who joined, by member id, in seat order. */
	readonly lobby: readonly { memberId: string; name: string }[];
	/** This phone has named itself in the room. */
	readonly named: boolean;
	readonly table: Table | undefined;
	/** This phone's own seat; none on a phone that joined after the deal. */
	readonly mine: Mine | undefined;
	/** The seats the game is waiting for. */
	readonly waiting: readonly number[];
	/** When the table last changed here: a clock counts on from then. */
	readonly received: number;
	/** Names this phone in the room. */
	join(name: string): void;
	/** Starts the game with everyone in the lobby. */
	start(setup: unknown): void;
	/** Ends the game and opens a fresh lobby. */
	newGame(): void;
	/** One move by this phone's seat. */
	act(action: unknown): void;
	/** One move by the host's device, as the table's (a vote by hand, the clock). */
	hostAct(action: unknown): void;
}

/**
 * `joined` is the room code a phone came with (the URL hash); none on the host's device. `own`
 * is the game's file on the host's device, for a game the app doesn't bring.
 */
export function partyRoom<Table, Mine>(
	kind: string,
	joined: () => string | undefined,
	own: () => ElectionRules | undefined = () => undefined
): PartyRoom<Table, Mine> {
	const host = roomHost();
	const hosting = $derived(!joined() || joined() === host.code);
	const code = $derived(joined() ?? host.code);

	// The host's device opens its room, if it has none yet, then makes it this game's lobby.
	$effect(() => {
		if (!joined()) untrack(() => host.prepare());
	});
	$effect(() => {
		if (!hosting || host.status !== 'open' || host.party?.kind === kind) return;
		openLobby();
	});

	function openLobby() {
		const file = own();
		host.send(file ? { type: 'party', file } : { type: 'party', kind });
	}

	let player = $state.raw<RoomPlayer>();
	$effect(() => {
		if (!code) return;
		const p = untrack(() => useRoom(code));
		player = p;
		return () => releaseRoom(p);
	});

	const party = $derived<PartyPlayerView | undefined>(
		player?.view?.party?.kind === kind ? player.view.party : undefined
	);
	const lobby = $derived(host.party?.kind === kind ? (host.party.lobby ?? []) : []);
	const table = $derived(party?.table as Table | undefined);
	const received = $derived.by(() => {
		void table;
		return Date.now();
	});

	return {
		get hosting() {
			return hosting;
		},
		get code() {
			return code;
		},
		get offline() {
			return hosting && !host.code && (!!host.problem || host.framed);
		},
		get file() {
			return party?.file;
		},
		get joined() {
			return party?.lobby ?? [];
		},
		get lobby() {
			return lobby;
		},
		get named() {
			return !!player?.view?.me.name;
		},
		get table() {
			return table;
		},
		get mine() {
			return party?.mine as Mine | undefined;
		},
		get waiting() {
			return party?.waiting ?? [];
		},
		get received() {
			return received;
		},
		join(name) {
			const trimmed = name.trim();
			if (!trimmed || !player) return;
			playerName.set(trimmed);
			player.setName(trimmed);
		},
		start(setup) {
			host.send({ type: 'party-start', setup, members: lobby.map((m) => m.memberId) });
		},
		newGame() {
			host.send({ type: 'party-close' });
			openLobby();
		},
		act(action) {
			void player?.partyAct(action);
		},
		hostAct(action) {
			host.send({ type: 'party-act', action });
		}
	};
}
