<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { chooseOwnRecording, type OwnRecordingChange } from './own-recording.ts';

	/**
	 * This person's own two Record switches (consent-wording.md): both off every game until
	 * they turn one on, which first asks that they are 18 or over. In the Record you dialog and
	 * in Call, kept in place and off while recording is off.
	 */
	interface Props {
		call: VoiceCall | undefined;
	}
	let { call }: Props = $props();
	const on = $derived(!!call?.recording.on);
	/** Bumped when a switch was refused, so it shows off again (the room was told nothing). */
	let refused = $state(0);
	async function choose(change: OwnRecordingChange): Promise<void> {
		if (call && !(await chooseOwnRecording(call, change))) refused++;
	}
</script>

<span class="own" data-testid="record-own">
	{#key refused}
		<Toggle
			label={t('voice.record.voice')}
			checked={!!call?.recording.me}
			disabled={!on}
			onChange={(voice) => void choose({ voice })}
		/>
		<!-- Each device recording its own camera comes next: kept in place, off, until it does. -->
		<Toggle
			label={t('voice.record.camera')}
			note={t('voice.record.cameraLater')}
			checked={!!call?.recording.camera}
			disabled
			onChange={(camera) => void choose({ camera })}
		/>
	{/key}
</span>

<style>
	.own {
		display: grid;
		gap: var(--space-2);
	}
</style>
