/**
 * The Room before a game, on this device (Trevor, 2026-12-22: "Room should start as a full game
 * room. Like how storyteller sees it"): the room it opened, or the one it came to with a code.
 * It opens the room's lobby (core/sync/room-lobby.ts), says who is here, and moves who runs the
 * room from device to device as people become the Storyteller. Call it while the Room's screen
 * starts, as it runs effects for as long as the screen is shown.
 */
import { untrack } from 'svelte';
import { sha256Hex } from '#lib/core/codes/hash.ts';
import type { ClientMessage } from '#lib/core/sync/room.ts';
import type { VoiceClientMessage } from '#lib/core/sync/room-voice-protocol.ts';
import type { LobbyPerson, RoomPlace } from '#lib/core/sync/room-lobby.ts';
import { roomHost } from '#lib/features/room/host.svelte.ts';
import { sampleRoom } from '#lib/features/showcase/samples/sample-room.ts';
import { ownRoom, type OwnRoom } from '#lib/features/room/own-room.svelte.ts';
import { randomKey } from '#lib/features/room/room-socket.svelte.ts';
import { roomSetup, type Location } from '#lib/features/room/room-setup.svelte.ts';
import { resumeRoom, type RoomGame } from '#lib/features/room/unfinished-room.ts';

export interface RoomBefore extends OwnRoom {
	/** This device runs the room, or will once it is open: it chooses the game. */
	readonly runs: boolean;
	/** Made-up people round the table, in the Features page's or the tour's frame. */
	readonly sample: boolean;
	readonly place: Location;
	/** Everyone here, in the order they joined; none with no room. */
	readonly people: readonly LobbyPerson[];
	/** This device's own member id, once the room has said. */
	readonly me: string | undefined;
	/** Who the Storyteller is, by member id. */
	readonly storyteller: string | undefined;
	/** Who chooses the game, by name; none while the room hasn't said, or they aren't here. */
	readonly runner: LobbyPerson | undefined;
	/** This device was asked to be the Storyteller. */
	readonly asked: boolean;
	/** On the device that asked: who was asked, until they answer. */
	readonly offered: string | undefined;
	/** A game is being played in the room, so nobody waits here. */
	readonly playing: boolean;
	setPlace(place: Location): void;
	become(): void;
	stepDown(): void;
	offer(memberId: string | null): void;
	decline(): void;
	/** Takes the room's game off the table: everyone comes back to the Room. */
	putAway(): void;
}

/**
 * `joined` is the room code this device came with (the URL hash); none to open its own, which goes
 * on with `next` when that is what was left in it.
 */
