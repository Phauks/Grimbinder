import { heldOf } from '#lib/core/sync/room-voice-moderation.ts';
import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { MenuEntry } from '#lib/ui/primitives/Menu.svelte';

/**
 * What the device that runs the room can do about one person in its call (Trevor, 2026-12-17:
 * moderation mockups OK'd), in their ⋯: lower their hand, mute, turn off the camera, or take
 * them out of the call, each undone from the same place. Nothing while the call is off. The room
 * enforces each one (core/sync/room-voice-moderation.ts), not this device.
 */
export function callEntries(call: VoiceCall | undefined, member: string): MenuEntry[] {
	if (!call?.on) return [];
	const held = heldOf(call.moderation, member);
	const lowerHand: MenuEntry = {
		value: 'lower-hand',
		icon: 'callHand',
		label: t('voice.hand.lowerTheirs'),
		onSelect: () => call.lowerHand(member)
	};
	return [
		...(call.hands.includes(member) ? [lowerHand] : []),
		{
			value: 'mute',
			icon: 'micOff',
			label: held.muted ? t('voice.moderation.unmute') : t('voice.moderation.mute'),
			onSelect: () => call.moderate(member, 'mute', !held.muted)
		},
		{
			value: 'camera',
			icon: 'cameraOff',
			label: held.cameraOff ? t('voice.moderation.cameraOn') : t('voice.moderation.cameraOff'),
			onSelect: () => call.moderate(member, 'camera', !held.cameraOff)
		},
		{
			value: 'out-of-call',
			icon: 'callRemove',
			label: held.removed ? t('voice.moderation.letBack') : t('voice.moderation.remove'),
			onSelect: () => call.moderate(member, 'remove', !held.removed)
		}
	];
}
