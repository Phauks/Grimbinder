<script lang="ts">
	import type { SeatId } from '#lib/core/model/index.ts';
	import { handCounted, type NominationVoteView } from '#lib/core/sync/room.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	/**
	 * A player's own hand in a vote on a nomination: up or down until the count reaches it. Seen
	 * but off once it is counted, and for a player with no vote to give. A dead player's says that
	 * it uses their ghost vote, in the cream of one (Trevor, 2026-12-24: "Show special / different
	 * vote button when a player is dead and using their ghost vote").
	 */
	interface Props {
		vote: NominationVoteView;
		mine: SeatId;
		/** A hand up spends this player's ghost vote. */
		ghost?: boolean;
		/** Seen by someone following the player: only the player raises it. */
		readOnly?: boolean;
		onHand: (up: boolean) => void;
	}

	let { vote, mine, ghost = false, readOnly = false, onHand }: Props = $props();

	const up = $derived(vote.hands.includes(mine));
	const off = $derived(
		readOnly ||
			!vote.order.includes(mine) ||
			!!vote.barred?.includes(mine) ||
			handCounted(vote, mine)
	);
	/** Both names keep the button one width, so it doesn't move under the thumb. */
	const names = $derived([
		t(ghost ? 'nomination-vote.ghost' : 'nomination-vote.raise'),
		t('nomination-vote.lower')
	]);
</script>

<span class="hand" class:ghost={ghost && !up && !off}
	><Button
		variant={up ? undefined : 'accent'}
		icon={ghost ? 'ghostVote' : 'vote'}
		disabled={off}
		data-testid="raise-hand"
		onclick={() => onHand(!up)}
		><span class="names"
			>{#each names as name, i (name)}<span data-off={i !== (up ? 1 : 0) || undefined}>{name}</span
				>{/each}</span
		></Button
	></span
>

<style>
	.hand,
	.names {
		display: grid;
	}
	/* The ghost vote's own colours, as its count's (CountBadge). */
	.ghost {
		--accent: var(--token-face);
		--accent-edge: var(--token-face);
		--accent-shade: var(--token-rim);
		--on-accent: var(--on-token);
	}
	.names > span {
		grid-area: 1 / 1;
	}
	.names > [data-off] {
		visibility: hidden;
	}
</style>
