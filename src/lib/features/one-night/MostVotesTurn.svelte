<script lang="ts">
	import type { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';

	/**
	 * The table's vote, recorded on the phone: everyone points at once, then whoever holds it
	 * taps the seats that got the most votes, everyone tied. With `noOne`, a chip says no one got
	 * that many (Before Sunup: with two votes on no one, no one dies).
	 */
	interface Props {
		picks: SeatPicks;
		/** How many players there are: any of them may be tapped. */
		count: number;
		question: string;
		noOne?: number;
		submitLabel: string;
		onvote: (seats: number[]) => void;
	}

	let { picks, count, question, noOne, submitLabel, onvote }: Props = $props();
	let none = $state(false);
	// The clock starting or pausing changes the game, not this, so the seats tapped stay.
	const players = $derived(count);

	$effect.pre(() =>
		picks.offer(
			Array.from({ length: players }, (_, seat) => seat),
			players
		)
	);
	// A seat tapped says someone did.
	$effect.pre(() => {
		if (picks.chosen.length) none = false;
	});
</script>

<p class="lead">{question}</p>
{#if noOne}
	<div>
		<Chip
			pressed={none}
			onclick={() => {
				none = !none;
				picks.chosen = [];
			}}>{t('one-night.noOneGot', { least: noOne })}</Chip
		>
	</div>
{/if}
<div class="actions">
	<Button
		variant="accent"
		disabled={!picks.chosen.length && !none}
		onclick={() => onvote(none ? [] : [...picks.chosen].sort((a, b) => a - b))}
		data-testid="vote-done">{submitLabel}</Button
	>
</div>
