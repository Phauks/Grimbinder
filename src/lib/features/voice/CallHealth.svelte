<script lang="ts">
	/**
	 * The call's own upkeep, shown with the call (online play): which camera and microphone it
	 * uses, Mirror my camera, a check that the microphone hears, what is wrong and how to fix it, "Reconnecting"
	 * while a dropped call joins again, and a tap to start the others' sound when the browser
	 * waits for one. Every line has its place from the start, so nothing moves when it fills.
	 */
	import { onDestroy, type Snippet } from 'svelte';
	import type { MediaKind } from '#lib/core/sync/room-voice.ts';
	import type { MediaInput } from '#lib/core/sync/call-devices.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import NoiseChoice from './NoiseChoice.svelte';
	import Sensitivity from './Sensitivity.svelte';
	import { MicCheck } from './mic-check.svelte.ts';
	import type { CallKeeper } from './call-keeper.svelte.ts';
	import { problemText, thisPlatform } from './call-media.ts';

	interface Props {
		keeper: CallKeeper;
		/** Why the call itself couldn't start here, or has no microphone. */
		callProblem?: string;
		/** What turns each on and off, at the end of its row. */
		onOff?: Snippet<[MediaKind]>;
		/** When the microphone is heard, under it (CallSetup's Talk). */
		talk?: Snippet;
		/** The person's own choices about their camera, under Mirror my camera (CallSetup's I sign). */
		camera?: Snippet;
	}
	let { keeper, callProblem, onOff, talk, camera }: Props = $props();

	/** The system's default device, as the drop-downs' first choice. */
	const DEFAULT = '';

	function choices(inputs: MediaInput[], kind: MediaKind) {
		const noun = kind === 'audio' ? 'Microphone' : 'Camera';
		return [
			{ value: DEFAULT, label: 'Default' },
			// Labels are empty until the person has allowed the microphone or camera once.
			...inputs.map((input, i) => ({
				value: input.deviceId,
				label: input.label || `${noun} ${i + 1}`
			}))
		];
	}

	const blocked = $derived(
		keeper.permission === 'denied' ? problemText('denied', ['audio'], thisPlatform()) : undefined
	);

	const check = new MicCheck();
	onDestroy(() => check.stop());

	const problem = $derived(keeper.problem ?? check.problem ?? callProblem ?? blocked);
</script>

<div class="health">
	<!-- The camera's choices come first, so a signer finds I sign on a phone without scrolling. -->
	<div class="row">
		<span class="field"
			><Select
				label={t('voice.health.camera')}
				value={keeper.picked.video ?? DEFAULT}
				options={choices(keeper.cameras, 'video')}
				onChange={(id) => keeper.pick('video', id || undefined)}
				testid="call-camera-device"
			/></span
		>
		{@render onOff?.('video')}
	</div>
	<Toggle
		label={t('voice.health.mirror')}
		description={t('voice.health.mirrorHint')}
		checked={keeper.picked.mirror === true}
		onChange={(mirrored) => keeper.setMirror(mirrored)}
	/>
	{@render camera?.()}
	<div class="row">
		<span class="field"
			><Select
				label={t('voice.health.mic')}
				value={keeper.picked.audio ?? DEFAULT}
				options={choices(keeper.mics, 'audio')}
				onChange={(id) => keeper.pick('audio', id || undefined)}
				testid="call-mic-device"
			/></span
		>
		{@render onOff?.('audio')}
	</div>
	<Sensitivity
		{check}
		onCheck={() => void check.start(keeper.deviceFor('audio'))}
		onChange={() => void keeper.sensitivityChanged()}
	/>
	<NoiseChoice onChange={() => void keeper.noiseChanged()} />
	{@render talk?.()}
	<!-- One place for both, kept free: a problem, or that a dropped call is joining again. -->
	<div class="lines">
		<p aria-live="polite" data-testid="call-reconnecting">
			{keeper.reconnecting && !problem ? t('voice.health.reconnecting') : ''}
		</p>
		<p aria-live="polite" data-testid="call-problem">{problem ?? ''}</p>
	</div>
	<Button onclick={() => keeper.hear()} disabled={keeper.silent === 0} data-testid="call-hear"
		>{t('voice.health.hear')}</Button
	>
</div>

<style>
	.health {
		display: grid;
		gap: var(--space-3);
		inline-size: 100%;
	}
	.row {
		display: flex;
		align-items: end;
		gap: var(--space-2);
	}
	.field {
		flex: 1;
		min-inline-size: 0;
	}
	/* The drop-down fills its row, so a long device name has the most room. */
	.field :global([data-part='control']),
	.field :global([data-part='trigger']) {
		inline-size: 100%;
	}
	.lines {
		display: grid;
		min-block-size: 2lh;
		color: var(--on-surface-muted);
	}
	.lines p {
		grid-area: 1 / 1;
		margin: 0;
	}
</style>
