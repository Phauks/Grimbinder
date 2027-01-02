<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { gameCallOf } from './game-call.svelte.ts';

	/**
	 * That the game goes further than its table: recorded, streamed live, or both, in one mark
	 * everyone in the room sees, spectators and late joiners too. It sits in the player's day box
	 * (PlayerStatusRow), its icon alone where that is narrow; `floating`, it is over the screen's
	 * top, in the gap at the left of a laptop's toolbar, so nothing moves as it comes and goes.
	 */
	interface Props {
		floating?: boolean;
	}
	let { floating = false }: Props = $props();
	const gameCall = gameCallOf();
	const recorded = $derived(!!gameCall?.call?.recording.on);
	const streamed = $derived(!!gameCall?.call?.stream?.live);
</script>

{#if recorded || streamed}<p class="mark" class:floating role="status" data-testid="live-mark">
		{#if recorded}<span class="what" data-testid="recording-mark"
				><span class="dot"></span><span class="words">{t('voice.record.mark')}</span></span
			>{/if}
		{#if streamed}<span class="what" data-testid="stream-mark"
				><Icon name="stream" weight="bold" /><span class="words">{t('stream.mark')}</span></span
			>{/if}
	</p>{/if}

<style>
	.mark {
		display: inline-flex;
		align-items: center;
		gap: 0.8em;
		block-size: fit-content;
		margin: 0;
		padding: 0.3em 0.75em;
		border-radius: var(--radius-full);
		background: var(--danger);
		color: var(--on-button);
		font-size: 0.85rem;
		font-weight: 700;
		white-space: nowrap;
		pointer-events: none;
	}
	.floating {
		position: fixed;
		z-index: var(--z-toast);
		inset-block-start: max(var(--space-2), env(safe-area-inset-top));
		inset-inline-start: 50%;
		translate: -50% 0;
	}
	.what {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
	}
	.what > :global(svg) {
		font-size: 1.2em;
	}
	.dot {
		inline-size: 0.55em;
		block-size: 0.55em;
		border-radius: 50%;
		background: currentColor;
	}
	@media (min-width: 60rem) {
		.floating {
			inset-block-start: 0.95rem;
			inset-inline-start: calc(var(--page-start, 0rem) + 7rem);
			translate: none;
		}
	}
	/* A narrow day box has room for the icons alone; their words are still read out. */
	@container (max-width: 24rem) {
		.mark:not(.floating) {
			gap: 0.4em;
			padding: 0.35em;
			font-size: 1.05rem;
		}
		.mark:not(.floating) .dot {
			margin: 0.32em;
		}
		.mark:not(.floating) .words {
			position: absolute;
			overflow: hidden;
			inline-size: 1px; /* px-ok: for screen readers only, as .visually-hidden */
			block-size: 1px; /* px-ok: as above */
			clip-path: inset(50%);
		}
	}
</style>
