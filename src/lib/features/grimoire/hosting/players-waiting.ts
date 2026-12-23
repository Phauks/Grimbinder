import type { RoomHost } from '#lib/features/room/host.svelte.ts';
import { unreadCount } from '#lib/features/voice/chat/conversations.ts';
import { callTrouble } from '#lib/features/voice/call-state.ts';
import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';

/**
 * What waits on the pane's Players, for its rail and a phone's bar alike: with the chat screen,
 * its unread lines (the players' messages to the Storyteller among them, Trevor 2026-12-17:
 * chat takes over messaging) and the pictures and cameras still to judge; without it, the inbox's own count.
 * `outside` is who waits to be let into the room (room-waiting.ts), and `call` is 1 while something stops this device from being heard or seen, which its Call view says.
 */
export function playersWaiting(
	host: RoomHost,
	call: VoiceCall | undefined
): { unread: number; urgent: boolean; outside: number; call: number } {
	const unread = call
		? host.inbox.pictureReports.length + unreadCount(call, call.chatRead)
		: host.code
			? host.inbox.unread
			: 0;
	// Reported cameras wait for a verdict as reported pictures do (call moderation).
	const cameras = call?.moderation.reports?.length ?? 0;
	return {
		unread: unread + cameras,
		urgent: host.inbox.urgent || cameras > 0,
		outside: host.waiting.people.length,
		call: callTrouble(call) ? 1 : 0
	};
}
