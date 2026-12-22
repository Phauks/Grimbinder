<script lang="ts">
	import { untrack } from 'svelte';
	import type { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	/**
	 * A player's own vote on their own device: a tap on another player's seat (both rulebooks:
	 * everyone points at another player at once). It can change until everyone has voted; then the
	 * room counts them.
	 */
	interface Props {
		picks: SeatPicks;
		players: readonly string[];
		seat: number;
		/** Whom they voted for so far. */
		vote?: number;
		onvote: (seat: number) => void;
	}

	let { picks, players, seat, vote, onvote }: Props = $props();
	// Only what they are: the room sends a new table each time anyone votes, and a seat tapped on
	// this phone stays tapped through it.
	const count = $derived(players.length);
	const own = $derived(seat);

	$effect.pre(() => {
		const others = Array.from({ length: count }, (_, s) => s).filter((s) => s !== own);
		return untrack(() => picks.offer(others, 1, vote === undefined ? [] : [vote]));
	});
</script>

<p class="lead">
	{vote === undefined
		? t('one-night.voteFor')
		: t('one-night.yourVote', { name: players[vote] ?? '' })}
</p>
<div class="actions">
	<Button
		variant="accent"
		disabled={!picks.chosen.length || picks.chosen[0] === vote}
		onclick={() => onvote(picks.chosen[0])}
		data-testid="vote">{t('one-night.vote')}</Button
	>
</div>
