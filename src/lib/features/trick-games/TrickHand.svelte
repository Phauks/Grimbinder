<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { TrickRules } from '#lib/core/data/ruleset/read-trick.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { cardName } from './trick-words.ts';
	import PlayingCard from './PlayingCard.svelte';

	/**
	 * A player's own cards along the foot of the table (Trevor, 2027-01-01, picked "A. Along the
	 * foot of the board"), under what to do and its one button. Where there is room they are one
	 * row, lying over each other when there are many; on a phone, rows of cards big enough to
	 * press. It keeps the height of the round's whole hand, so the table never moves as cards go.
	 */
	interface Props {
		rules: TrickRules;
		cards: readonly string[];
		/** How many the round started with. */
		size: number;
		/** The cards that can be pressed now; the rest are faded while there are any. */
		may: readonly string[];
		chosen: readonly string[];
		onchoose: (card: string) => void;
		/** Whose a chosen card will be, when it goes to one of several players. */
		tag?: (card: string) => string | undefined;
		/** What to do now, and the button that does it. */
		label: Snippet;
		action?: Snippet;
		/** What goes in the cards' place: whose device it is, or the points. */
		instead?: Snippet;
	}

	let { rules, cards, size, may, chosen, onchoose, tag, label, action, instead }: Props = $props();

	/** The most cards a phone's row has at a size that can be pressed. */
	const ACROSS = 7;
	const rows = $derived(Math.max(1, Math.ceil(size / ACROSS)));
	const columns = $derived(Math.max(4, Math.ceil(size / rows)));
</script>

<section class="strip" aria-label={t('trick-games.hand')} data-testid="trick-hand">
	<header>
		<div class="label">{@render label()}</div>
		<div class="action">{@render action?.()}</div>
	</header>
	<div class="cards" style:--rows={rows} style:--columns={columns}>
		<!-- Holds the height of a full hand, whatever is in it. -->
		<div class="room" aria-hidden="true"></div>
		{#if instead}
			<div class="instead" {@attach moreGlow}>{@render instead()}</div>
		{:else}
			<div class="hand">
				{#each cards as card (card)}
					{@const whose = tag?.(card)}
					<button
						type="button"
						class:off={may.length > 0 && !may.includes(card)}
						aria-pressed={chosen.includes(card)}
						aria-label={whose ? `${cardName(rules, card)}, ${whose}` : cardName(rules, card)}
						disabled={!may.includes(card)}
						data-testid="trick-card-{card}"
						onclick={() => onchoose(card)}
					>
						<span class="face"
							><PlayingCard {rules} {card} />{#if whose}<span class="tag">{whose}</span>{/if}</span
						>
					</button>
				{/each}
			</div>
		{/if}
	</div>
</section>

<style>
	.strip {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3) var(--space-3);
		border-top: var(--border-width) solid var(--border);
		background: var(--surface);
		container: strip / inline-size;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		min-height: var(--tap-target);
	}
	.label {
		min-width: 0;
		font-size: 1.05rem;
	}
	/* Two lines in place on a phone, so the table stays put as what to do gets longer. */
	.label > :global(:first-child) {
		display: grid;
		align-content: center;
		min-height: 2lh;
	}
	.action {
		display: flex;
		flex: none;
		gap: var(--space-2);
	}
	.cards {
		--gap: var(--space-1);
		/* No bigger than leaves a short phone's table its room. */
		--card-width: min(
			calc((100cqi - (var(--columns) - 1) * var(--gap)) / var(--columns)),
			max(3.25rem, 9vh)
		);
		display: grid;
	}
	.cards > * {
		grid-area: 1 / 1;
		min-width: 0;
	}
	.room {
		height: calc(var(--rows) * var(--card-width) * 7 / 5 + (var(--rows) - 1) * var(--gap));
	}
	.hand {
		display: grid;
		grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
		align-content: start;
		gap: var(--gap);
	}
	.instead {
		position: relative;
		display: grid;
		align-content: safe center;
		justify-items: center;
		/* Powers to choose from, or the points once a round is over: as much of them as leaves a
		   phone's table its room. */
		max-height: max(100%, 24vh);
		box-sizing: border-box;
		padding: 0.15rem;
		overflow-y: auto;
	}
	button {
		min-width: 0;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	button:disabled {
		cursor: default;
	}
	.face {
		position: relative;
		display: block;
		width: var(--card-width);
		margin-inline: auto;
		border-radius: 8% / 5.7%;
	}
	/* A card under another shows through a faded one, so it is darkened instead. */
	.off .face {
		filter: brightness(0.55);
	}
	button[aria-pressed='true'] .face {
		outline: 0.2rem solid var(--accent);
		outline-offset: -0.05rem;
	}
	.tag {
		position: absolute;
		inset: auto 0 0;
		overflow: hidden;
		padding: 0.1em 0.2em;
		background: var(--accent);
		color: var(--on-accent);
		font-size: 0.75rem;
		text-align: center;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* Room for one row: the cards at their full size, each over the last once they don't fit. */
	@container strip (min-width: 40rem) {
		.label > :global(:first-child) {
			min-height: 1lh;
		}
		.cards {
			--card-width: clamp(4rem, 12vh, 6rem);
			--lift: 0.6rem;
			padding-top: var(--lift);
		}
		.room {
			height: calc(var(--card-width) * 7 / 5);
		}
		.instead {
			max-height: none;
			contain: size;
		}
		.hand {
			display: flex;
			justify-content: center;
			gap: 0;
		}
		button {
			flex: 0 1 calc(var(--card-width) + var(--space-2));
		}
		button:last-child {
			flex-shrink: 0;
		}
		.face {
			margin: 0;
		}
		button[aria-pressed='true'] .face {
			translate: 0 calc(-1 * var(--lift));
		}
	}
</style>
