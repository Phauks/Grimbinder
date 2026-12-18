<script lang="ts">
	import {
		cardCount,
		CENTRE_CARDS,
		mostOf,
		ONE_NIGHT_MAX_PLAYERS,
		ONE_NIGHT_MIN_PLAYERS,
		ONE_NIGHT_ROLES,
		setupProblem,
		type OneNightRole,
		type OneNightSetup
	} from '#lib/core/one-night/one-night.ts';
	import type { Snippet } from 'svelte';
	import type { OneNightTableSetup } from '#lib/core/one-night/one-night-party.ts';
	import CharacterChoice from '#lib/features/setup/CharacterChoice.svelte';
	import SetupProblem from '#lib/features/word-games/SetupProblem.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import ClockField from './ClockField.svelte';
	import { oneNight } from './one-night-game.svelte.ts';
	import PlayedOn from './PlayedOn.svelte';
	import { roleCharacter } from './roles.ts';

	/**
	 * One Night's own first screen, after New game picked the game (Trevor, 2026-12-18: New game
	 * only chooses the game): how the table plays, the players (`seats`: names typed on one
	 * phone, or who joined the room), the cards (one per player and three for the centre) and
	 * the day clock, then the deal.
	 */
	interface Props {
		players: readonly string[];
		seats: Snippet;
		/** Why the game can't start beyond its setup, such as a room that didn't open. */
		problem?: string;
		onstart: (setup: OneNightTableSetup) => void;
	}

	let { players, seats, problem: roomProblem, onstart }: Props = $props();
	const last = oneNight.lastSetup();
	let cards = $state<Partial<Record<OneNightRole, number>>>({ ...last.cards });
	let clockSeconds = $state(last.clockSeconds ?? 0);

	const setup = $derived<OneNightSetup>({ players, cards, clockSeconds });
	const problem = $derived(roomProblem ? undefined : setupProblem(setup));
	const need = $derived(players.length + CENTRE_CARDS);
	const count = $derived(cardCount(cards));
	const characters = $derived(ONE_NIGHT_ROLES.map((role) => roleCharacter('one-night', role)));

	const copies = (role: OneNightRole) => cards[role] ?? 0;
	const setCopies = (role: OneNightRole, n: number) =>
		(cards = { ...cards, [role]: Math.max(0, Math.min(mostOf(role), n)) });

	const problemText = $derived(
		roomProblem ??
			(problem === 'players'
				? t('one-night.problem.players', {
						game: t('one-night.oneNight'),
						least: ONE_NIGHT_MIN_PLAYERS,
						most: ONE_NIGHT_MAX_PLAYERS
					})
				: problem === 'cards'
					? t('one-night.problem.cards', { need })
					: problem
						? t(`word-games.problem.${problem}`)
						: undefined)
	);
</script>

<PlayedOn game="one-night" />
{@render seats()}
<PageSection title={t('one-night.cards')}>
	{#snippet aside()}<span class="count" data-testid="card-count"
			>{t('one-night.cardCount', { count, need })}</span
		>{/snippet}
	<ul class="cards">
		{#each ONE_NIGHT_ROLES as role, i (role)}
			<li>
				<CharacterChoice
					character={characters[i]}
					copies={copies(role)}
					duplicates={mostOf(role) > 1}
					info={false}
					canAdd={copies(role) < mostOf(role)}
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
