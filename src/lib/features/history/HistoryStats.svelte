<script lang="ts">
	/**
	 * History's stats (Trevor, 2026-10-16), worked out from the games ended on this device
	 * (`#lib/core/stats`). All games (Trevor, 2026-12-18, A): a summary, each game played and the
	 * players across them. One game: its summary in its own teams and ends, then its scripts,
	 * {Host}s, {Role}s and players. A game played without a board (a word, table or election
	 * game) has no scripts or {Host}s: its roles and players.
	 */
	import { rulesetById } from '#lib/core/data/ruleset/index.ts';
	import { finalAlive, typeWord } from '#lib/core/data/ruleset/ports.ts';
	import {
		historyStats,
		playsOfRecords,
		winRate,
		type CharacterStats,
		type GameRecord,
		type GameStats,
		type PlayerStats,
		type ScriptStats,
		type StorytellerStats
	} from '#lib/core/stats/index.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import AlignmentPill from '#lib/features/board/AlignmentPill.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import StatCards from '#lib/ui/layout/StatCards.svelte';
	import DataTable, { type DataSort } from '#lib/ui/table/DataTable.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import FilterOptions from '#lib/ui/table/FilterOptions.svelte';
	import { summarizeFeedback } from '#lib/core/feedback/index.ts';
	import FeedbackDialog from '#lib/features/room/FeedbackDialog.svelte';
	import { gameFeedback } from '#lib/features/room/game-feedback.svelte.ts';
	import {
		ALL_GAMES,
		gameName,
		gameTeams,
		teamName,
		teamSide,
		type GameChoice
	} from './history-games.ts';
	import { tableGame } from '#lib/features/modes/table-games.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import PlayBreakdown from './PlayBreakdown.svelte';
	import { matchesText, nextSort, sortRows } from './stat-rows.ts';

	interface Props {
		/** Every game ended on this device. */
		records: readonly GameRecord[];
		game: GameChoice;
		/** Shows one game's own stats (a game's name in By game). */
		onPick: (game: string) => void;
	}
	let { records, game, onPick }: Props = $props();

	const all = $derived(game === ALL_GAMES);
	const shown = $derived(all ? records : records.filter((r) => r.game === game));
	const stats = $derived(historyStats(shown));
	/** The chosen game's rules: its teams, its character types and how it ends. */
	const ruleset = $derived(all ? undefined : rulesetById(game));
	/** A game played without a board: its teams, and whether it counts rounds and deaths. */
	const table = $derived(all || ruleset ? undefined : tableGame(game));
	const allTeams = $derived(all ? [] : gameTeams(game));
	/** The game's sides; none where everyone plays for themselves (Under Your Hat's one team). */
	const teams = $derived(allTeams.length > 1 ? allTeams : []);
	/** Kinds of {Role}: the game's character types, or its teams in a game without them. */
	const types = $derived(
		ruleset ? ruleset.types.map((type) => type.id) : teams.map((team) => team.id)
	);
	const typePlural = (type: string) =>
		ruleset ? typeWord(ruleset, type).many : teamName(game, type);
	const sum = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + b, 0);
	/** Games that ended with no one winning (Leading Question's word not found). */
	const nobodyWon = $derived(shown.filter((r) => r.winners?.length === 0).length);
	// Shares of the games with a recorded winner (Trevor, 2026-10-18), as win rates count them.
	const decided = $derived(sum(stats.summary.wins) + nobodyWon);
	const finalDecided = $derived(sum(stats.summary.finalThree.wins));

	const count = (n: number) => intl.number(n);
	const decimal = (n: number | undefined) =>
		n === undefined ? t('common.none') : intl.number(n, { maximumFractionDigits: 1 });
	const percent = (wins: number, decided: number) => {
		const rate = winRate(wins, decided);
		return rate === undefined ? t('common.none') : intl.number(rate, { style: 'percent' });
	};
	/** The players named in these games, matched by name as the Players table counts them. */
	const averagePlayers = $derived({
		label: t('history.averagePlayers'),
		value: decimal(stats.summary.averagePlayers)
	});
	const summaryCards = $derived.by(() => {
		const { summary } = stats;
		if (all) {
			return [
				{ label: t('history.games'), value: count(summary.games) },
				{ label: t('history.differentGames'), value: count(stats.games.length) },
				{ label: t('history.players'), value: count(stats.players.length) },
				averagePlayers
			];
		}
		const { wins, finalThree } = summary;
		// The final round only in a game that ends at few alive (Final 3 in Clocktower).
		const final = ruleset && finalAlive(ruleset);
		return [
			{ label: t('history.games'), value: count(summary.games) },
			...teams.map((a) => ({
				label: t('history.teamWon', { team: a.name }),
				value: count(wins[a.id] ?? 0),
				share: percent(wins[a.id] ?? 0, decided)
			})),
			...(table?.nobody
				? [
						{
							label: t('history.nobodyWon'),
							value: count(nobodyWon),
							share: percent(nobodyWon, decided)
						}
					]
				: []),
			// Alternate wins and days are the board's; a game without one may count rounds.
			...(ruleset
				? [
						{
							label: t('history.alternateWins'),
							value: count(summary.alternateWins),
							share: percent(summary.alternateWins, decided)
						}
					]
				: []),
			...(final === undefined
				? []
				: [
						{
							label: t('history.finalAlive', { count: final }),
							value: count(finalThree.games),
							share: percent(finalThree.games, summary.games)
						},
						...teams.map((a) => ({
							label: t('history.finalAliveWon', { count: final, team: a.name }),
							value: count(finalThree.wins[a.id] ?? 0),
							share: percent(finalThree.wins[a.id] ?? 0, finalDecided)
						}))
					]),
			...(ruleset
				? [{ label: t('history.averageDays'), value: decimal(summary.averageDays) }]
				: table?.rounds
					? [{ label: t('history.averageRounds'), value: decimal(summary.averageDays) }]
					: []),
			averagePlayers
		];
	});
	/** At least so wide, then a share of the room, so a wide table's figures aren't bunched up. */
	const width = (u: number, share = 1) => `minmax(calc(${u} * var(--u)), ${share}fr)`;
	/** The order a list starts in. */
	const MOST_PLAYED = { column: 'games', direction: 'descending' } as const;
	const NAME_WIDTH = 'minmax(4rem, 2.4fr)';
	/** A win rate as a whole percentage, for the column's filter. */
	const percentOf = (wins: number, decided: number) => {
		const rate = winRate(wins, decided);
		return rate === undefined ? undefined : Math.round(rate * 100);
	};

	/** A team's column: its games won, or its players' games on it. */
	const teamColumn = (id: string): `team:${string}` => `team:${id}`;
	const teamOf = (column: string) => column.slice('team:'.length);
	const isTeam = (column: string): column is `team:${string}` => column.startsWith('team:');
	const teamColumns = <T,>(
		value: (row: T, team: string) => number,
		label: (name: string) => string
	) =>
		teams.map((a): DataColumn<`team:${string}`, T> => ({
			id: teamColumn(a.id),
			label: label(a.name),
			sortable: true,
			align: 'end',
			width: width(9),
			value: (row) => value(row, a.id)
		}));
	const wonLabel = (name: string) => t('history.teamWon', { team: name });

	// ── Games: each game played (All games) ──
	type GameColumn = 'game' | 'games' | 'most' | 'last';
	let gameSort = $state<DataSort<GameColumn> | undefined>();
	/** The team that won most of a game's decided games; none while none is decided. */
	const mostWins = (g: GameStats) => {
		const best = Object.entries(g.wins).reduce<[string, number] | undefined>(
			(top, entry) => (entry[1] > (top?.[1] ?? 0) ? entry : top),
			undefined
		);
		return best && { team: best[0], share: percent(best[1], g.decided) };
	};
	const gameValue = (g: GameStats, c: GameColumn) =>
		c === 'game'
			? gameName(g.game)
			: c === 'games'
				? g.games
				: c === 'last'
					? g.lastPlayed
					: winRate(Math.max(0, ...Object.values(g.wins)), g.decided);
	const gameColumns = $derived<DataColumn<GameColumn, GameStats>[]>([
		{
			id: 'game',
			flush: true,
			label: t('history.game'),
			rowHeader: true,
			width: NAME_WIDTH,
			sortable: true,
			value: (g) => gameName(g.game)
		},
		{
			id: 'most',
			label: t('history.mostWins'),
			sortable: true,
			width: width(10, 1.5),
			value: (g) => {
				const most = mostWins(g);
				return most && teamName(g.game, most.team);
			}
		},
		{
			id: 'games',
			label: t('history.games'),
			sortable: true,
			align: 'end',
			width: width(4),
			value: (g) => g.games
		},
		{
			id: 'last',
			label: t('history.lastPlayed'),
			sortable: true,
			wide: true,
			width: width(9),
			value: (g) => g.lastPlayed
		}
	]);
	const gameRows = $derived(sortRows(stats.games, gameSort ?? MOST_PLAYED, gameValue));

	// ── Scripts ──
	type ScriptColumn = 'script' | 'games' | `team:${string}` | 'rating';
	let scriptSort = $state<DataSort<ScriptColumn> | undefined>();
	let scriptFilter = $state('');
	const scriptColumns = $derived<DataColumn<ScriptColumn, ScriptStats>[]>([
		{
			id: 'script',
			label: t('history.script'),
			rowHeader: true,
			width: NAME_WIDTH,
			sortable: true,
			filterable: true,
			filtered: scriptFilter.trim() !== ''
		},
		{
			id: 'games',
			label: t('history.games'),
			sortable: true,
			align: 'end',
			width: width(5),
			value: (s) => scriptValue(s, 'games')
		},
		...teamColumns<ScriptStats>((s, id) => s.wins[id] ?? 0, wonLabel),
		{
			id: 'rating',
			label: t('room.feedback.rating'),
			sortable: true,
			align: 'end',
			width: width(7),
			value: (s) => scriptValue(s, 'rating')
		}
	]);
	/**
	 * Players' feedback stays with the script (Trevor, 2026-10-20): each script's games' saved
	 * feedback (game-feedback.svelte.ts) together, read again whenever more is saved.
	 */
	const scriptFeedback = $derived(
		new Map(stats.scripts.map((s) => [s.key, s.gameIds.flatMap((id) => gameFeedback.read(id))]))
	);
	const scriptRating = (s: ScriptStats) =>
		summarizeFeedback((scriptFeedback.get(s.key) ?? []).map((e) => e.feedback)).rating;
	/** The script whose feedback is open. */
	let feedbackOf = $state<ScriptStats>();
	const scriptValue = (s: ScriptStats, c: ScriptColumn) =>
		c === 'rating'
			? scriptRating(s)
			: c === 'script'
				? (s.name ?? '')
				: c === 'games'
					? s.games
					: (s.wins[teamOf(c)] ?? 0);
	const scriptRows = $derived(
		sortRows(
			stats.scripts.filter((s) => matchesText(s.name, scriptFilter)),
			scriptSort,
			scriptValue
		)
	);

	// ── {Host}s: who ran each game (Game.storytellerName); unnamed games show as None ──
	type StorytellerColumn = 'storyteller' | 'games' | `team:${string}`;
	let storytellerSort = $state<DataSort<StorytellerColumn> | undefined>();
	let storytellerFilter = $state('');
	const storytellerColumns = $derived<DataColumn<StorytellerColumn, StorytellerStats>[]>([
		{
			id: 'storyteller',
			label: t('history.storyteller'),
			rowHeader: true,
			width: NAME_WIDTH,
			sortable: true,
			filterable: true,
			filtered: storytellerFilter.trim() !== ''
		},
		{
			id: 'games',
			label: t('history.games'),
			sortable: true,
			align: 'end',
			width: width(5),
			value: (s) => s.games
		},
		...teamColumns<StorytellerStats>((s, id) => s.wins[id] ?? 0, wonLabel)
	]);
	const storytellerValue = (s: StorytellerStats, c: StorytellerColumn) =>
		c === 'storyteller' ? (s.name ?? '') : c === 'games' ? s.games : (s.wins[teamOf(c)] ?? 0);
	const storytellerRows = $derived(
		sortRows(
			stats.storytellers.filter((s) => matchesText(s.name ?? t('common.none'), storytellerFilter)),
			storytellerSort ?? MOST_PLAYED,
			storytellerValue
		)
	);

	// ── {Role}s: by the character each player started as, typed in the game's words ──
	const roleWords = $derived(
		table
			? { one: t('history.role'), many: t('history.roles') }
			: { one: t('history.character'), many: t('history.characters') }
	);
	type CharacterColumn = 'character' | 'type' | 'games' | 'wins' | 'rate';
	let characterSort = $state<DataSort<CharacterColumn> | undefined>();
	let characterFilter = $state('');
	let typeFilter = $state<string[]>([]);
	const characterColumns = $derived<DataColumn<CharacterColumn, CharacterStats>[]>([
		{
			id: 'character',
			label: roleWords.one,
			rowHeader: true,
			width: NAME_WIDTH,
			sortable: true,
			filterable: true,
			filtered: characterFilter.trim() !== ''
		},
		{
			id: 'type',
			label: table ? t('history.team') : t('history.type'),
			sortable: true,
			filterable: true,
			filtered: typeFilter.length > 0,
			wide: true,
			width: width(7)
		},
		{
			id: 'games',
			label: t('history.games'),
			sortable: true,
			align: 'end',
			width: width(5),
			value: (c) => characterValue(c, 'games')
		},
		// Off on phones so the character's badge has room for its name (Trevor, 2026-10-18:
		// names ran past their badges); Win rate stays.
		{
			id: 'wins',
			label: t('history.wins'),
			sortable: true,
			align: 'end',
			wide: true,
			width: width(5),
			value: (c) => characterValue(c, 'wins')
		},
		{
			id: 'rate',
			label: t('history.winRate'),
			sortable: true,
			align: 'end',
			width: width(5),
			value: (c) => percentOf(c.wins, c.decided)
		}
	]);
	const characterValue = (c: CharacterStats, column: CharacterColumn) =>
		column === 'character'
			? c.name
			: column === 'type'
				? types.indexOf(c.type)
				: column === 'rate'
					? winRate(c.wins, c.decided)
					: c[column];
	const characterRows = $derived(
		sortRows(
			stats.characters.filter(
				(c) =>
					matchesText(c.name, characterFilter) &&
					(typeFilter.length === 0 || typeFilter.includes(c.type))
			),
			characterSort ?? MOST_PLAYED,
			characterValue
		)
	);
	function toggleType(type: string, on: boolean) {
		typeFilter = on ? [...typeFilter, type] : typeFilter.filter((x) => x !== type);
	}

	// ── Players: matched by name; across every game, or on each of one game's teams ──
	/** The player whose own breakdown is open. */
	let playerOf = $state<string>();
	type PlayerColumn = 'player' | 'games' | `team:${string}` | 'wins' | 'rate' | 'deaths' | 'most';
	let playerSort = $state<DataSort<PlayerColumn> | undefined>();
	let playerFilter = $state('');
	const playerColumns = $derived<DataColumn<PlayerColumn, PlayerStats>[]>([
		{
			id: 'player',
			flush: true,
			label: t('history.player'),
			rowHeader: true,
			width: NAME_WIDTH,
			sortable: true,
			filterable: true,
			filtered: playerFilter.trim() !== ''
		},
		{
			id: 'games',
			label: t('history.games'),
			sortable: true,
			align: 'end',
			width: width(5),
			value: (p) => playerValue(p, 'games')
		},
		...teamColumns<PlayerStats>(
			(p, id) => p.teams[id] ?? 0,
			(name) => name
		).map((c) => ({ ...c, wide: true, width: width(7) })),
		{
			id: 'wins',
			label: t('history.wins'),
			sortable: true,
			align: 'end',
			// Off on phones, so names have room; Win rate stays, as for characters.
			wide: true,
			width: width(5),
			value: (p) => playerValue(p, 'wins')
		},
		{
			id: 'rate',
			label: t('history.winRate'),
			sortable: true,
			align: 'end',
			width: width(5),
			value: (p) => percentOf(p.wins, p.decided)
		},
		...(all
			? [
					{
						id: 'most' as const,
						label: t('history.mostPlayed'),
						sortable: true,
						wide: true,
						wider: true,
						width: width(12),
						value: (p: PlayerStats) => gameName(p.mostPlayed)
					}
				]
			: ruleset || table?.deaths
				? [
						{
							id: 'deaths' as const,
							label: t('history.deaths'),
							sortable: true,
							align: 'end' as const,
							wide: true,
							wider: true,
							width: width(5),
							value: (p: PlayerStats) => playerValue(p, 'deaths')
						}
					]
				: [])
	]);
	const playerValue = (p: PlayerStats, column: PlayerColumn) =>
		column === 'player'
			? p.name
			: column === 'most'
				? gameName(p.mostPlayed)
				: isTeam(column)
					? (p.teams[teamOf(column)] ?? 0)
					: column === 'rate'
						? winRate(p.wins, p.decided)
						: p[column];
	const playerRows = $derived(
		sortRows(
			stats.players.filter((p) => matchesText(p.name, playerFilter)),
			playerSort ?? MOST_PLAYED,
			playerValue
		)
	);
