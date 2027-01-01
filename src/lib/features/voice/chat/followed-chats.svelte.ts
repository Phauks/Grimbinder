/**
 * Following one player (plan M235, core/sync/room-follow.ts) in the call's chats: a follower's
 * show that player's, and everyone's say when more than two read a private one.
 */
import { untrack } from 'svelte';
import type { FollowSeen } from '#lib/core/sync/room.ts';
import { followedName, followersIn } from '#lib/features/room/followed-view.ts';
import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
import type { VoiceCall } from '../voice-call.svelte.ts';

/** Tells the call who followed whom, and who does now. Call from a component's setup. */
export function tellFollowed(
	call: () => VoiceCall | undefined,
	follows: () => readonly FollowSeen[]
): void {
	$effect(() => {
		const current = call();
		const now = follows();
		if (current) untrack(() => (current.followLog = now));
	});
}

/** A player's or spectator's device, as its room tells it whom it follows and who is followed. */
export function followChats(held: {
	readonly main: VoiceCall | undefined;
	readonly player: RoomPlayer | undefined;
}): void {
	$effect(() => {
		const { main, player } = held;
		if (!main || !player) return;
		const { view } = player;
		const following = view?.following;
		const name = followedName(view);
		untrack(() =>
			main.follow(
				following &&
					name && {
						id: following.memberId,
						name,
						since: following.since,
						reads: following.shares.includes('messages')
					}
			)
		);
	});
	tellFollowed(
		() => (held.player ? held.main : undefined),
		() => held.player?.view?.follows ?? []
	);
	// The room holds back what someone blocked writes from who reads along, so it is told whom
	// this device blocked; and a player who blocks a follower sends them away.
	$effect(() => {
		const { main, player } = held;
		const { view } = player ?? {};
		if (!main || !player || !view) return;
		if (view.following || view.mayFollow || view.followers !== undefined) main.tellBlocks();
		const blocked = main.blocks?.people;
		for (const { follower } of followersIn(view.follows, view.me.seatId))
			if (blocked?.has(follower)) player.send({ type: 'follower-stop', memberId: follower });
	});
}
