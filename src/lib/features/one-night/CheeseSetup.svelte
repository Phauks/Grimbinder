<script lang="ts">
	import {
		deckFor,
		followersAt,
		setupProblem,
		twoDice,
		type DiceSetup
	} from '#lib/core/one-night/dice.ts';
	import { diceOf, roleOf, type NightRules } from '#lib/core/one-night/rules.ts';
	import { untrack, type Snippet } from 'svelte';
	import type { DiceTableSetup } from '#lib/core/one-night/dice-party.ts';
	import SetupProblem from '#lib/features/word-games/SetupProblem.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { roleNames } from './learned-lines.ts';
	import ClockField from './ClockField.svelte';
	import PlayedOn from './PlayedOn.svelte';

	/**
	 * The first screen of a one night game of dice, as Cheese Thief is, after New game picked the game (Trevor, 2026-12-18): how
	 * the table plays, the players (`seats`: names typed on one phone, or who joined the room),
	 * the roles (what the sheet deals, and any the host may switch on) and the day clock,
	 * then the deal.
	 */
	interface Props {
		rules: NightRules;
		players: readonly string[];
		/** The names typed on one phone; none at a table, whose people play. */
		seats?: Snippet;
		/** Why the game can't start beyond its setup, such as a room that didn't open. */
		problem?: string;
		/** What the last game was started with. */
		last: DiceSetup;
		onstart: (setup: DiceTableSetup) => void;
	}

	let { rules, players, seats, problem: roomProblem, last, onstart }: Props = $props();
	let optional = $state<readonly string[]>(untrack(() => last.optional));
	let clockSeconds = $state(untrack(() => last.clockSeconds ?? 0));

	const setup = $derived<DiceSetup>({ players, optional, clockSeconds });
	const problem = $derived(roomProblem ? undefined : setupProblem(rules, setup));
	const count = $derived(players.length);
	/** The table the roles are listed for: the players so far, or the fewest the game takes. */
	const size = $derived(Math.max(rules.setup.min, Math.min(rules.setup.max, count)));
	const deals = $derived.by(() => {
		const deck = deckFor(rules, size, optional) ?? deckFor(rules, size, []) ?? {};
		return rules.types
			.filter(({ id }) => deck[id])
			.map(({ id }) => `${deck[id]} ${roleNames(rules, id, deck[id])}`)
			.join(', ');
	});
	/** How many followers the taker gains there. */
	const gains = $derived.by(() => {
		const { followers, taker } = diceOf(rules);
		if (!followers) return undefined;
		const gained = followersAt(rules, size)?.count ?? 0;
		const words = { taker: roleOf(rules, taker).one, count: gained };
		return gained
			? t('one-night.gains', {
					...words,
					followers: gained === 1 ? followers.one : followers.many
				})
			: t('one-night.gainsNone', { ...words, followers: followers.many });
	});
	/** An optional role switched on that this table is too small for. */
	const missing = $derived.by(() => {
		const role = rules.types.find(
			(type) => type.optional && optional.includes(type.id) && count < type.optional.from
		);
		return role?.optional && { role: role.one, from: role.optional.from };
	});

	const problemText = $derived(
		roomProblem ??
			(problem === 'players'
				? t('one-night.problem.players', {
						game: rules.name,
						least: rules.setup.min,
						most: rules.setup.max
					})
				: problem === 'optional' && missing
					? t('one-night.problem.optional', missing)
					: problem === 'names'
						? t('word-games.problem.names')
						: undefined)
	);
</script>

<PlayedOn game={rules.id} />
{@render seats?.()}
<PageSection title={t('one-night.roles')}>
	<p class="line">{t('one-night.deals', { count: size, roles: deals })}</p>
	{#if twoDice(rules, size)}<p class="line">{t('one-night.twoDice', { count: size })}</p>{/if}
	{#if gains}<p class="line" data-testid="cheese-followers">{gains}</p>{/if}
	{#each rules.types as { id, one, ability, optional: rule } (id)}
		{#if rule}
			{@const on = optional.includes(id)}
			<Toggle
				label={one}
				description={t('one-night.optional', { ability, from: rule.from, most: rules.setup.max })}
				checked={on}
				disabled={count < rule.from && !on}
				onChange={(v) => (optional = v ? [...optional, id] : optional.filter((o) => o !== id))}
			/>
		{/if}
	{/each}
</PageSection>
<ClockField bind:seconds={clockSeconds} />
<SetupProblem
	problem={problemText}
	label={t('one-night.deal')}
	onstart={() => onstart({ optional, clockSeconds })}
/>

<style>
	.line {
		margin: 0 0 var(--space-2);
		color: var(--on-surface-muted);
	}
</style>
