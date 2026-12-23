<script lang="ts">
	import { NIGHT_WAYS, type NightWay } from '#lib/core/data/ruleset/parts/communication.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { NightTalk } from './night-talk.ts';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * What players may do at night, a switch each (Trevor, 2026-12-23: "granular controls for what
	 * can happen at night, enabled or disable able depending on what game allows"), in Room
	 * Settings. One the game keeps for itself stays in place, off to the touch, as does one whose
	 * voice, video or chat is off for the whole room.
	 */
	interface Props {
		call: VoiceCall | undefined;
		night: NightTalk;
		/** Nothing can be changed here now: no room, or another device runs it. */
		disabled: boolean;
	}
	let { call, night, disabled }: Props = $props();

	/** What each needs on in the room by day and night. */
	const carried = $derived<Record<NightWay, boolean>>({
		voice: !!call?.room.voice,
		video: !!call?.room.video,
		chat: !!call?.chatOn,
		private: !!call?.chatOn,
		talks: !!call?.on
	});
</script>

<fieldset data-testid="night-switches">
	<legend>{t('voice.night.title')}</legend>
	{#each NIGHT_WAYS as way (way)}
		<Toggle
			label={t(`voice.night.${way}`)}
			checked={night.on(way)}
			disabled={disabled || !night.change || !night.allowed(way) || !carried[way]}
			onChange={(on) => night.change?.(way, on)}
		/>
	{/each}
</fieldset>

<style>
	fieldset {
		display: grid;
		gap: var(--space-2);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		padding: 0;
		padding-block-start: var(--space-3);
		font-weight: 600;
	}
</style>
