<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import {
		extrasFor,
		fewTried,
		frontItems,
		gamesFor,
		gameWithExtras,
		looksAndSounds,
		nextOf
	} from '#lib/core/workshop/workshop-discover.ts';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import LayerThumbs from '#lib/features/board/moving/LayerThumbs.svelte';
	import { libraryBackgrounds } from '#lib/features/board/library-backgrounds.svelte.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import DiscoverCard from './DiscoverCard.svelte';
	import DiscoverLead from './DiscoverLead.svelte';
	import DiscoverRow from './DiscoverRow.svelte';
	import { lastPlayed, type LastPlayed } from './discover-played.ts';
	import { workshopGame } from './game-item.ts';
	import { coverLayers } from './item-covers.svelte.ts';
	import LibrarySwitch from './LibrarySwitch.svelte';
	import { searchHref } from './search-kind.ts';
	import { libraryVersion } from './workshop-library.svelte.ts';
	import { workshopList } from './workshop-list.svelte.ts';
	import { gameName } from './workshop-names.ts';

	/**
	 * Discover, the Workshop's front page (plan M206; Trevor, 2026-12-26, picked "A: Front page"):
	 * for someone who doesn't know what to look for. An admin's picks, then rows that fill
	 * themselves: games by how many are playing, extras for a game played on this device, looks and
	 * sounds, and what few people have tried. What this device has played and has in its Library is
	 * only read here, never sent.
	 */
	const PICTURES = 5;
	const WORDS = 4;
	const MIN_PLAYERS = 2;
	const MAX_PLAYERS = 30;
	const USUAL_PLAYERS = 8;

	let library = $state<LibrarySwitch>();
	let term = $state('');
	let players = $state(USUAL_PLAYERS);
	let fewFrom = $state(0);
	/**
	 * What this device had and played when the page opened. Fixed from then on, so pressing a +
	 * never moves the card under it.
	 */
	let opened = $state.raw<LastPlayed & { had: ReadonlySet<string>; at: number }>();

	onMount(async () => {
		const [played] = await Promise.all([
			lastPlayed(),
			workshopList.load(),
			libraryBackgrounds.load()
		]);
		if (played.players !== undefined) {
			players = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, played.players));
		}
		const had = workshopList.items.filter((item) => libraryVersion(item.id) !== undefined);
		opened = { ...played, had: new Set(had.map((item) => item.id)), at: Date.now() };
	});

	/** The list, once it and what this device played are both here. */
	const items = $derived(
		workshopList.status === 'ready' && opened ? workshopList.items : undefined
	);
	const failed = $derived(workshopList.status === 'failed');
	const had = $derived(opened?.had);

	const front = $derived(items && frontItems(items));
	const topIds = $derived((front?.items ?? []).map((item) => item.id));
	const seen = (rows: readonly (readonly WorkshopItem[])[]) => {
		const ids = new Set([...topIds, ...rows.flat().map((item) => item.id)]);
		return (id: string) => ids.has(id) || !!had?.has(id);
	};

	const games = $derived(items && gamesFor(items, players, seen([])).slice(0, PICTURES));
	const mine = $derived(items && gameWithExtras(items, (opened?.games ?? []).map(workshopGame)));
	const extras = $derived(items && mine && extrasFor(items, mine.game, seen([])));
	const looks = $derived(items && looksAndSounds(items, seen([])).slice(0, PICTURES));
	const few = $derived(
		items && fewTried(items, opened?.at ?? 0, seen([extras?.slice(0, WORDS) ?? [], looks ?? []]))
	);

	const gameTitle = $derived.by(() => {
		if (!mine) return t('workshop.discover.more', { game: t('workshop.fact.game') });
		const game = gameName(mine.game, workshopList.games);
		return t(mine.played ? 'workshop.discover.because' : 'workshop.discover.more', { game });
	});

	function search() {
		void goto(searchHref('all', term));
	}
</script>

<LibrarySwitch bind:this={library} />
<LayerThumbs all={coverLayers()} />

