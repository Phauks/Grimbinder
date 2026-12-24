<script lang="ts">
	import OwnMark from '#lib/features/room/OwnMark.svelte';
	import { onMount } from 'svelte';
	import { MediaQuery, SvelteMap } from 'svelte/reactivity';
	import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';
	import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
	import {
		SHOWN_TAGS,
		filterPublicGames,
		seatedCount,
		type PublicGame,
		type PublicLanguage,
		shownTags,
		type ShownTag
	} from '#lib/core/sync/public-games.ts';
	import { formatRoomCode } from '#lib/core/sync/room-code.ts';
	import { phaseText } from '#lib/features/reference/phase-text.ts';
	import { profileHref } from '#lib/features/friends/friend-links.ts';
	import { languageName } from '#lib/i18n/language-name.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import DataTable, { type DataColumn } from '#lib/ui/table/DataTable.svelte';
	import { account } from '#lib/features/account/account.svelte.ts';
	import SignInSheet from '#lib/features/account/SignInSheet.svelte';
	import GameAlertsDialog from './GameAlertsDialog.svelte';
	import ListingTags from './ListingTags.svelte';
	import HostRating from '#lib/features/room/HostRating.svelte';
	import PingBars from './PingBars.svelte';
	import { listPublicGames, pingPublicGame } from './public-games-api.ts';
	import {
		languageOptions,
		regionName,
		seatsText,
		spectatorsText,
		startText,
		tagText
	} from './public-game-text.ts';

	/**
	 * Public games (online play, lobbies step 1; Trevor 2026-12-17): every listed game, soonest
	 * first, on Join game's Public tab (Trevor, 2026-12-18, picked B: one screen, Private and
	 * Public tabs). A row opens the game's own page. The list asks each room what it holds, so
	 * seats are the game's own as they change. Each room's language has a column, and the list
	 * starts on every language (Trevor, 2026-12-23, picked A). A laptop filters Game and
	 * Language from the column headers only (Trevor: "We don't need duplicative dropdowns in the
	 * list and above it"); a phone, which has no header row, from the Filters sheet.
	 */
	// Every filter and Host on one row once there is room for them; otherwise Filters opens them.
	const wide = new MediaQuery('min-width: 72rem', true);
	let games = $state<PublicGame[]>();
	let failed = $state(false);
	const pings = new SvelteMap<string, number | undefined>();
	let now = $state(Date.now());

	let search = $state('');
	let game = $state('');
	/** The phone's Filters sheet; "" for any. */
	let language = $state<PublicLanguage | ''>('');
	let freeSeat = $state(false);
	let tags = $state<ShownTag[]>([]);
	let filters = $state(false);
	let alerts = $state(false);
	let signIn = $state(false);

	/** Alerts are the account's, so they ask for one first. */
	function openAlerts() {
		if (account.status === 'signed-out') signIn = true;
		else alerts = true;
	}

	const shown = $derived(
		filterPublicGames(
			games ?? [],
			{
				search,
				// The header filters stand in for these on a laptop.
				game: (!wide.current && game) || undefined,
				language: (!wide.current && language) || undefined,
				freeSeat,
				tags: wide.current ? undefined : tags
			},
			tagText
		)
	);

	async function load() {
		try {
			games = await listPublicGames();
			failed = false;
			now = Date.now();
			for (const g of games) {
				if (!pings.has(g.code)) {
					pings.set(g.code, undefined);
					void pingPublicGame(g.code).then((ms) => pings.set(g.code, ms));
				}
			}
		} catch {
			failed = true;
		}
	}

	onMount(() => {
		void load();
		// Seats and starts move while the list is open.
		const timer = setInterval(() => void load(), 30_000);
		return () => clearInterval(timer);
	});

	const gameOptions = $derived([
		{ value: '', label: t('public-games.allGames') },
		...ALL_RULESETS.map((r) => ({ value: r.id, label: r.name }))
	]);
	const languageChoices = $derived([
		{ value: '', label: t('public-games.anyLanguage') },
		...languageOptions()
	]);

	/** New game with its Public games listing on. */
	const hostHref = `${resolve('/new')}#public` as ResolvedPathname;
	const gameHref = (g: PublicGame) => resolve('/public-games/[code]', { code: g.code });
	const subline = (g: PublicGame) => [g.script, g.game.name].filter(Boolean).join(' · ');
	const fill = (g: PublicGame) => (g.seats.length ? seatedCount(g) / g.seats.length : 0);

	type Column =
		'name' | 'language' | 'spectators' | 'host' | 'code' | 'seats' | 'starts' | 'tags' | 'ping';
	const columns = $derived<DataColumn<Column, PublicGame>[]>([
		{
			id: 'name',
			label: t('public-games.game'),
			rowHeader: true,
			flush: true,
			width: 'minmax(8rem, 3fr)',
			// Its filter picks the game; Search finds a name.
			value: (g) => g.game.name
		},
		{
			id: 'language',
			label: t('public-games.language'),
			flush: true,
			wide: true,
			// Narrower, a row's second line names it.
			wider: true,
			width: 'minmax(6.5rem, 1fr)',
			value: (g) => languageName(g.listing.language)
		},
		{
			// Whether people may watch without a seat (Trevor picked A, 2026-12-23).
			id: 'spectators',
			label: t('public-games.spectators'),
			flush: true,
			wide: true,
			// Narrower, a crossed-out eye by the name marks a room that keeps them out.
			wider: true,
			width: 'minmax(5rem, 1fr)',
			value: (g) => spectatorsText(g)
		},
		{
			id: 'host',
			label: t('public-games.colHost'),
			flush: true,
			wide: true,
			width: 'minmax(5rem, 1.2fr)',
			value: (g) => g.host ?? ''
		},
		{
			id: 'code',
			label: t('public-games.colCode'),
			flush: true,
			wide: true,
			width: '4.25rem',
			value: (g) => g.code
		},
		{
			id: 'seats',
			label: t('public-games.colSeats'),
			flush: true,
			wide: true,
			width: '3.5rem',
			value: seatedCount
		},
		{
			id: 'starts',
			label: t('public-games.colStarts'),
			flush: true,
			wide: true,
			width: 'minmax(4.5rem, 1fr)',
			value: (g) => (g.playing ? Number.POSITIVE_INFINITY : (g.listing.startsAt ?? now))
		},
		{
			id: 'tags',
			label: t('public-games.tags'),
			flush: true,
			wide: true,
			wider: true,
			width: 'minmax(4rem, 1.5fr)',
			// Each tag once in the Filters popover, not each combination of them.
			value: (g) => shownTags(g).map(tagText)
		},
		{
			id: 'ping',
			label: t('public-games.colPing'),
			flush: true,
			wide: true,
			// Grows with the room, so the country under the bars ("United Kingdom") fits when it can.
			width: 'minmax(3.25rem, 1fr)',
			value: (g) => pings.get(g.code) ?? Number.POSITIVE_INFINITY
		}
	]);

	function toggleTag(tag: ShownTag) {
		tags = tags.includes(tag) ? tags.filter((x) => x !== tag) : [...tags, tag];
	}