export function roomBefore(joined: () => string | undefined, next?: RoomGame): RoomBefore {
	const host = roomHost();
	resumeRoom(host, untrack(joined), next);
	const sample = sampleRoom();
	const code = $derived(
		joined() ?? (roomSetup.current.place === 'person' ? undefined : (host.passed ?? host.code))
	);
	const room = ownRoom(() => code);
	const runs = $derived(!joined() ? !host.passed : room.hosting);
	const view = $derived(room.player?.view);
	const place = $derived<Location>(
		(code && view?.lobby?.place) || (runs ? roomSetup.current.place : 'online')
	);
	const wanted = $derived(runs && place !== 'person');

	// The host's own device knows whose its room's game is; a phone goes to that game instead.
	const party = $derived(!!host.party && !host.party.lobby);
	const game = $derived(!!view?.gameId && !view.ended);
	const playing = $derived(room.hosting && !host.lobby?.open && (party || game));

	/**
	 * Typed chat on for people apart. Voice and video wait for whoever runs the room to turn them
	 * on (a host, 2026-12-24: "We weren't using the feature but the app felt INSISTENT that we
	 * call connect"), and stay as they set them for another game. All off for a table that hears
	 * itself (they'd echo).
	 */
	function tuneCall(to: RoomPlace): void {
		const say = (message: VoiceClientMessage): void => {
			host.voiceSocket?.send(message as unknown as ClientMessage);
		};
		if (to === 'online') say({ type: 'voice-on', on: true, kind: 'chat' });
		else say({ type: 'voice-on', on: false });
	}
	function open(to: RoomPlace, clear = false): void {
		if (clear) host.clearGame();
		host.send({
			type: 'lobby',
			place: to,
			by: untrack(() => view?.me.memberId),
			...(clear ? { clear: true as const } : {})
		});
		tuneCall(to);
	}

	$effect(() => {
		if (wanted && !joined()) untrack(() => host.prepare());
	});
	// Opened once the room has said what is on it and who is here, so a game being played is never
	// put away here unasked; one left with nobody else in the room is, as nobody is in it to ask.
	const ready = $derived(
		wanted && room.hosting && host.status === 'open' && !!host.present && !!view
	);
	// A room handed over by its code doesn't know which of its people runs it now, until told.
	$effect(() => {
		const lobby = host.lobby;
		const me = view?.me.memberId;
		if (!ready || !lobby?.open || lobby.runner || !me) return;
		untrack(() => host.send({ type: 'lobby', place: lobby.place, by: me }));
	});
	const others = $derived((host.present ?? []).some((id) => id !== view?.me.memberId));
	$effect(() => {
		if (!ready || host.lobby?.open) return;
		if (playing && (party || others)) return;
		const to = roomSetup.current.place === 'phones' ? 'phones' : 'online';
		untrack(() => open(to, playing));
	});
	// Tapped before the room answers this device, as when it has just taken the room over: said
	// once it does, never lost.
	let later: (() => void)[] = [];
	function whenReady(say: () => void): void {
		if (ready) say();
		else later.push(say);
	}
	$effect(() => {
		if (!ready) return;
		const said = later;
		later = [];
		untrack(() => said.forEach((say) => say()));
	});

	const people = $derived.by((): readonly LobbyPerson[] => {
		if (sample) return sample.people;
		if (!code) return [];
		if (view?.lobby?.open) return view.lobby.people;
		if (!room.hosting) return [];
		// A game is on: the people in it, as this device's room knows them.
		const here = host.present ?? host.members.map((m) => m.memberId);
		// The Storyteller's own place isn't among their game's players (`isStorytellersOwn`).
		const own = view && !host.members.some((m) => m.memberId === view.me.memberId) ? [view.me] : [];
		return [...own, ...host.members].flatMap(({ memberId: id, name, avatar, picture }) =>
			name && (here.includes(id) || id === view?.me.memberId)
				? [
						{
							id,
							name,
							...(avatar ? { avatar } : {}),
							...(picture ? { picture } : {})
						}
					]
				: []
		);
	});

	// This phone becomes the Storyteller: the room answers, and its new key is this device's.
	let newKey: string | undefined;
	$effect(() => {
		const player = room.player;
		if (!player) return;
		player.onMessage = (message) => {
			if (message.type !== 'lobby-yours') return;
			const key = newKey;
			newKey = undefined;
			if (message.yours && key) host.adopt(player.code, key);
		};
		return () => (player.onMessage = undefined);
	});

	return {
		host,
		gameCall: room.gameCall,
		get hosting() {
			return room.hosting;
		},
		sample: !!sample,
		get code() {
			return sample?.code ?? code;
		},
		get player() {
			return room.player;
		},
		get runs() {
			return runs;
		},
		get place() {
			return place;
		},
		get people() {
			return people;
		},
		get me() {
			return view?.me.memberId;
		},
		get storyteller() {
			return view?.lobby?.storyteller;
		},
		get runner() {
			const id = view?.lobby?.runner;
			return people.find((p) => p.id === id);
		},
		get asked() {
			return !!view?.lobby?.offered && view.lobby.offered === view.me.memberId;
		},
		get offered() {
			return room.hosting ? host.lobby?.offered : undefined;
		},
		get playing() {
			return playing;
		},
		setPlace(to) {
			roomSetup.update({ place: to, ...(to !== 'online' && { ownDevices: to === 'phones' }) });
			if (to === 'person') return;
			whenReady(() => {
				const now = roomSetup.current.place;
				if (now !== 'person' && !playing) open(now);
			});
		},
		become() {
			const me = view?.me.memberId;
			if (!me) return;
			if (room.hosting) {
				whenReady(() => host.send({ type: 'lobby-storyteller', memberId: me }));
				return;
			}
			const key = randomKey();
			newKey = key;
			void sha256Hex(key).then((keyHash) => room.player?.send({ type: 'lobby-become', keyHash }));
		},
		stepDown() {
			whenReady(() => host.send({ type: 'lobby-storyteller', memberId: null }));
		},
		offer(memberId) {
			whenReady(() => host.send({ type: 'lobby-offer', memberId }));
		},
		decline() {
			room.player?.send({ type: 'lobby-decline' });
		},
		putAway() {
			open(place === 'phones' ? 'phones' : 'online', true);
		}
	};
}
