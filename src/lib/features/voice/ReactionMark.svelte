<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { YOU } from './call-faces.ts';
	import { gameCallOf } from './game-call.svelte.ts';

	/**
	 * The quick emoji someone in the call just sent (Trevor, 2026-12-23), on their seat and on
	 * their face, for a few seconds. Nothing the rest of the time.
	 */
	interface Props {
		/** Their speaker id, or `you` for this device's own face. */
		who: string;
	}
	let { who }: Props = $props();
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const id = $derived(who === YOU ? call?.you : who);
	const shown = $derived(id ? call?.reactions.of(id) : undefined);
</script>

{#if shown}{#key shown.number}<span
			class="reaction"
			role="img"
			aria-label={t('voice.react.sent', { emoji: shown.emoji })}
			data-testid="reaction-mark">{shown.emoji}</span
		>{/key}{/if}

<style>
	.reaction {
		display: grid;
		place-items: center;
		inline-size: 1.7em;
		block-size: 1.7em;
		border-radius: 50%;
		background: var(--on-surface);
		box-shadow: var(--shadow);
		font-size: 1.5rem;
		line-height: 1;
		animation: reaction-in var(--duration-normal) var(--ease-out);
	}
	@keyframes reaction-in {
		from {
			opacity: 0;
			transform: translateY(40%) scale(0.4);
		}
	}
</style>
