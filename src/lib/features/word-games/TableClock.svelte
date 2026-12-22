<script lang="ts">
	import type { RoundClock } from '#lib/core/word-games/table.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import WordClock from './WordClock.svelte';

	/**
	 * The round's clock in the middle of the table (TableGameScreen's `centre`), with the button
	 * that starts and pauses it. Without `onrun` it only shows the time.
	 */
	interface Props {
		clock: RoundClock;
		ontimeup: () => void;
		/** Start the clock (true) or pause it. */
		onrun?: (run: boolean) => void;
		testid?: string;
	}

	let { clock, ontimeup, onrun, testid }: Props = $props();
	const running = $derived(clock.since !== undefined);
</script>

<WordClock {clock} {ontimeup} {testid} />
{#if onrun}
	<Button variant={running ? undefined : 'accent'} onclick={() => onrun(!running)}
		>{running ? t('word-games.pauseClock') : t('word-games.startClock')}</Button
	>
{/if}
