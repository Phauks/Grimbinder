<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { filmType } from './camera-recorder.ts';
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
	const canFilm = filmType() !== undefined;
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
		<!-- This device films its own camera (CameraRecording); one that can't keeps it off. -->
		<Toggle
			label={t('voice.record.camera')}
			description={t('voice.record.cameraWhen')}
			note={canFilm ? undefined : t('voice.record.cameraCant')}
			checked={!!call?.recording.camera}
			disabled={!on || !canFilm}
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
