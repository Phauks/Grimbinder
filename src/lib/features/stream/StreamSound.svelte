<script lang="ts">
	import { onDestroy } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { SpeakingMeter } from '#lib/features/voice/speaking.ts';
	import type { RemoteMedia } from '#lib/features/voice/voice-call.svelte.ts';

	/**
	 * The voices of a stream's page, and who of them is talking. OBS lets a page play sound at
	 * once; a browser holds it back until the page is pressed, so a button asks for that there.
	 */
	interface Props {
		media: readonly RemoteMedia[];
		/** Who is talking now, by speaker id. */
		speaking: readonly string[];
		/** The browser's counts of the page's connection, which say how loud each voice is. */
		stats: () => Promise<RTCStatsReport> | undefined;
	}
	// eslint-disable-next-line no-useless-assignment -- bindable: the page rings whoever talks
	let { media, speaking = $bindable(), stats }: Props = $props();
	const voices = $derived(media.filter((one) => one.kind === 'audio'));

	const meter = new SpeakingMeter(
		(ids) => (speaking = ids),
		() => stats()
	);
	$effect(() => meter.watch(voices.map(({ speaker, stream }) => ({ id: speaker, stream }))));
	onDestroy(() => meter.stop());

	let held = $state(false);
	/** Bumped by the press, so every voice starts again. */
	let pressed = $state(0);
	const play = (stream: MediaStream) => (audio: HTMLAudioElement) => {
		audio.srcObject = stream;
		void pressed;
		audio.play().catch((error: unknown) => {
			if (error instanceof DOMException && error.name === 'NotAllowedError') held = true;
		});
		return () => (audio.srcObject = null);
	};
</script>

{#each voices as one (one.mid)}<audio {@attach play(one.stream)}></audio>{/each}
{#if held && voices.length}<div class="held">
		<Button
			variant="accent"
			icon="sound"
			onclick={() => {
				held = false;
				pressed++;
			}}>{t('stream.page.sound')}</Button
		>
	</div>{/if}

<style>
	.held {
		position: absolute;
		inset-block-end: var(--space-4);
		inset-inline-start: 50%;
		translate: -50% 0;
		z-index: var(--z-above);
	}
</style>
