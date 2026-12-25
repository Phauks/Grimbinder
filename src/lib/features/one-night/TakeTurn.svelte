<script lang="ts">
	import { untrack } from 'svelte';
	import { roleOf, type NightRules } from '#lib/core/one-night/rules.ts';
	import type { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	/**
	 * Someone voted out says whom they take with them (Before Sunup's Quick Draw), tapped round the table
	 * with `picks`. On each player's own device only the taker's phone asks; the others read who is
	 * choosing.
	 */
	interface Props {
		rules: NightRules;
		players: readonly string[];
		taker: { seat: number; role: string };
		/** Whom they may take; none on a phone that isn't theirs. */
		targets?: readonly number[];
		picks: SeatPicks;
		/** On one phone passed round, whoever holds it taps for them. */
		passed?: boolean;
		ontake: (seat: number) => void;
	}

	let { rules, players, taker, targets, picks, passed = false, ontake }: Props = $props();
	const words = $derived({
		name: players[taker.seat] ?? '',
		role: roleOf(rules, taker.role).one
	});
	const seat = $derived(taker.seat);
	const choosing = $derived(!!targets);

	$effect.pre(() => {
		void seat;
		if (choosing) return untrack(() => picks.offer([...(targets ?? [])]));
	});
</script>

{#if choosing}
	<p class="lead">{passed ? t('one-night.taker', words) : t('one-night.takerYou', words)}</p>
	<div class="actions">
		<Button
			variant="accent"
			disabled={!picks.chosen.length}
			onclick={() => ontake(picks.chosen[0])}
			data-testid="take-them">{t('one-night.takeThem')}</Button
		>
	</div>
{:else}
	<p class="lead">{t('one-night.takerChoosing', words)}</p>
{/if}
