<script lang="ts">
	/**
	 * History (Trevor, 2026-10-16): the ended games, and on a second tab the stats from them
	 * (Trevor, 2026-12-28, "A: Games, with a Stats tab"). Every game
	 * the app plays has its own teams, words and numbers (Trevor, 2026-12-18: "better reflect
	 * multi-faceted nature of games that can be played"; picked A, a Game drop-down): All games
	 * shows what every game shares, and one game shows its own.
	 */
	import { rulesetById } from '#lib/core/data/ruleset/index.ts';
	import { currentGameId } from '#lib/core/data/ruleset/moved-games.ts';
	import type { GameRecord } from '#lib/core/stats/index.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { arrivedGames } from '#lib/features/game/sync/arrived-games.svelte.ts';
	import { useGameWords } from '#lib/features/reference/game-words.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import { ALL_GAMES, gameName, gamesPlayed, type GameChoice } from './history-games.ts';
	import HistoryStats from './HistoryStats.svelte';
	import { loadGameRecords } from './records.ts';
	import type { PlayedGame } from '#lib/core/protocol/history/played-game.ts';
	import { playedGameList } from './played-game-list.ts';
	import PastGames from './PastGames.svelte';
	import PlayedGames from './PlayedGames.svelte';
	import PlayedStats from './PlayedStats.svelte';

	let records = $state.raw<GameRecord[]>([]);
	const readRecords = () =>
		loadGameRecords()
			.then((r) => (records = r.map((record) => ({ ...record, game: currentGameId(record.game) }))))
			.catch((e: unknown) => reportError(e, { area: 'history' }));
	$effect(() => {
		// Again whenever the account brings games.
		void arrivedGames.count;
		void readRecords();
	});

	/** The games this person played in, rather than ran (Trevor, 2026-12-23). */
	let played = $state.raw<PlayedGame[]>([]);
	const readPlayed = () => (played = playedGameList.read());
	$effect(() => {
		void arrivedGames.count;
		readPlayed();
	});
	let chosenPart = $state<'storyteller' | 'player'>();
	/** Until one is picked, the part they have games in, the Storyteller's first. */
	const part = $derived(
		chosenPart ?? (!records.length && played.length ? 'player' : 'storyteller')
	);
	const listed = $derived<readonly { game: string }[]>(part === 'player' ? played : records);

	let game = $state<GameChoice>(ALL_GAMES);
	let tab = $state<'games' | 'stats'>('games');
	// The chosen game's words ({Host}, its character types) on every heading below.
	useGameWords(() => (game === ALL_GAMES ? undefined : rulesetById(game)));

	/**
	 * All games, then each game played here, most played first, each with its count in a badge
	 * beside its name (Trevor, 2026-10-27: a worked-out number sits in a CountBadge).
	 */
	const options = $derived([
		{ value: ALL_GAMES, label: t('history.allGames'), count: listed.length },
		...gamesPlayed(listed).map(({ game: id, games }) => ({
			value: id,
			label: gameName(id),
			count: games
		}))
	]);
	const countOf = (value: string) => options.find((o) => o.value === value)?.count ?? 0;
</script>

<svelte:head>
	<title>{t('history.pageTitle')}</title>
</svelte:head>

{#snippet counted(option: { value: string; label: string })}<span class="counted"
		>{option.label}<CountBadge count={countOf(option.value)} /></span
	>{/snippet}

<Page title={t('history.title')}>
	{#snippet toolbar()}
		<div class="part">
			<!-- eslint-disable-next-line grim/dropdown-choice -- two buttons, as in the mockup Trevor picked (2026-12-28) -->
			<ChoiceGroup
				label={t('history.part')}
				hideLabel
				layout="joined"
				value={part}
				options={[
					{ value: 'storyteller', label: t('room.asStoryteller') },
					{ value: 'player', label: t('room.asPlayer') }
				]}
				onChange={(value) => {
					chosenPart = value;
					game = ALL_GAMES;
				}}
			/>
		</div>
		<div class="game">
			<Select
				label={t('history.game')}
				hideLabel
				value={game}
				{options}
				onChange={(value) => (game = value)}
			>
				{#snippet item(option)}{@render counted(option)}{/snippet}
				{#snippet selected(option)}{@render counted(option)}{/snippet}
			</Select>
		</div>
	{/snippet}
	<Tabs
		label={t('history.title')}
		bind:value={tab}
		tabs={[
			{ value: 'games', label: t('history.games') },
			{ value: 'stats', label: t('history.stats') }
		]}
	>
		{#snippet panel(shown)}
			<div class="panel">
				{#if shown === 'games' && part === 'player'}
					<ErrorBoundary area="history">
						<PlayedGames games={played} {game} onForget={readPlayed} />
					</ErrorBoundary>
				{:else if shown === 'games'}
					<ErrorBoundary area="grimoire">
						<PastGames
							game={game === ALL_GAMES ? undefined : game}
							onForget={() => void readRecords()}
						/>
					</ErrorBoundary>
				{:else if part === 'player'}
					<ErrorBoundary area="history">
						<PlayedStats games={played} {game} />
					</ErrorBoundary>
				{:else}
					<ErrorBoundary area="history">
						<HistoryStats {records} {game} onPick={(id) => (game = id)} />
					</ErrorBoundary>
				{/if}
			</div>
		{/snippet}
	</Tabs>
</Page>

<style>
	.counted {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}
	.part {
		width: min(100%, calc(18 * var(--u)));
	}
	.game {
		width: min(100%, calc(14 * var(--u)));
	}
	.panel {
		display: grid;
		gap: var(--space-4);
		padding-top: var(--space-3);
	}
</style>
