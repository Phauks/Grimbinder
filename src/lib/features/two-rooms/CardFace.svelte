<script lang="ts">
	import type { Team } from '#lib/core/two-rooms/two-rooms.ts';
	import { cardGoal, cardName, colourName } from './two-rooms-text.ts';

	/**
	 * A Two Rooms and a Boom card as a round face in its team's colour: the card, or only its
	 * colour when a player shares just that. `big` fills the phone held up to someone.
	 */
	interface Props {
		card: string;
		team: Team;
		colourOnly?: boolean;
		big?: boolean;
	}

	let { card, team, colourOnly = false, big = false }: Props = $props();
</script>

<span
	class="face {team}"
	class:big
	data-testid="two-rooms-card"
	data-card={colourOnly ? team : card}
>
	{#if colourOnly}
		<strong>{colourName(team)}</strong>
	{:else}
		<strong>{cardName(card)}</strong>
		{#if !big}<span class="goal">{cardGoal(card)}</span>{/if}
	{/if}
</span>

<style>
	.face {
		display: grid;
		place-items: center;
		align-content: center;
		gap: var(--space-1);
		box-sizing: border-box;
		width: calc(9 * var(--u));
		height: calc(9 * var(--u));
		padding: var(--space-3);
		border-radius: 50%;
		background: var(--token-face);
		color: var(--on-token);
		text-align: center;
		box-shadow: 0 0 0 calc(0.3 * var(--u)) var(--ring);
	}
	.blue {
		--ring: var(--good);
		--on-ring: var(--on-good);
	}
	.red {
		--ring: var(--evil);
		--on-ring: var(--on-evil);
	}
	.grey {
		--ring: var(--on-surface-muted);
		--on-ring: var(--surface);
	}
	.big {
		width: min(calc(12 * var(--u)), 80vw);
		height: min(calc(12 * var(--u)), 80vw);
		background: var(--ring);
		color: var(--on-ring);
	}
	strong {
		font-size: 1.5rem;
		line-height: 1.1;
	}
	.big strong {
		font-size: 2.4rem;
	}
	.goal {
		font-size: 0.85rem;
	}
</style>