</script>

<div class="public">
	<div class="filters" class:wide={wide.current}>
		<SearchField
			label={t('public-games.search')}
			placeholder={wide.current ? t('public-games.searchHint') : t('public-games.search')}
			bind:value={search}
		/>
		{#if wide.current}
			<Toggle
				label={t('public-games.freeSeat')}
				checked={freeSeat}
				onChange={(v) => (freeSeat = v)}
			/>
			<Button icon="alerts" disabled={account.status === 'checking'} onclick={openAlerts}
				>{t('public-games.alerts')}</Button
			>
			<Button icon="add" href={hostHref}>{t('public-games.host')}</Button>
		{:else}
			<IconButton
				icon="filter"
				label={t('public-games.filters')}
				onclick={() => (filters = true)}
			/>
			<IconButton
				icon="alerts"
				label={t('public-games.alerts')}
				disabled={account.status === 'checking'}
				onclick={openAlerts}
			/>
			<IconButton icon="add" label={t('public-games.host')} href={hostHref} />
		{/if}
	</div>
	{#if failed && !games}
		<NoneState text={t('public-games.loadFailed')} />
	{:else}
		<div class="list">
			<DataTable
				label={t('public-games.title')}
				{columns}
				rows={shown}
				key={(g) => g.code}
				narrow="hide"
				fit="container"
				none={games ? { icon: 'grimoire', text: t('none.games') } : { text: '' }}
				testid="public-games"
			>
				{#snippet cell(g, column)}
					{#if column.id === 'host'}
						<span class="cell">
							{#if g.host}<a class="host" href={profileHref(g.host)}>{g.host}</a
								>{#if g.hostRating}<HostRating rating={g.hostRating} />{/if}{:else}<NoneState
									inline
								/>{/if}
						</span>
					{:else}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- gameHref resolves -->
						<a class="cell" class:lead={column.id === 'name'} href={gameHref(g)}>
							{#if column.id === 'name'}
								<span class="two">
									<span class="title-row"
										><span class="title">{g.listing.name}</span>{#if g.noSpectators}<span
												class="no-watch lang-line"
												><Icon name="hide" label={t('public-games.noSpectators')} /></span
											>{/if}{#if g.own?.length}<OwnMark />{/if}</span
									>
									<span class="sub"
										>{subline(g)}<span class="lang-line"
											>{` · ${languageName(g.listing.language)}`}</span
										></span
									>
									<!-- On a phone, where the host has no column. -->
									{#if g.host}
										<span class="sub by">
											{g.host}
											{#if g.hostRating}<HostRating rating={g.hostRating} bare />{/if}
										</span>
									{/if}
								</span>
								<span class="figs">
									<span class="fig"
										><PingBars ms={pings.get(g.code)} bare />
										{seatsText(g)}</span
									>
									<span class="sub"
										>{g.playing
											? t('public-games.playingPhase', { phase: phaseText(g.playing) })
											: startText(g.listing.startsAt, now)}</span
									>
								</span>
							{:else if column.id === 'language'}<span class="num"
									>{languageName(g.listing.language)}</span
								>
							{:else if column.id === 'spectators'}<span class="num">{spectatorsText(g)}</span>
							{:else if column.id === 'code'}<span class="num">{formatRoomCode(g.code)}</span>
							{:else if column.id === 'seats'}<span class="stack"
									><span class="num">{seatsText(g)}</span><span class="meter"
										><span style:inline-size="{fill(g) * 100}%"></span></span
									></span
								>
							{:else if column.id === 'starts'}
								{#if g.playing}<span class="stack"
										><span>{t('public-games.playing')}</span><span class="sub"
											>{phaseText(g.playing)}</span
										></span
									>{:else}{startText(g.listing.startsAt, now)}{/if}
							{:else if column.id === 'tags'}<ListingTags tags={shownTags(g)} one />
							{:else}<span class="stack"
									><PingBars ms={pings.get(g.code)} />{#if g.country}<span class="sub"
											>{regionName(g.country)}</span
										>{/if}</span
								>{/if}
						</a>
					{/if}
				{/snippet}
			</DataTable>
		</div>
	{/if}
</div>

<GameAlertsDialog bind:open={alerts} />
<SignInSheet
	bind:open={signIn}
	reason={t('public-games.alerts.signIn')}
	onSignedIn={() => (alerts = true)}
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
		<Toggle
			label={t('public-games.freeSeat')}
			checked={freeSeat}
			onChange={(v) => (freeSeat = v)}
		/>
	</div>
	{#snippet actions()}
		<Button variant="accent" onclick={() => (filters = false)}
			>{t('public-games.show', { count: shown.length })}</Button
		>
	{/snippet}
</BottomSheet>

<style>
	.public {
		display: grid;
		gap: var(--space-3);
	}
	.filters {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto auto auto;
		align-items: center;
		gap: var(--space-2);
		inline-size: 100%;
	}
	.filters.wide {
		grid-template-columns: minmax(14rem, 1fr) auto auto auto;
		gap: var(--space-3);
	}
	.cell {
		display: flex;
		flex-direction: column;
		justify-content: center;
		inline-size: 100%;
		block-size: 100%;
		min-block-size: var(--tap-target);
		padding: var(--space-2) 0;
		color: inherit;
		text-decoration: none;
		text-align: start;
	}
	.cell.lead {
		flex-direction: row;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}
	.two {
		display: grid;
		min-inline-size: 0;
	}
	/* Without a Spectators column, only a room that keeps them out is marked. */
	.no-watch {
		display: inline-flex;
		align-self: center;
		margin-inline-start: 0.35em;
		flex: none;
		color: var(--on-surface-muted);
		vertical-align: middle;
	}
	.no-watch :global(svg) {
		inline-size: 1.1em;
		block-size: 1.1em;
	}
	.figs {
		display: grid;
		justify-items: end;
		flex: none;
	}
	/* The row's figures have their own columns once the table is wide enough for them. */
	@container data-table (min-width: 48rem) {
		.figs {
			display: none;
		}
	}
	/* The host has a column of its own sooner. */
	@container data-table (min-width: 40rem) {
		.sub.by {
			display: none;
		}
	}
	/* So are the language and the spectators mark, once the widest tables show their columns. */
	@container data-table (min-width: 57rem) {
		.lang-line {
			display: none;
		}
	}
	/* A phone's rows are one lead cell each, so the header row would say nothing. */
	@container data-table (max-width: 48rem) {
		.list :global(thead) {
			display: none;
		}
	}
	.fig {
		display: inline-flex;
		align-items: baseline;
		gap: 0.4em;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.host {
		display: block;
		/* A tall tap target; its words sit in the middle, or right over a rating. */
		align-content: center;
		max-inline-size: 100%;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		color: var(--on-surface);
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
	.host:not(:only-child) {
		align-content: end;
	}
	.num {
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.stack {
		display: grid;
		gap: 0.25em;
		justify-items: start;
		min-inline-size: 0;
		max-inline-size: 100%;
	}
	.title-row {
		display: flex;
		align-items: center;
		gap: 0.4em;
		min-width: 0;
		max-width: 100%;
	}
	.title {
		display: block;
		min-width: 0;
		font-family: var(--font-heading);
		color: var(--heading);
		font-size: 1.05rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.sub {
		display: block;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	.meter {
		display: block;
		inline-size: 4rem;
		block-size: 0.25rem;
		border-radius: var(--radius-full);
		background: var(--surface-hover);
		overflow: hidden;
	}
	.meter > span {
		display: block;
		block-size: 100%;
		background: var(--heading);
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
