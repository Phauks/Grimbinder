/**
 * A party game's room on this device (core/party): the host's own room made the game's lobby,
 * or the room a phone joined from Join game. Every party game's screen opens it the same way:
 * the host's device opens its room and the lobby for `kind`, each phone (the host's too)
 * connects as a player, names itself, and gets its own seat's view once the game starts. Call
 * it while a component starts, as it runs effects for as long as that component is shown.
 */
import { untrack } from 'svelte';
import { goto } from '$app/navigation';
import { shuffled } from '#lib/core/rules/night/info-token-characters.ts';
import type { PartyFile } from '#lib/core/party/registry.ts';
import type { LobbyPerson } from '#lib/core/sync/room-lobby.ts';
import type { PartyPlayerView } from '#lib/core/sync/room-party.ts';
import { countGame } from '#lib/features/errors/counts.ts';
import type { GameCall } from '#lib/features/voice/game-call.svelte.ts';
import { roomHost } from './host.svelte.ts';
import { roomSetup } from './room-setup.svelte.ts';
import { ownRoom } from './own-room.svelte.ts';
import { roomHref } from './party-route.ts';
import { playerName } from './room-memory.svelte.ts';

export interface PartyRoom<Table, Mine> {
	/** This device opened the room, so it starts the game. */
	readonly hosting: boolean;
	readonly code: string | undefined;
	/** The host's room could not be opened. */
	readonly offline: boolean;
	/** The file the room plays the game from, when the app doesn't bring the game. */
	readonly file: PartyFile | undefined;
	/** In the lobby: who is at the table, as every device sees them. */
	readonly people: readonly LobbyPerson[];
	/** This device's own member id, once the room has said. */
	readonly me: string | undefined;
	/** The people are each in their own place, not at one table, as the Room was told. */
	readonly online: boolean;
	/** In the lobby, on the host's device: who joined, by member id, in seat order. */
	readonly lobby: readonly { memberId: string; name: string }[];
	/** This phone is in the room and has still to name itself. */
	readonly nameless: boolean;
	readonly table: Table | undefined;
	/** This phone's own seat; none on a phone that joined after the deal. */
	readonly mine: Mine | undefined;
	/** The room's call, the same one every game has (Trevor, 2026-12-22: "We want video and Audio for all games"). */
	readonly gameCall: GameCall;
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
	own: () => PartyFile | undefined = () => undefined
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

	const room = ownRoom(() => code);
	const player = $derived(room.player);

	// The party is over and its people are back in the Room before the next game: so is this phone.
	$effect(() => {
		const view = player?.view;
		if (hosting || !code || !view || view.party || !view.lobby?.open) return;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- roomHref resolves it
		void goto(roomHref(code), { replaceState: true });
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
		gameCall: room.gameCall,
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
		get people() {
			return party?.people ?? [];
		},
		get me() {
			return player?.view?.me.memberId;
		},
		get online() {
			return player?.view?.lobby?.place === 'online';
		},
		get lobby() {
			return lobby;
		},
		get nameless() {
			return !!player?.view && !player.view.me.name;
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
			const members = lobby.map((m) => m.memberId);
			// Set up from the Room with Random seats on (room-setup.svelte.ts): nobody sits anywhere
			// in particular online, so the seats are dealt too.
			const random = host.lobby?.place === 'online' && roomSetup.current.random;
			host.send({ type: 'party-start', setup, members: random ? shuffled(members) : members });
			countGame('game-started');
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
