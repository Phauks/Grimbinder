<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { pingBars } from './public-game-text.ts';

	/**
	 * The trip to a listed game's room: signal bars, then the ms unless `bare`. Grey bars while
	 * it is being measured, or when it couldn't be.
	 */
	let { ms, bare = false }: { ms: number | undefined; bare?: boolean } = $props();
	const label = $derived(
		ms === undefined ? t('public-games.pingUnknown') : t('public-games.ms', { ms })
	);
</script>

<span class="ping" data-bars={ms === undefined ? 0 : pingBars(ms)} aria-label={label}
	><span class="bar"></span><span class="bar"></span><span class="bar"></span>{#if !bare}<span
			class="ms"
			aria-hidden="true">{ms === undefined ? '' : label}</span
		>{/if}</span
>

<style>
	.ping {
		display: inline-flex;
		align-items: flex-end;
		gap: 0.12em;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.bar {
		inline-size: 0.25em;
		background: var(--on-surface-muted);
		opacity: 0.35;
		border-radius: 0.1em;
	}
	.bar:nth-child(1) {
		block-size: 0.45em;
	}
	.bar:nth-child(2) {
		block-size: 0.7em;
	}
	.bar:nth-child(3) {
		block-size: 0.95em;
	}
	.ms {
		margin-inline-start: 0.35em;
		min-inline-size: 3.5em;
	}
	.ping[data-bars='1'] .bar:nth-child(1),
	.ping[data-bars='2'] .bar:nth-child(-n + 2),
	.ping[data-bars='3'] .bar {
		opacity: 1;
		background: var(--on-surface);
	}
</style>
