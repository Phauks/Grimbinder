<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SignalBars from '#lib/ui/icons/SignalBars.svelte';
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

<span class="ping" aria-label={label}
	><SignalBars lit={ms === undefined ? 0 : pingBars(ms)} />{#if !bare}<span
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
	.ms {
		margin-inline-start: 0.35em;
		min-inline-size: 3.5em;
	}
</style>