{#snippet gamesAside()}
	<div class="aside">
		<NumberSelect
			label={t('workshop.discover.howMany')}
			hideLabel
			bind:value={players}
			min={MIN_PLAYERS}
			max={MAX_PLAYERS}
			format={(n) => t('workshop.discover.count', { n })}
			disabled={!items}
			testid="discover-players"
		/>
		<span class="wide"
			><Button variant="quiet" href={searchHref('game')}>{t('workshop.discover.allGames')}</Button
			></span
		>
	</div>
{/snippet}
{#snippet extrasAside()}
	{#if mine && extras}<Button
			variant="quiet"
			href={resolve('/workshop/categories/[game]', { game: mine.game })}
			>{t('workshop.discover.all', { count: intl.number(extras.length) })}</Button
		>{/if}
{/snippet}
{#snippet looksAside()}
	<Button variant="quiet" href={resolve('/workshop/categories/[game]', { game: 'any' })}
		>{t('workshop.discover.seeAll')}</Button
	>
{/snippet}
{#snippet fewAside()}
	<Button
		variant="quiet"
		disabled={!few || few.length <= PICTURES}
		onclick={() => few && (fewFrom = (fewFrom + PICTURES) % few.length)}
		>{t('workshop.discover.others')}</Button
	>
{/snippet}

<Page title={t('workshop.discover.title')}>
	{#snippet toolbar()}
		<div class="tools">
			<SearchField
				label={t('workshop.discover.search')}
				placeholder={t('workshop.discover.searchShort')}
				shortcut
				bind:value={term}
				oncommit={search}
			/>
			<Button variant="quiet" icon="categories" href={resolve('/workshop/categories')}
				>{t('workshop.categories.title')}</Button
			>
		</div>
	{/snippet}

	{#if failed}
		<NoneState fill icon="library" text={workshopList.error} />
	{:else if items?.length === 0}
		<NoneState fill icon="library" text={t('none.items')} />
	{:else}
		<div class="front" data-testid="discover-front">
			<DiscoverLead item={front?.items[0]} picked={!!front?.picked} {library} />
			<ul class="beside" aria-label={t('workshop.discover.new')}>
				{#each { length: 2 }, n (n)}
					{@const item = front?.items[n + 1]}
					{#if item || !front}<DiscoverCard {item} {library} />{/if}
				{/each}
			</ul>
		</div>

		<DiscoverRow
			title={t('workshop.discover.games')}
			items={games}
			size={PICTURES}
			none={t('workshop.discover.noGames', { n: players })}
			{library}
			aside={gamesAside}
			testid="discover-games"
		/>
		{#if !items || mine}
			<DiscoverRow
				title={gameTitle}
				items={extras?.slice(0, WORDS)}
				size={WORDS}
				look="words"
				none={t('none.items')}
				{library}
				aside={extrasAside}
				testid="discover-extras"
			/>
		{/if}
		<DiscoverRow
			title={t('workshop.discover.looks')}
			items={looks}
			size={PICTURES}
			none={t('none.items')}
			{library}
			aside={looksAside}
			testid="discover-looks"
		/>
		<DiscoverRow
			title={t('workshop.discover.few')}
			items={few && nextOf(few, fewFrom, PICTURES)}
			size={PICTURES}
			none={t('none.items')}
			{library}
			aside={fewAside}
			testid="discover-few"
		/>
	{/if}
</Page>

<style>
	.tools {
		flex: 1 1 100%;
		display: grid;
		grid-template-columns: minmax(0, 34rem) auto;
		justify-content: start;
		gap: var(--space-2);
	}
	.front {
		display: grid;
		grid-template-columns: minmax(0, 3fr) minmax(0, 1fr);
		gap: var(--space-3);
	}
	.beside {
		display: grid;
		grid-auto-rows: minmax(0, 1fr);
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
		/* Their covers take the height the big card leaves them. */
		--cover-row: minmax(0, 1fr);
		--cover-shape: auto;
	}
	.aside {
		display: flex;
		gap: var(--space-2);
	}
	@media (max-width: 60rem) {
		.front {
			grid-template-columns: minmax(0, 1fr);
		}
		.beside {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			--cover-row: auto;
			--cover-shape: 5 / 2;
		}
	}
	/* A phone's heading has room for one of them; Search in the menu lists every game. */
	@media (max-width: 40rem) {
		.wide {
			display: none;
		}
		.beside {
			--cover-shape: 16 / 9;
		}
	}
</style>
