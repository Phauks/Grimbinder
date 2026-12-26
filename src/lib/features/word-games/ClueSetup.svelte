<script lang="ts">
	import {
		leastPlayers,
		MASTER,
		setupProblem,
		type ClueSetup
	} from '#lib/core/word-games/clues.ts';
	import {
		countChoices,
		oddRoles,
		restOf,
		roundChoices,
		type WordRules
	} from '#lib/core/word-games/rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { untrack } from 'svelte';
	import type { ClueStore } from './clue-games.svelte.ts';
	import { wanted } from './clue-text.ts';
	import { problemText } from './problem-text.ts';
	import type { RoomSetup } from './room-setup.ts';
	import WordGameSetup from './WordGameSetup.svelte';
	import WordsSection from './WordsSection.svelte';
	import { wordSources } from './word-sources.svelte.ts';

	/**
	 * A secret word game's own setup screen: the players and words every word game has, then what
	 * its file leaves to the host: a word grid, a player who writes the word, how many of a role,
	 * and how many times the clues go round before a vote. In a room (`room`), the players are
	 * who joined it, and the room deals.
	 */
	interface Props {
		rules: WordRules;
		store: ClueStore;
		room?: RoomSetup<Omit<ClueSetup, 'players'>>;
	}

	let { rules, store, room }: Props = $props();
	const last = untrack(() => store.lastSetup());
	let players = $state<string[]>([...last.players]);
	let list = $state(last.list);
	let ownWords = $state<string[]>([...(last.ownWords ?? [])]);
	let rounds = $state(last.rounds);
	let counts = $state<Record<string, number>>({ ...last.counts });
	let grid = $state(last.grid ?? false);

	const setup = $derived(
		wordSources.withList<ClueSetup>({
			players: room?.players ?? players,
			rounds,
			counts,
			list,
			ownWords,
			grid
		})
	);
	const problem = $derived(
		problemText(setupProblem(rules, setup), rules.name, {
			least: leastPlayers(rules, list),
			most: rules.setup.max,
			grid: rules.word.grid,
			rest: restOf(rules).many
		})
	);
	const { master } = $derived(rules.word);
	const counted = $derived(oddRoles(rules).filter((role) => role.count));
	const roundsLabel = $derived(
		rules.clues.by === 'draw' ? t('word-games.laps') : t('word-games.clueRounds')
	);

	function start() {
		if (!room) store.start($state.snapshot(setup));
		else
			room.onstart(
				wordSources.withList({
					rounds,
					counts: $state.snapshot(counts),
					list,
					ownWords: $state.snapshot(ownWords),
					grid
				})
			);
	}
</script>

<WordGameSetup
	bind:players
	game={rules.id}
	atTable={!!room}
	problem={room?.problem ?? problem}
	onstart={start}
>
	<WordsSection
		bind:list
		bind:ownWords
		find={!room}
		more={master
			? [{ value: MASTER, label: t('word-games.masterWrites', { role: master.one }) }]
			: []}
	>
		{#if rules.word.grid}
			<Toggle
				label={t('word-games.grid')}
				description={t('word-games.gridLine', { count: rules.word.grid, role: wanted(rules) })}
				checked={grid}
				onChange={(v) => (grid = v)}
			/>
		{/if}
	</WordsSection>
	{#if counted.length}
		<PageSection title={t('word-games.roles')}>
			{#each counted as role (role.id)}
				{@const choices = countChoices(role)}
				{#if choices.length === 2 && choices[0] === 0}
					<Toggle
						label={role.one}
						description={role.line}
						checked={counts[role.id] === 1}
						onChange={(v) => (counts[role.id] = v ? 1 : 0)}
					/>
				{:else}
					<NumberSelect
						label={role.many}
						value={counts[role.id]}
						max={choices.at(-1) ?? 1}
						values={choices}
						onchange={(v) => (counts[role.id] = v)}
					/>
				{/if}
			{/each}
		</PageSection>
	{/if}
	{#if rules.clues.rounds}
		{@const choices = roundChoices(rules)}
		<PageSection title={roundsLabel}>
			<NumberSelect
				label={roundsLabel}
				hideLabel
				value={rounds}
				max={choices.at(-1) ?? 1}
				values={choices}
				onchange={(v) => (rounds = v)}
			/>
		</PageSection>
	{/if}
</WordGameSetup>
