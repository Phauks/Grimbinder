/** Into a game from its voice channel. The call there ends once the game's screen opens. */
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import type { ChannelGame } from '#lib/core/sync/voice-channel.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { roomJoinPath } from '#lib/features/room/join-link.ts';
import { roomSetup } from '#lib/features/room/room-setup.svelte.ts';
import type { ChannelPlace } from './channel-call.svelte.ts';
import { channelNow } from './channel-now.svelte.ts';

/** This device's own Room, whose people are to come from `place` (start-game.svelte.ts). */
export function startGame(place: ChannelPlace): void {
	channelNow.startingFrom = place;
	// People in a call are apart, so the room is an online one.
	roomSetup.update({ place: 'online' });
	void goto(resolve('/room'));
}

/** The game's room: whoever started it goes back to their own. */
export function goToGame({ by, code }: ChannelGame): void {
	void goto(by === account.user?.username ? resolve('/room') : roomJoinPath(code));
}
