<script lang="ts">
	import { heldOf } from '#lib/core/sync/room-voice-moderation.ts';
	import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Menu from '#lib/ui/primitives/Menu.svelte';

	/**
	 * The Storyteller's ⋯ beside one person in the call (Trevor, 2026-12-17: moderation mockups
	 * OK'd): mute, turn off the camera, or take them out of the call, each undone from the same
	 * place. Someone taken out is let back in from the "Out of the call" list (CallOutList).
	 * The room enforces each one (core/sync/room-voice-moderation.ts), not this phone.
	 */
	interface Props {
		call: VoiceCall;
		member: string;
		/** Their name, for the menu's accessible name only. */
		name: string;
	}
	let { call, member, name }: Props = $props();
	const held = $derived(heldOf(call.moderation, member));
</script>

<Menu
	label={t('voice.moderation.menu', { name })}
	triggerAttrs={{ 'data-testid': 'call-moderation-menu', 'data-member': member }}
	items={[
		...(call.hands.includes(member)
			? [
					{
						value: 'lower-hand',
						icon: 'callHand' as const,
						label: t('voice.hand.lowerTheirs'),
						onSelect: () => call.lowerHand(member)
					}
				]
			: []),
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
			value: 'remove',
			icon: 'callRemove',
			label: held.removed ? t('voice.moderation.letBack') : t('voice.moderation.remove'),
			onSelect: () => call.moderate(member, 'remove', !held.removed)
		}
	]}
/>
