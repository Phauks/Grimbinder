<script lang="ts">
	import type { SeatId } from '#lib/core/model/index.ts';
	import { handCounted, type NominationVoteView } from '#lib/core/sync/room.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	/**
	 * A player's own hand in a vote on a nomination: up or down until the count reaches it. Seen
	 * but off once it is counted, and for a player with no vote to give.
	 */
	interface Props {
		vote: NominationVoteView;
		mine: SeatId;
		onHand: (up: boolean) => void;
	}

	let { vote, mine, onHand }: Props = $props();

	const up = $derived(vote.hands.includes(mine));
	const off = $derived(
		!vote.order.includes(mine) || !!vote.barred?.includes(mine) || handCounted(vote, mine)
	);
	/** Both names keep the button one width, so it doesn't move under the thumb. */
	const names = $derived([t('nomination-vote.raise'), t('nomination-vote.lower')]);
</script>

<Button
	variant={up ? undefined : 'accent'}
	icon="vote"
	disabled={off}
	data-testid="raise-hand"
	onclick={() => onHand(!up)}
	><span class="names"
		>{#each names as name, i (name)}<span data-off={i !== (up ? 1 : 0) || undefined}>{name}</span
			>{/each}</span
	></Button
>

<style>
	.names {
		display: grid;
	}
	.names > span {
		grid-area: 1 / 1;
	}
	.names > [data-off] {
		visibility: hidden;
	}
</style>
