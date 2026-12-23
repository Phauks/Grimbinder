<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { YOU } from '../call-faces.ts';
	import { gameCallOf } from '../game-call.svelte.ts';
	import { recordedOf } from './own-recording.ts';

	/**
	 * What is recorded of someone, on their face while recording is on (Pro recording mockups,
	 * 2026-12-22): Voice, Camera, or both. Nothing for someone who said no.
	 */
	interface Props {
		/** Their speaker id, or `you` for this device's own face. */
		who: string;
	}
	let { who }: Props = $props();
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const what = $derived(recordedOf(call, who === YOU ? call?.you : who));
</script>

{#if what}<span
		class="rec"
		role="img"
		aria-label={t('voice.record.faceMark', { what: t(`voice.record.what.${what}`) })}
		data-testid="record-mark"><span class="dot"></span>{t(`voice.record.what.${what}`)}</span
	>{/if}

<style>
	.rec {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		padding: 0.25em 0.5em;
		border-radius: var(--radius-full);
		background: var(--danger);
		color: var(--on-button);
		font-size: 0.8rem;
		font-weight: 700;
		line-height: 1;
	}
	.dot {
		inline-size: 0.5em;
		block-size: 0.5em;
		border-radius: 50%;
		background: currentColor;
	}
</style>
