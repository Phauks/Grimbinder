<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { ResolvedPathname } from '$app/types';
	import type { ScheduleSummary } from '#lib/core/schedule/schedule.ts';
	import {
		SHOWN_TAGS,
		type PublicGame,
		type PublicLanguage,
		type ShownTag
	} from '#lib/core/sync/public-games.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { profileHref } from '#lib/features/friends/friend-links.ts';
	import { groups } from '#lib/features/groups/groups.svelte.ts';
	import { boardGameOptions } from '#lib/features/modes/board-games.ts';
	import HostRating from '#lib/features/room/HostRating.svelte';
	import OwnMark from '#lib/features/room/OwnMark.svelte';
	import { fetchRoomPreview, type GamePreview } from '#lib/features/room/room-preview.ts';
	import AnswerSelect from '#lib/features/schedule/AnswerSelect.svelte';
	import ClashConfirm from '#lib/features/schedule/ClashConfirm.svelte';
	import { RowAnswers } from '#lib/features/schedule/row-answers.svelte.ts';
	import { myScheduled, publicScheduled } from '#lib/features/schedule/schedule-api.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Meter from '#lib/ui/primitives/Meter.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { rootFontPx } from '#lib/ui/root-font.svelte.ts';
	import DataTable from '#lib/ui/table/DataTable.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import { findRowText } from './find-row-text.ts';
	import { keepsRow, laterRows, openRows, tagsOf, wayIn, type FindRow } from './find-rows.ts';
	import JoinListedGame from './JoinListedGame.svelte';
	import ListingTags from './ListingTags.svelte';
	import PingBars from './PingBars.svelte';
	import { languageOptions, tagText } from './public-game-text.ts';
	import { listPublicGames, pingPublicGame } from './public-games-api.ts';

	/**
	 * Every game this person could join, on Join game (plan M273; Trevor, 2027-01-02: "make it
	 * one page and merge the different parts in a way that is cohesive", and he picked "A: Code,
	 * your games, one list"): what is open now, their groups' and the public ones together, over
	 * what is scheduled. A row says where it is from and has its own button; a public or scheduled
	 * one opens its page. A laptop filters from the table's Filters, a phone from its sheet.
	 */
	let {
		onJoin
	}: {
		/** Join was pressed on a group's own game. */
		onJoin: (code: string) => void;
	} = $props();

	/** The table's own narrow width, where it is one cell and a button to a row. */
	let width = $state(0);
	const narrow = $derived(width > 0 && width <= 40 * rootFontPx());

	let listed = $state.raw<readonly PublicGame[]>();
	let failed = $state(false);
	const rooms = new SvelteMap<string, GamePreview | null>();
	const pings = new SvelteMap<string, number | undefined>();
	let now = $state(Date.now());
	let mine = $state.raw<readonly ScheduleSummary[]>([]);
	let open = $state.raw<readonly ScheduleSummary[]>();

	let search = $state('');
	let freeSeat = $state(false);
	/** The phone's Filters sheet; "" for any. */
	let game = $state('');
	let language = $state<PublicLanguage | ''>('');
	let tags = $state<ShownTag[]>([]);
	let filters = $state(false);

	const signedIn = $derived(account.status === 'signed-in');
	const inGroups = $derived((signedIn && groups.data) || []);

	async function loadOpen() {
		try {
			listed = await listPublicGames();
			failed = false;
			now = Date.now();
			for (const { code } of listed) {
				if (pings.has(code)) continue;
				pings.set(code, undefined);
				void pingPublicGame(code).then((ms) => pings.set(code, ms));
			}
		} catch {
			failed = true;
		}
	}

	/** A group's list has no seats, so each game's room is asked; one that can't be is left be. */
	const loadRooms = () => {
		for (const { room } of inGroups.flatMap((group) => group.games))
			fetchRoomPreview(room).then(
				(found) => rooms.set(room, found ?? null),
				() => {}
			);
	};
	$effect(() => {
		void inGroups;
		untrack(loadRooms);
	});

	onMount(() => {
		void groups.load();
		void loadOpen();
		// Seats and starts move while the list is open.
		const timer = setInterval(() => {
			void loadOpen();
			loadRooms();
		}, 30_000);
		return () => clearInterval(timer);
	});

	const answers = new RowAnswers({
		own: () => mine,
		read: async () => {
			[mine, open] = await Promise.all([
				account.status === 'signed-in' ? myScheduled().catch(() => mine) : [],
				publicScheduled().catch(() => open ?? [])
			]);
		}
	});
	// On showing, and again on signing in or out, which changes your part in each.
	$effect(() => {
		void account.status;
		untrack(() => void answers.load());
	});

	/** What the scheduled games are called downloads with the first of them: it knows every game. */
	let gameNames = $state.raw<(ids: readonly string[]) => string>();
	$effect(() => {
		if (!gameNames && (mine.length || open?.length))
			void import('#lib/features/schedule/game-names.ts').then((m) => (gameNames = m.gameNames));
	});

	const all = $derived<FindRow[]>([
		...openRows(inGroups, listed ?? [], rooms),
		...laterRows(mine, open ?? [])
	]);
	const text = $derived(findRowText(now, (ids) => gameNames?.(ids) ?? ''));
	const shown = $derived(
		all.filter((row) =>
			keepsRow(
				row,
				{
					search,
					freeSeat,
					// A laptop's are the table's own.
					...(narrow && { game: game || undefined, language: language || undefined, tags })
				},
				[text.name(row), text.plays(row), text.host(row), text.from(row)].join(' '),
				tagText
			)
		)
	);
	const sections = $derived([
		{
			id: 'open',
			label: t('public-games.openNow'),
			none: failed && !listed ? t('public-games.loadFailed') : listed ? t('none.games') : ''
		},
		{ id: 'later', label: t('schedule.comingUp'), none: open ? t('none.games') : '' }
	]);

	type Column =
		'name' | 'from' | 'host' | 'seats' | 'starts' | 'language' | 'tags' | 'ping' | 'action';
	/** The leasts and the gaps fit 57rem, and 40rem without the `wider` ones. */
	const columns = $derived<DataColumn<Column, FindRow>[]>([
		{
			id: 'name',
			label: t('public-games.game'),
			rowHeader: true,
			flush: true,
			width: 'minmax(8rem, 2.6fr)',
			// Its filter picks the game; Search finds a name.
			value: (row) => text.games(row)
		},
		{
			id: 'from',
			label: t('public-games.from'),
			flush: true,
			wide: true,
			width: 'minmax(5rem, 1.4fr)',
			value: (row) => text.places(row)
		},
		{
			id: 'host',
			label: t('public-games.colHost'),
			flush: true,
			wide: true,
			// Narrower, a row's second line names them.
			wider: true,
			width: 'minmax(4rem, 1fr)',
			value: (row) => text.host(row)
		},
		{
			id: 'seats',
			label: t('public-games.colSeats'),
			flush: true,
			wide: true,
			width: 'minmax(4rem, 0.4fr)',
			value: (row) => text.taken(row)
		},
		{
			id: 'starts',
			label: t('public-games.colStarts'),
			flush: true,
			wide: true,
			width: 'minmax(5rem, 1fr)',
			value: (row) => text.day(row)
		},
		{
			id: 'language',
			label: t('public-games.language'),
			flush: true,
			wide: true,
			wider: true,
			width: 'minmax(4.5rem, 0.5fr)',
			value: (row) => text.language(row)
		},
		{
			id: 'tags',
			label: t('public-games.tags'),
			flush: true,
			wide: true,
			wider: true,
			width: 'minmax(4rem, 1fr)',
			// Each tag once in the Filters popover, not each combination of them.
			value: (row) => tagsOf(row).map(tagText)
		},
		{
			id: 'ping',
			label: t('public-games.colPing'),
			flush: true,
			wide: true,
			wider: true,
			width: '2.5rem',
			value: (row) => pings.get(row.key) ?? Number.POSITIVE_INFINITY
		},
		{
			id: 'action',
			label: t('public-games.join'),
			hideLabel: true,
			alwaysShown: true,
			align: 'end',
			// Under the header's tools, and as wide as an answer's drop-down.
			underTools: true,
			width: '8.5rem',
			noFilter: 'buttons'
		}
	]);

	const gameOptions = $derived([
		{ value: '', label: t('public-games.allGames') },
		...boardGameOptions()
	]);
	const languageChoices = $derived([
		{ value: '', label: t('public-games.anyLanguage') },
		...languageOptions()
	]);
	function toggleTag(tag: ShownTag) {
		tags = tags.includes(tag) ? tags.filter((x) => x !== tag) : [...tags, tag];
	}

	/** A group's own game has no page: its row is its Join alone. */
	function hrefOf(row: FindRow): ResolvedPathname | undefined {
		if (row.kind === 'later') return resolve('/scheduled/[id]', { id: row.game.id });
		return row.listed && resolve('/public-games/[code]', { code: row.code });
	}

	let joining = $state<JoinListedGame>();
	function join(row: FindRow) {
		if (row.kind === 'later') return;
		if (row.listed) void joining?.join(row.listed);
		else onJoin(row.code);
	}

	/** `#public`, a listed game's way back and Home's Public games, opens the page at this list. */
	function shownFirst(section: HTMLElement) {
		if (page.url.hash === '#public') section.scrollIntoView({ block: 'start' });
	}
