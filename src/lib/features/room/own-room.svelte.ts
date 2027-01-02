/**
 * The room this device opened, or came to with its code, as one of the people in it: its
 * connection as a player, and the room's call over it (a game with no Storyteller, and the Room
 * before any game). The device that opened the room holds the call's switches too. Call it while
 * a component starts, as it runs effects for as long as that component is shown.
 */
import { untrack } from 'svelte';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { PARTY_COMMUNICATION } from '#lib/core/sync/room-party.ts';
import { acceptedRoomRules } from '#lib/features/join-rules/accepted.svelte.ts';
import { followGameCall, type GameCall } from '#lib/features/voice/game-call.svelte.ts';
import { watchModeration } from '#lib/features/voice/moderation/moderation-notices.svelte.ts';
import { roomHost, type RoomHost } from './host.svelte.ts';
import type { RoomPlayer } from './player.svelte.ts';
import { releaseRoom, useRoom } from './room-connection.ts';

export interface OwnRoom {
	readonly host: RoomHost;
	/** This device runs the room: it holds the room's host key. */
	readonly hosting: boolean;
	readonly code: string | undefined;
	/** This device's own place among the people in the room. */
	readonly player: RoomPlayer | undefined;
	/** The room's call, the same one every game has (Trevor, 2026-12-22: "We want video and Audio for all games"). */
	readonly gameCall: GameCall;
}

/**
 * `code` is the room this device is in now; none while it has no room. Once the room closes or
 * puts this device out, `gone` is told; without it, Join game opens, which says why.
 */
export function ownRoom(
	code: () => string | undefined,
	gone?: (player: RoomPlayer) => void
): OwnRoom {
	const host = roomHost();
	const current = $derived(code());
	const hosting = $derived(!!current && current === host.code);

	let player = $state.raw<RoomPlayer>();
	$effect(() => {
		if (!current) return;
		const p = untrack(() => useRoom(current));
		player = p;
		return () => {
			player = undefined;
			releaseRoom(p);
		};
	});

	// The room closed, or this device was put out of it.
	$effect(() => {
		const status = player?.status;
		if (!current || hosting || (status !== 'refused' && status !== 'closed')) return;
		const out = untrack(() => player);
		if (gone && out) return untrack(() => gone(out));
		void goto(resolve('/join/[code]', { code: current }), { replaceState: true });
	});

	// The room's call, over this phone's own place in the room; the device that opened the room
	// also holds its Voice, Video and Chat switches, as a Storyteller does.
	/** Let in, this device gets the room's call in place of the waiting room's. */
	const waits = $derived(!!player?.waiting);
	const gameCall = followGameCall(
		() =>
			player && {
				socket: player.voiceSocket,
				code: player.code,
				player,
				noStoryteller: !waits,
				waitingRoom: waits,
				...(hosting && host.voiceSocket && { switches: host.voiceSocket })
			},
		'player',
		() => {
			if (hosting) return host.listing.current?.rules && { rules: host.listing.current.rules };
			const kept = current ? acceptedRoomRules(current) : undefined;
			return kept?.rules ? { rules: kept.rules, acceptedAt: kept.acceptedAt } : undefined;
		},
		// The device is told what is on the table, as every player's is.
		undefined,
		() => (hosting ? host.waiting : undefined)
	);
	watchModeration(() => gameCall.call);
	// The call talks as one table does, whatever a game in this room before it left behind
	// (a night, a private word, rooms to go to).
	const tuned = $derived(hosting && !!gameCall.main?.view && gameCall.main.status !== 'connecting');
	$effect(() => {
		if (!tuned) return;
		const call = untrack(() => gameCall.main);
		call?.control({ type: 'voice-communication', rules: PARTY_COMMUNICATION, deadSpeak: true });
		call?.control({ type: 'voice-phase', phase: 'day' });
		call?.control({ type: 'voice-call', members: [] });
		call?.control({ type: 'voice-rooms', count: 0 });
	});

	return {
		host,
		gameCall,
		get hosting() {
			return hosting;
		},
		get code() {
			return current;
		},
		get player() {
			return player;
		}
	};
}
