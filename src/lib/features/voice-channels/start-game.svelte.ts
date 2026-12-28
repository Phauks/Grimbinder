/**
 * A game from a voice channel (Trevor, 2026-12-27: "These voice channels in groups could also be
 * converted into game rooms"): Play a game opens this device's own Room, with voice on,
 * and then the people still in the channel are asked whether they play. Whoever doesn't goes on
 * talking there.
 */
import { onDestroy, untrack } from 'svelte';
import { VOICE_PLAY_API } from '#lib/core/protocol/messages/messages-protocol.ts';
import type { ClientMessage } from '#lib/core/sync/room.ts';
import type { VoiceClientMessage } from '#lib/core/sync/room-voice-protocol.ts';
import { call } from '#lib/features/account/account-api.ts';
import type { RoomHost } from '#lib/features/room/host.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { channelNow } from './channel-now.svelte.ts';

/** Call it while the Room's screen starts. A room with a game on asks nobody until it is put away. */
export function askChannelToPlay(host: RoomHost): void {
	$effect(() => {
		const from = channelNow.startingFrom;
		const { code, voiceSocket } = host;
		if (!from || !code || !voiceSocket || host.status !== 'open' || !host.lobby?.open) return;
		untrack(() => {
			channelNow.startingFrom = undefined;
			// Not video: a camera in a channel asks for 18, and a game's room asks nobody, so whoever
			// runs it turns video on.
			const on: VoiceClientMessage = { type: 'voice-on', on: true, kind: 'audio' };
			voiceSocket.send(on as unknown as ClientMessage);
			call(VOICE_PLAY_API, 'POST', { chat: from.channel, room: code }).catch(() =>
				toast(t('voice-channels.notAsked', { name: from.name }))
			);
		});
	});
	onDestroy(() => (channelNow.startingFrom = undefined));
}
