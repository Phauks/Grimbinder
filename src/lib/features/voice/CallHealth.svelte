<script lang="ts">
	/**
	 * The call's own upkeep, shown with the call (online play): which microphone and camera it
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
	import { VoiceCleaner } from './voice-cleaner.ts';
	import type { CallKeeper } from './call-keeper.svelte.ts';
	import { MediaOpenError, openTrack, problemText, thisPlatform } from './call-media.ts';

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

	// Check microphone: a few seconds of the microphone's level, before or during the call.
	const CHECK_MS = 8000;
	let level = $state(0);
	let checking = $state(false);
	let checkProblem = $state<string>();
	let stopCheck: (() => void) | undefined;

	async function check(): Promise<void> {
		stopCheck?.();
		checkProblem = undefined;
		const cleaner = new VoiceCleaner();
		let track: MediaStreamTrack;
		try {
			track = await openTrack('audio', keeper.deviceFor('audio'));
		} catch (error) {
			checkProblem =
				error instanceof MediaOpenError
					? problemText(error.problem, ['audio'], thisPlatform())
					: 'The microphone could not be opened.';
			return;
		}
		checking = true;
		const context = new AudioContext();
		// Created after the wait for the microphone, it may start suspended (autoplay rules).
		await context.resume().catch(() => {});
		const analyser = context.createAnalyser();
		analyser.fftSize = 512;
		// What the others would hear: with Strong, typing leaves the level empty.
		const heard = await cleaner.clean(track);
		context.createMediaStreamSource(new MediaStream([heard])).connect(analyser);
		const samples = new Float32Array(analyser.fftSize);
		let frame = requestAnimationFrame(function measure() {
			analyser.getFloatTimeDomainData(samples);
			let sum = 0;
			for (const s of samples) sum += s * s;
			// Speech sits around 0.02 to 0.2 RMS: shown on a square-root scale so talking fills it,
			// falling back slowly so a short sound stays readable.
			const now = Math.min(1, Math.sqrt(Math.sqrt(sum / samples.length) * 5));
			level = Math.max(now, level * 0.95);
			frame = requestAnimationFrame(measure);
		});
		const timer = setTimeout(() => stopCheck?.(), CHECK_MS);
		stopCheck = () => {
			cancelAnimationFrame(frame);
			clearTimeout(timer);
			cleaner.stop();
			track.stop();
			void context.close();
			checking = false;
			level = 0;
			stopCheck = undefined;
		};
	}

	onDestroy(() => stopCheck?.());

	const problem = $derived(keeper.problem ?? checkProblem ?? callProblem ?? blocked);
</script>

<div class="health">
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
	<div class="row">
		<div
			class="level"
			role="meter"
			aria-label={t('voice.health.level')}
			aria-valuemin="0"
			aria-valuemax="100"
			aria-valuenow={Math.round(level * 100)}
			data-testid="call-level"
			data-checking={checking}
		>
			<span style:inline-size="{level * 100}%"></span>
		</div>
		<Button onclick={check} disabled={checking} data-testid="call-check"
			>{t('voice.health.check')}</Button
		>
	</div>
	<NoiseChoice onChange={() => void keeper.noiseChanged()} />
	{@render talk?.()}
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
		checked={keeper.picked.mirror === true}
		onChange={(mirrored) => keeper.setMirror(mirrored)}
	/>
	{@render camera?.()}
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
	.field,
	.level {
		flex: 1;
		min-inline-size: 0;
	}
	/* The drop-down fills its row, so a long device name has the most room. */
	.field :global([data-part='control']),
	.field :global([data-part='trigger']) {
		inline-size: 100%;
	}
	.level {
		align-self: center;
		block-size: var(--u);
		border-radius: var(--radius-sm);
		background: var(--surface-hover);
		overflow: hidden;
	}
	.level span {
		display: block;
		block-size: 100%;
		background: var(--accent);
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