</script>

{#snippet textFilter(column: string, value: string, set: (v: string) => void, close: () => void)}
	<div class="text">
		<SearchField
			label={t('history.filterLabel', { column })}
			placeholder={t('history.filter')}
			{value}
			oninput={set}
			oncommit={() => (close(), false)}
		/>
	</div>
{/snippet}

<PageSection title={t('history.summary')}>
	<StatCards stats={summaryCards} />
</PageSection>

{#if all}
	<PageSection title={t('history.byGame')} collapsible storageKey="history.games">
		<DataTable
			label={t('history.byGame')}
			testid="history-games"
			columns={gameColumns}
			rows={gameRows}
			key={(g) => g.game}
			sort={gameSort ?? MOST_PLAYED}
			onSort={(c) => (gameSort = nextSort(gameSort ?? MOST_PLAYED, c, ['game']))}
			narrow="hide"
			narrowHeader="sort"
			none={{ icon: 'history', text: t('none.games') }}
		>
			{#snippet cell(g, column)}
				{#if column.id === 'game'}
					<!-- Picks the game in the Game drop-down above, for its own stats. -->
					<button type="button" class="open-row" onclick={() => onPick(g.game)}
						>{gameName(g.game)}</button
					>
				{:else if column.id === 'most'}
					{@const most = mostWins(g)}
					{#if most}<AlignmentPill
							alignment={most.team}
							tone={teamSide(g.game, most.team)}
							text={t('history.teamShare', {
								team: teamName(g.game, most.team),
								share: most.share
							})}
						/>{:else}<NoneState as="span" inline />{/if}
				{:else if column.id === 'last'}
					{intl.date(g.lastPlayed, { dateStyle: 'medium' })}
				{:else}
					{count(g.games)}
				{/if}
			{/snippet}
		</DataTable>
	</PageSection>
{:else}
	{#if ruleset}
		<PageSection title={t('history.scripts')} collapsible storageKey="history.scripts">
			<DataTable
				label={t('history.scripts')}
				testid="history-scripts"
				columns={scriptColumns}
				rows={scriptRows}
				key={(s) => s.key}
				sort={scriptSort}
				onSort={(c) => (scriptSort = nextSort(scriptSort, c, ['script']))}
				narrow="stack"
				none={{
					icon: 'script',
					text: records.length > 0 ? t('history.noMatch') : t('none.scripts')
				}}
			>
				{#snippet cell(s, column)}
					{#if column.id === 'script'}
						<span class="script">{s.name || t('common.none')}</span>
						{#if s.author}<span class="author">{t('history.byAuthor', { author: s.author })}</span
							>{/if}
					{:else if column.id === 'rating'}
						{@const rating = scriptRating(s)}
						{@const label =
							rating === undefined
								? t('common.none')
								: t('room.feedback.ratingValue', { rating: intl.number(rating) })}
						{#if scriptFeedback.get(s.key)?.length}
							<Button variant="quiet" aria-haspopup="dialog" onclick={() => (feedbackOf = s)}
								>{label}</Button
							>
						{:else}
							{label}
						{/if}
					{:else}
						{count(scriptValue(s, column.id) as number)}
					{/if}
				{/snippet}
				{#snippet filter(column, close)}
					{@render textFilter(column.label, scriptFilter, (v) => (scriptFilter = v), close)}
				{/snippet}
			</DataTable>
		</PageSection>

		<FeedbackDialog
			bind:open={() => !!feedbackOf, (on) => !on && (feedbackOf = undefined)}
			title={t('history.scriptFeedback', { script: feedbackOf?.name || t('common.none') })}
			entries={feedbackOf ? (scriptFeedback.get(feedbackOf.key) ?? []) : []}
		/>

		<PageSection title={t('history.storytellers')} collapsible storageKey="history.storytellers">
			<DataTable
				label={t('history.storytellers')}
				testid="history-storytellers"
				columns={storytellerColumns}
				rows={storytellerRows}
				key={(s) => s.key}
				sort={storytellerSort ?? MOST_PLAYED}
				onSort={(c) =>
					(storytellerSort = nextSort(storytellerSort ?? MOST_PLAYED, c, ['storyteller']))}
				narrow="stack"
				none={{
					icon: 'grimoire',
					text: records.length > 0 ? t('history.noMatch') : t('none.storytellers')
				}}
			>
				{#snippet cell(s, column)}
					{#if column.id === 'storyteller'}
						{s.name ?? t('common.none')}
					{:else}
						{count(storytellerValue(s, column.id) as number)}
					{/if}
				{/snippet}
				{#snippet filter(column, close)}
					{@render textFilter(
						column.label,
						storytellerFilter,
						(v) => (storytellerFilter = v),
						close
					)}
				{/snippet}
			</DataTable>
		</PageSection>
	{/if}

	<!-- A game without a board has roles on teams, not characters of types. -->
	<PageSection title={roleWords.many} collapsible storageKey="history.characters">
		<DataTable
			label={roleWords.many}
			testid="history-characters"
			columns={characterColumns}
			rows={characterRows}
			key={(c) => c.characterId}
			sort={characterSort ?? MOST_PLAYED}
			onSort={(c) =>
				(characterSort = nextSort(characterSort ?? MOST_PLAYED, c, ['character', 'type']))}
			narrow="hide"
			none={{
				icon: 'yourCharacter',
				text: records.length > 0 ? t('history.noMatch') : t('none.characters')
			}}
		>
			{#snippet cell(c, column)}
				{#if column.id === 'character'}
					<!-- A role of a game without a board has no token to show. -->
					{#if table}{c.name}{:else}<CharacterPiece
							template="badge"
							characterId={c.characterId}
							text={c.name}
						/>{/if}
				{:else if column.id === 'type'}
					{typePlural(c.type)}
				{:else if column.id === 'rate'}
					{percent(c.wins, c.decided)}
				{:else}
					{count(c[column.id])}
				{/if}
			{/snippet}
			{#snippet filter(column, close)}
				{#if column.id === 'type'}
					<FilterOptions
						legend={column.label}
						hideLegend
						options={types.map((type) => ({ value: type, label: typePlural(type) }))}
						values={typeFilter}
						ontoggle={toggleType}
					/>
					<Button variant="quiet" onclick={() => (typeFilter = [])}>{t('history.allTypes')}</Button>
				{:else}
					{@render textFilter(column.label, characterFilter, (v) => (characterFilter = v), close)}
				{/if}
			{/snippet}
		</DataTable>
	</PageSection>
{/if}

<PageSection title={t('history.players')} collapsible storageKey="history.players">
	<DataTable
		label={t('history.players')}
		testid="history-players"
		columns={playerColumns}
		rows={playerRows}
		key={(p) => p.name.toLocaleLowerCase()}
		sort={playerSort ?? MOST_PLAYED}
		onSort={(c) => (playerSort = nextSort(playerSort ?? MOST_PLAYED, c, ['player']))}
		narrow="hide"
		none={{ icon: 'players', text: records.length > 0 ? t('history.noMatch') : t('none.players') }}
	>
		{#snippet cell(p, column)}
			{#if column.id === 'player'}
				<!-- Their games as each {Role}, on each script and with the others. -->
				<button
					type="button"
					class="open-row"
					aria-haspopup="dialog"
					onclick={() => (playerOf = p.name)}>{p.name}</button
				>
			{:else if column.id === 'rate'}
				{percent(p.wins, p.decided)}
			{:else if column.id === 'most'}
				{gameName(p.mostPlayed)}
			{:else}
				{count(playerValue(p, column.id) as number)}
			{/if}
		{/snippet}
		{#snippet filter(column, close)}
			{@render textFilter(column.label, playerFilter, (v) => (playerFilter = v), close)}
		{/snippet}
	</DataTable>
</PageSection>

<Dialog
	bind:open={() => !!playerOf, (on) => !on && (playerOf = undefined)}
	title={playerOf ?? ''}
	size="full"
>
	{#if playerOf}<PlayBreakdown plays={playsOfRecords(shown, playerOf)} />{/if}
</Dialog>

<style>
	.script {
		display: block;
	}
	.author {
		font-size: 0.85rem;
		color: var(--on-surface-muted);
	}
	/* A name like any other row's; the whole cell is its tap target. */
	.open-row {
		width: 100%;
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		background-color: transparent;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.text {
		margin-top: var(--space-2);
	}
</style>
