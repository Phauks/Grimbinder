<script lang="ts">
	/**
	 * History (Trevor, 2026-10-16): stats from the ended games first, then the games. Every game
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
	import SavedGamesList from '#lib/features/game/SavedGamesList.svelte';
	import { useGameWords } from '#lib/features/reference/game-words.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import * as historyGames from './history-games.ts';
	import { ALL_GAMES, gameName, gamesPlayed, type GameChoice } from './history-games.ts';
	import HistoryStats from './HistoryStats.svelte';
	import { loadGameRecords } from './records.ts';
	import type { PlayedGame } from '#lib/core/protocol/history/played-game.ts';
	import { playedGameList } from './played-game-list.ts';
	import PlayedGames from './PlayedGames.svelte';

	let records = $state.raw<GameRecord[]>([]);
	$effect(() => {
		// Again whenever the account brings games.
		void arrivedGames.count;
		loadGameRecords()
			.then((r) => (records = r.map((record) => ({ ...record, game: currentGameId(record.game) }))))
			.catch((e: unknown) => reportError(e, { area: 'history' }));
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
		<div class="game">
			<Select
				label={t('history.part')}
				hideLabel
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
	{#if part === 'player'}
		<ErrorBoundary area="history">
			<PlayedGames games={played} {game} onForget={readPlayed} />
		</ErrorBoundary>
	{:else}
		<ErrorBoundary area="history">
			<HistoryStats {records} {game} onPick={(id) => (game = id)} />
		</ErrorBoundary>
		<ErrorBoundary area="grimoire">
			<SavedGamesList past={historyGames} game={game === ALL_GAMES ? undefined : game} />
		</ErrorBoundary>
	{/if}
</Page>

<style>
	.counted {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}
	.game {
		width: min(100%, calc(18 * var(--u)));
	}
</style>