</script>

{#snippet free()}
	<Toggle label={t('public-games.freeSeat')} checked={freeSeat} onChange={(v) => (freeSeat = v)} />
{/snippet}

{#snippet lead(row: FindRow)}
	{@const clash = row.kind === 'later' ? answers.clash(row.game) : undefined}
	{@const own = row.kind === 'open' ? row.listed : undefined}
	{@const host = text.host(row)}
	<span class="title-row">
		{#if clash}<span class="mark clash" data-testid="schedule-clash"
				><Icon name="warning" label={t('schedule.clash.mark', { name: clash.name })} /></span
			>{/if}
		<span class="title">{text.name(row)}</span>
		{#if own?.noSpectators}<span class="mark"
				><Icon name="hide" label={t('public-games.noSpectators')} /></span
			>{/if}{#if own?.own?.length}<OwnMark />{/if}
	</span>
	<!-- The host and the language have no columns on a tablet. -->
	<span class="sub"
		>{text.plays(row)}<span class="no-column"
			>{text.plays(row) && host ? ' · ' : ''}{host}{#if own?.hostRating}&nbsp;<HostRating
					rating={own.hostRating}
					bare
				/>{/if}</span
		></span
	>
	<!-- Nor do the rest on a phone. -->
	<span class="sub facts"
		><strong>{text.starts(row).join(', ')}</strong
		>{#each text.facts(row) as fact (fact)}{` · ${fact}`}{/each}</span
	>
{/snippet}

{#snippet figure(row: FindRow, column: Column)}
	{#if column === 'from'}
		<span class="clip">{text.from(row)}</span>
		{#if text.friends(row)}<span class="sub">{text.friends(row)}</span>{/if}
	{:else if column === 'seats'}
		{@const seats = text.seats(row)}
		<span class="num">{seats.words}</span>
		{#if seats.meter}<span class="meter"><Meter {...seats.meter} /></span>{/if}
	{:else if column === 'starts'}
		{@const [first, second] = text.starts(row)}
		<span class="clip">{first}</span>
		{#if second}<span class="sub">{second}</span>{/if}
	{:else if column === 'language'}<span class="clip">{text.language(row)}</span>
	{:else if column === 'tags'}<ListingTags tags={tagsOf(row)} one />
	{:else if row.kind === 'open' && row.listed}<PingBars ms={pings.get(row.key)} bare />{/if}
{/snippet}

<div class="find" bind:clientWidth={width} {@attach shownFirst}>
	<PageSection title={t('public-games.find')}>
		<div class="filters">
			<SearchField
				label={t('public-games.search')}
				placeholder={narrow ? t('public-games.search') : t('public-games.searchHint')}
				bind:value={search}
			/>
			{#if narrow}<IconButton
					icon="filter"
					label={t('public-games.filters')}
					onclick={() => (filters = true)}
				/>{:else}{@render free()}{/if}
		</div>
		<DataTable
			label={t('public-games.find')}
			{columns}
			rows={shown}
			key={(row) => row.key}
			{sections}
			sectionOf={(row) => row.kind}
			narrow="hide"
			fit="container"
			none={{ text: '' }}
			testid="find-games"
		>
			{#snippet cell(row, column)}
				{#if column.id === 'action'}
					<span class="cell button">
						{#if row.kind === 'later'}
							<AnswerSelect game={row.game} {answers} />
						{:else}
							{@const way = wayIn(row)}
							<Button
								disabled={way === 'full'}
								aria-label={t(`public-games.wayNamed.${way}`, { name: text.name(row) })}
								onclick={() => join(row)}>{t(`public-games.way.${way}`)}</Button
							>
						{/if}
					</span>
				{:else if column.id === 'host'}
					{@const rated = row.kind === 'open' ? row.listed?.hostRating : undefined}
					{@const username = text.username(row)}
					<span class="cell">
						{#if username}<a class="host" href={profileHref(username)}>{username}</a
							>{#if rated}<HostRating rating={rated} bare />{/if}{:else if text.host(row)}<span
								class="clip">{text.host(row)}</span
							>{:else}<NoneState inline />{/if}
					</span>
				{:else}
					{@const href = hrefOf(row)}
					<svelte:element this={href ? 'a' : 'span'} class="cell" {href}>
						{#if column.id === 'name'}{@render lead(row)}{:else}{@render figure(
								row,
								column.id
							)}{/if}
					</svelte:element>
				{/if}
			{/snippet}
		</DataTable>
	</PageSection>
</div>

<JoinListedGame bind:this={joining} />
<ClashConfirm
	bind:open={answers.askingOpen}
	clash={answers.asking?.clash}
	onConfirm={answers.goAnyway}
/>
<BottomSheet bind:open={filters} title={t('public-games.filters')}>
	<div class="sheet-filters">
		<Select
			label={t('public-games.game')}
			value={game}
			options={gameOptions}
			onChange={(v) => (game = v)}
		/>
		<Select
			label={t('public-games.language')}
			value={language}
			options={languageChoices}
			onChange={(v) => (language = v as PublicLanguage | '')}
		/>
		<fieldset class="tag-pick">
			<legend>{t('public-games.tags')}</legend>
			{#each SHOWN_TAGS as tag (tag)}<Chip
					pressed={tags.includes(tag)}
					onclick={() => toggleTag(tag)}>{tagText(tag)}</Chip
				>{/each}
		</fieldset>
		{@render free()}
	</div>
	{#snippet actions()}
		<Button variant="accent" onclick={() => (filters = false)}
			>{t('public-games.show', { count: shown.length })}</Button
		>
	{/snippet}
</BottomSheet>

<style>
	.find {
		min-width: 0;
		scroll-margin-block-start: var(--app-top);
	}
	.filters {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
	}
	.cell {
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: flex-start;
		box-sizing: border-box;
		inline-size: 100%;
		block-size: 100%;
		min-block-size: 3.6rem;
		padding-block: var(--space-2);
		color: inherit;
		text-decoration: none;
	}
	.cell.button {
		align-items: flex-end;
		padding-block: 0;
	}
	.title-row {
		display: flex;
		align-items: center;
		gap: 0.4em;
		max-inline-size: 100%;
	}
	.title,
	.sub,
	.clip,
	.host {
		display: block;
		min-inline-size: 0;
		max-inline-size: 100%;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.title {
		font-family: var(--font-heading);
		color: var(--heading);
		font-size: 1.05rem;
	}
	.sub {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
		font-weight: var(--text-weight);
	}
	.mark {
		display: inline-flex;
		flex: none;
		--icon-size: 1em;
		color: var(--on-surface-muted);
	}
	.mark.clash {
		color: var(--danger);
	}
	.host {
		color: var(--on-surface);
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
	/* A tall tap target, its words in the middle; a rating sits close under them. */
	.host {
		align-content: center;
		min-block-size: var(--tap-target);
	}
	.host:not(:only-child) {
		margin-block: -0.6rem; /* overlap-ok: only the empty part of the tap target goes under the rating */
	}
	.num {
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.meter {
		inline-size: 4rem;
		margin-block-start: 0.25em;
	}
	.facts {
		display: none;
	}
	.facts strong {
		color: var(--on-surface);
	}
	@container data-table (min-width: 57rem) {
		.no-column {
			display: none;
		}
	}
	/* Two lines at most, so a date beside an answer never hides where the game is from. */
	@container data-table (max-width: 40rem) {
		.facts {
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			white-space: normal;
		}
	}
	/* The rows' one cell each needs no header; the sheet has the filters. */
	@container data-table (max-width: 40rem) {
		.find :global(thead) {
			display: none;
		}
	}
	.sheet-filters {
		display: grid;
		gap: var(--space-3);
		padding-block-end: var(--space-2);
	}
	.tag-pick {
		border: 0;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
	.tag-pick legend {
		padding: 0 0 var(--space-1);
		color: var(--on-surface-muted);
		font-family: var(--font-heading);
	}
</style>
