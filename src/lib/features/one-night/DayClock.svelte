<script lang="ts">
	import type { RoundClock } from '#lib/core/word-games/table.ts';
	import WordClock from '#lib/features/word-games/WordClock.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	/**
	 * The day's clock, the length the host set. Whoever runs the table (`onrun`) starts and
	 * pauses it; on another player's own device it only counts down.
	 */
	interface Props {
		clock: RoundClock;
		onrun?: (run: boolean) => void;
	}

	let { clock, onrun }: Props = $props();
	const running = $derived(clock.since !== undefined);
</script>

<WordClock {clock} ontimeup={() => onrun?.(false)} testid="day-clock" />
{#if onrun}
	<div class="clock-row">
		{#if running}
			<Button onclick={() => onrun(false)}>{t('word-games.pauseClock')}</Button>
		{:else}
			<Button variant="accent" onclick={() => onrun(true)}>{t('word-games.startClock')}</Button>
		{/if}
	</div>
{/if}

<style>
	.clock-row {
		display: grid;
	}
</style>
