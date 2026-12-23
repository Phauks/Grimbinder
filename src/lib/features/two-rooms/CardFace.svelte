<script lang="ts">
	import { teamTone } from '#lib/core/data/character-type.ts';
	import { cardOf, type RoomsParts } from '#lib/core/two-rooms/rules.ts';
	import { cardName, sideName } from './rooms-text.ts';

	/**
	 * A card of a game of two rooms as a round face in its team's colour: the card, or only its
	 * colour when a player shares just that. `big` fills the phone held up to someone,
	 * and `small` is one of many on the Game designer.
	 */
	interface Props {
		rules: RoomsParts;
		card: string;
		/** Its side, by its id. */
		team: string;
		colourOnly?: boolean;
		big?: boolean;
		small?: boolean;
	}

	let { rules, card, team, colourOnly = false, big = false, small = false }: Props = $props();
</script>

<span
	class="face"
	class:big
	class:small
	data-team={teamTone(team, rules) ?? 'neutral'}
	data-testid="two-rooms-card"
	data-card={colourOnly ? team : card}
>
	{#if colourOnly}
		<strong>{sideName(rules, team)}</strong>
	{:else}
		<strong>{cardName(rules, card)}</strong>
		{#if !big}<span class="goal">{cardOf(rules, card)?.ability}</span>{/if}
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
	.face[data-team='good'] {
		--ring: var(--good);
		--on-ring: var(--on-good);
	}
	.face[data-team='evil'] {
		--ring: var(--evil);
		--on-ring: var(--on-evil);
	}
	.face[data-team^='team-'] {
		--ring: var(--team);
		--on-ring: var(--on-team);
	}
	.face[data-team='neutral'] {
		--ring: var(--on-surface-muted);
		--on-ring: var(--surface);
	}
	.big {
		width: min(calc(12 * var(--u)), 80vw);
		height: min(calc(12 * var(--u)), 80vw);
		background: var(--ring);
		color: var(--on-ring);
	}
	.small {
		width: min(8.6rem, 100%);
		height: auto;
		aspect-ratio: 1;
		padding: 0.6rem;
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
	.small strong {
		font-size: 1.05rem;
	}
	.small .goal {
		font-size: 0.72rem;
	}
	/* Three to a line on a phone leaves room for its name alone. */
	@container (max-width: 24rem) {
		.small {
			padding: 0.2rem;
		}
		.small strong {
			font-size: 0.85rem;
		}
		.small .goal {
			display: none;
		}
	}
</style>
