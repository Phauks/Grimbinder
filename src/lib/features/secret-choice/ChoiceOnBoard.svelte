<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { Chooser } from '#lib/core/secret-choice/types.ts';
	import type { SecretChoiceView } from '#lib/core/sync/room.ts';
	import Sentence from '#lib/features/characters/Sentence.svelte';
	import BoardCard from '#lib/features/player/BoardCard.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { SeatPoint } from '#lib/ui/seating/seat-layout.ts';
	import ChoiceInput from './ChoiceInput.svelte';
	import { outcomeText } from './outcome-text.ts';
	import PickFace from './PickFace.svelte';

	/**
	 * A secret choice in the middle of the board, the same card on the Storyteller's, a player's
	 * and Public Town's (Trevor picked A, 2027-01-01: in the middle, not on the seats): what to
	 * choose from, then who has chosen, then what each one chose, face to face, and who won.
	 */
	interface Props {
		choice: SecretChoiceView;
		nameOf: (chooser: Chooser) => PlayerName;
		/** The players to choose from, when it is a player that is chosen. */
		seats: readonly { seatId: string; name: PlayerName }[];
		/** This device's player chooses; none for whoever only watches. */
		onPick?: (pick: string) => void;
		/** The ✕: the Storyteller's ends it for everyone; a player's own puts away what came of it. */
		onClose?: () => void;
		/** Under the name of someone yet to choose: the Storyteller's Pass device. */
		pass?: Snippet<[Chooser]>;
		/** The Storyteller's buttons, along the card's foot. */
		actions?: Snippet;
		points: readonly SeatPoint[];
		/** How wide a seat's token is, in px. */
		size: number;
		board: { width: number; height: number };
		/** Where it is on the board, in px, for what keeps clear of it. */
		box?: { x: number; y: number; w: number; h: number };
	}

	let {
		choice,
		nameOf,
		seats,
		onPick,
		onClose,
		pass,
		actions,
		points,
		size,
		board,
		box = $bindable()
	}: Props = $props();

	const { rule, choosers, ready, outcome, picks } = $derived(choice);
	const asks = $derived(!!onPick && !!choice.mine && choice.chose === undefined && !outcome);
	const text = $derived(outcome && outcomeText(rule, outcome));
	/** Two stand face to face; more are in rows. */
	const two = $derived(choosers.length === 2);
	/** Most first, for a number, so the winner leads. */
	const shown = $derived.by(() => {
		if (!picks || rule.from !== 'number') return choosers;
		const by = rule.wins === 'lowest' ? 1 : -1;
		return choosers.toSorted((a, b) => by * (Number(picks[a]) - Number(picks[b])));
	});
	const won = (chooser: Chooser) =>
		!!outcome &&
		(outcome.winners.includes(chooser) ||
			(!outcome.winners.length && !!outcome.won && picks?.[chooser] === outcome.won));
</script>

<BoardCard
	label={rule.name}
	testid="secret-choice"
	{points}
	{size}
	{board}
	roomy
	{onClose}
	bind:box
>
	{#snippet head()}<span>{rule.name}</span>{/snippet}
	<div class="body">
		{#if asks}
			<strong class="title">{t('secret-choice.ask')}</strong>
			{#key choice.round}<ChoiceInput {rule} {seats} onPick={(pick) => onPick?.(pick)} />{/key}
			<span class="state">
				{#each choosers as chooser (chooser)}{#if ready.includes(chooser)}<PlayerBadge
							name={nameOf(chooser)}
						/>{/if}{/each}{#if ready.length}{t('secret-choice.chosen')}{/if}
			</span>
		{:else}
			{#if !outcome?.byHand}
				<div class="picks" class:two class:waits={!outcome} data-testid="secret-picks">
					{#each shown as chooser, i (chooser)}
						{#if two && i}<span class="vs">{t('secret-choice.versus')}</span>{/if}
						{@const has = ready.includes(chooser)}
						{@const pick = picks?.[chooser]}
						<div class="one" data-chooser={chooser} data-won={won(chooser) || undefined}>
							{#if pick !== undefined && rule.from === 'player'}<span class="player"
									><PlayerBadge name={nameOf(pick)} /></span
								>{:else}<PickFace
									{rule}
									{pick}
									ready={has}
									won={won(chooser)}
									lost={!!outcome?.winners.length && !won(chooser)}
								/>{/if}
							<PlayerBadge name={nameOf(chooser)} />
							{#if !outcome && two}{#if pass && !has}{@render pass(chooser)}{:else}<span
										class="muted">{t(has ? 'secret-choice.chosen' : 'secret-choice.choosing')}</span
									>{/if}{/if}
						</div>
					{/each}
				</div>
			{/if}
			{#if text}
				<strong class="title won" data-testid="secret-outcome"
					><Sentence text={text.title}
						>{#snippet fill(chooser)}<PlayerBadge name={nameOf(chooser)} />{/snippet}</Sentence
					></strong
				>
				<span class="muted">{text.why}</span>
			{/if}
			{#if actions}<span class="actions">{@render actions()}</span>{/if}
		{/if}
	</div>
</BoardCard>

<style>
	.body {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		padding: var(--space-1) var(--space-1) 0 var(--space-3);
		text-align: center;
	}
	.title {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--space-1) var(--space-2);
		color: var(--heading);
		font-family: var(--font-heading);
		font-size: 1.3rem;
		line-height: 1.15;
	}
	.won {
		font-size: 1.6rem;
	}
	.muted,
	.vs {
		min-height: 1lh;
		color: var(--on-surface-muted);
	}
	.state {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--space-1);
		min-height: 1.5rem;
		color: var(--on-surface-muted);
	}
	.picks {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(3.6rem, 1fr));
		gap: var(--space-3) var(--space-2);
		width: 100%;
		/* The winner's glow is inside, where scrolling doesn't cut it off. */
		padding-top: var(--space-2);
		--pick-size: 3.2rem;
	}
	.two {
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		align-items: center;
		--pick-size: 6.5rem;
	}
	.one {
		display: grid;
		justify-items: center;
		align-content: start;
		gap: var(--space-2);
		min-width: 0;
	}
	.player {
		display: grid;
		place-items: center;
		min-height: var(--pick-size);
		max-width: 100%;
		font-size: 1.2rem;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: end;
		gap: var(--space-2);
		width: 100%;
	}
	/* On a phone it is as low and narrow as it can be, to stand between the seats. */
	@media (max-width: 40rem) {
		.body {
			gap: var(--space-2);
			padding: 0;
			font-size: 0.9rem;
			--choice-size: 2rem;
			--choice-text: 0.78rem;
			--choice-tuck: calc(-1 * var(--space-1));
		}
		.title {
			font-size: 1.1rem;
		}
		.won {
			font-size: 1.25rem;
		}
		.picks {
			grid-template-columns: repeat(auto-fill, minmax(3rem, 1fr));
			gap: var(--space-2) var(--space-1);
			--pick-size: 2.6rem;
		}
		.two {
			grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
			--pick-size: 3.4rem;
		}
		.one {
			gap: var(--space-1);
		}
		.body :global(.button) {
			padding-inline: var(--space-2);
			font-size: 0.85rem;
		}
		.actions {
			justify-content: center;
		}
	}
</style>
