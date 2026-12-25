<script lang="ts">
	import { cardCount, mostOf, setupProblem, type CardSetup } from '#lib/core/one-night/cards.ts';
	import { cardsOf, type NightRules } from '#lib/core/one-night/rules.ts';
	import { untrack, type Snippet } from 'svelte';
	import type { CardTableSetup } from '#lib/core/one-night/cards-party.ts';
	import CharacterChoice from '#lib/features/setup/CharacterChoice.svelte';
	import SetupProblem from '#lib/features/word-games/SetupProblem.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import ClockField from './ClockField.svelte';
	import PlayedOn from './PlayedOn.svelte';
	import { roleCharacter } from './roles.ts';

	/**
	 * The first screen of a one night game of cards, as Before Sunup is, after New game picked the game (Trevor, 2026-12-18: New game
	 * only chooses the game): how the table plays, the players (`seats`: names typed on one
	 * phone, or who joined the room), the cards (one per player and three for the centre) and
	 * the day clock, then the deal.
	 */
	interface Props {
		rules: NightRules;
		players: readonly string[];
		/** The names typed on one phone; none at a table, whose people play. */
		seats?: Snippet;
		/** Why the game can't start beyond its setup, such as a room that didn't open. */
		problem?: string;
		/** What the last game was started with. */
		last: CardSetup;
		onstart: (setup: CardTableSetup) => void;
	}

	let { rules, players, seats, problem: roomProblem, last, onstart }: Props = $props();
	let cards = $state<Record<string, number>>(untrack(() => ({ ...last.cards })));
	let clockSeconds = $state(untrack(() => last.clockSeconds ?? 0));

	const setup = $derived<CardSetup>({ players, cards, clockSeconds });
	const problem = $derived(roomProblem ? undefined : setupProblem(rules, setup));
	const centre = $derived(cardsOf(rules).centre);
	const need = $derived(players.length + centre);
	const count = $derived(cardCount(rules, cards));
	const characters = $derived(rules.types.map((type) => roleCharacter(rules, type.id)));

	const copies = (role: string) => cards[role] ?? 0;
	const setCopies = (role: string, n: number) =>
		(cards = { ...cards, [role]: Math.max(0, Math.min(mostOf(rules, role), n)) });

	const problemText = $derived(
		roomProblem ??
			(problem === 'players'
				? t('one-night.problem.players', {
						game: rules.name,
						least: rules.setup.min,
						most: rules.setup.max
					})
				: problem === 'cards'
					? t('one-night.problem.cards', { need, centre })
					: problem
						? t(`word-games.problem.${problem}`)
						: undefined)
	);
</script>

<PlayedOn game={rules.id} />
{@render seats?.()}
<PageSection title={t('one-night.cards')}>
	{#snippet aside()}<span class="count" data-testid="card-count"
			>{t('one-night.cardCount', { count, need })}</span
		>{/snippet}
	<ul class="cards">
		{#each rules.types as { id: role }, i (role)}
			<li>
				<CharacterChoice
					character={characters[i]}
					copies={copies(role)}
					duplicates={mostOf(rules, role) > 1}
					info={false}
					canAdd={copies(role) < mostOf(rules, role)}
					onToggle={() => setCopies(role, copies(role) ? 0 : 1)}
					onAddCopy={() => setCopies(role, copies(role) + 1)}
					onRemoveCopy={() => setCopies(role, copies(role) - 1)}
				/>
			</li>
		{/each}
	</ul>
</PageSection>
<ClockField bind:seconds={clockSeconds} />
<SetupProblem
	problem={problemText}
	label={t('one-night.deal')}
	onstart={() => onstart({ cards, clockSeconds })}
/>

<style>
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 20em), 1fr));
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.count {
		color: var(--on-surface-muted);
	}
</style>
