<script module lang="ts">
	/** Where the page was left, so coming back from Open or the menu lands on the same feature. */
	let left: { group: string; selected: string } | undefined;
</script>

<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount, untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { describeThrown } from '#lib/features/errors/app-error.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { pagePath, type FrameTarget } from '#lib/features/shell/app-frame.ts';
	import AppFrame from '#lib/features/shell/AppFrame.svelte';
	import type { MessageKey } from '#lib/i18n/catalog.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import RailTabs from '#lib/ui/primitives/RailTabs.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import type { DemoGames } from './demo-game-ids.ts';
	import { loadDemoGames } from './demo-games.ts';
	import FeatureRing from './FeatureRing.svelte';
	import { searchShowcase, SHOWCASE_GROUPS, spotOf, type ShowcaseItem } from './showcase-items.ts';

	/**
	 * The Features page (plan M95, Trevor 2026-12-16; in groups since M169, 2026-12-23, picked
	 * A): every part of the app in eight groups with a search, and the real app showing the one
	 * picked, in a demo game under way or on its own page, with a gold ring round it. A computer
	 * or a tablet held sideways has the list on the left and the app on the right; a phone has
	 * the list, and a feature opens in a sheet.
	 */
	// A list's words never take values, as in NavList.
	const label = (key: MessageKey): string => (t as (key: MessageKey) => string)(key);
	const all = SHOWCASE_GROUPS.flatMap((g) => g.items);
	const groupOf = (row: ShowcaseItem) =>
		SHOWCASE_GROUPS.find((g) => g.items.includes(row)) ?? SHOWCASE_GROUPS[0];

	let group = $state(left?.group ?? SHOWCASE_GROUPS[0].id);
	let selected = $state(left?.selected ?? all[0].id);
	let query = $state('');
	/** The phone's sheet with the feature. */
	let open = $state(false);
	let games = $state<DemoGames>();
	let error = $state<string>();
	$effect(() => {
		left = { group, selected };
	});

	/** Side by side: the window has room for the list beside a tablet's screen. */
	const beside = new MediaQuery('min-width: 60rem', false);
	const item = $derived(all.find((i) => i.id === selected) ?? all[0]);
	const siblings = $derived(groupOf(item).items);
	const at = $derived(siblings.indexOf(item));
	const searching = $derived(query.trim() !== '');
	const found = $derived(searchShowcase(query, label));

	function pick(row: ShowcaseItem): void {
		selected = row.id;
		group = groupOf(row).id;
		open = !beside.current;
	}
	// Opened at one feature, from the app's search.
	$effect(() => {
		const asked = all.find((row) => row.id === page.url.hash.slice(1));
		if (asked) untrack(() => pick(asked));
	});
	const step = (by: number) => pick(siblings[(at + by + siblings.length) % siblings.length]);

	let frame = $state<HTMLIFrameElement>();
	let width = $state(0);
	let height = $state(0);
	let sideHeight = $state(0);
	let wordsHeight = $state(0);
	/** Beside the list: a tablet's screen held sideways, scaled to fit the column. */
	const TABLET = { width: 1024, height: 768 };
	/** CSS pixels: the frame's border (DeviceFrame's inset), and the gap over the words. */
	const FRAME_EDGE = 6;
	const WORDS_GAP = 12;
	/** In a phone's sheet: as the app lays out on a screen of that size. */
	const phoneScreen = $derived({
		width: Math.max(width - FRAME_EDGE, 1),
		height: Math.max(height - FRAME_EDGE, 1)
	});

	const targetOf = (to: ShowcaseItem['target'], demo: DemoGames): FrameTarget =>
		'page' in to ? { page: to.page } : { gameId: demo[to.demo], view: to.view };
	const target = $derived(games ? targetOf(item.target, games) : undefined);

	/**
	 * Open leaves for the feature itself. The demo game stays in its frame, the one place its
	 * room can never open (host-storage.ts), so a part of a game leads to New game.
	 */
	const goes = $derived('page' in item.target ? item.target.page : '/new-game');
	// eslint-disable-next-line svelte/no-navigation-without-resolve -- pagePath resolves it
	const leave = () => void goto(pagePath(goes));

	onMount(async () => {
		try {
			games = await loadDemoGames(await loadOfficialData());
		} catch (e) {
			// Shown in place, so no corner card as well.
			error = describeThrown(e).message;
			reportError(e, { area: 'showcase', notify: false });
		}
	});
</script>

{#snippet rows(list: readonly ShowcaseItem[])}
	<ul class="rows">
		{#each list as row (row.id)}
			<li>
				<button
					type="button"
					class="row"
					aria-pressed={beside.current ? row.id === selected : undefined}
					data-showcase={row.id}
					onclick={() => pick(row)}
				>
					<Icon name={row.icon} />
					<span class="name">{label(row.title)}</span>
					{#if searching}<span class="where">{label(groupOf(row).label)}</span>{/if}
				</button>
			</li>
		{:else}
			<NoneState as="li" icon="search" text={t('none.matches')} />
		{/each}
	</ul>
{/snippet}

{#snippet search()}
	<SearchField
		label={t('showcase.search')}
		placeholder={t('showcase.search')}
		bind:value={query}
		testid="showcase-search"
	/>
{/snippet}

{#snippet turns()}
	<IconButton outlined icon="back" label={t('showcase.previous')} onclick={() => step(-1)} />
	<span class="place" data-testid="showcase-place"
		>{t('showcase.place', { number: at + 1, count: siblings.length })}</span
	>
	<IconButton outlined icon="forward" label={t('showcase.next')} onclick={() => step(1)} />
{/snippet}

{#snippet leaves()}
	<Button variant="accent" data-testid="showcase-open" onclick={leave}
		>{t('page' in item.target ? 'showcase.open' : 'showcase.newGame')}</Button
	>
{/snippet}

{#snippet app()}
	{#if error}
		<p role="alert">{t('showcase.loadError', { error })}</p>
	{:else if target}
		<AppFrame
			{target}
			device={beside.current ? TABLET : phoneScreen}
			room={width}
			roomHeight={beside.current ? Math.max(sideHeight - wordsHeight - WORDS_GAP, 1) : undefined}
			title={t('showcase.screen')}
			testid="showcase-frame"
			samples
			bind:frame
		/>
		<FeatureRing {frame} spot={spotOf(item)} feature={item.id} />
	{/if}
{/snippet}

<Page wide fill>
	<ErrorBoundary area="showcase">
		{#if beside.current}
			<div class="beside">
				<div class="side" data-testid="showcase-list">
					{@render search()}
					{#if searching}
						<div class="scroll" {@attach moreGlow}>{@render rows(found)}</div>
					{:else}
						<RailTabs
							label={t('showcase.title')}
							bind:value={group}
							groups={[
								SHOWCASE_GROUPS.map((g) => ({ value: g.id, label: label(g.label), icon: g.icon }))
							]}
						>
							{#snippet panel(id)}
								<div class="scroll" {@attach moreGlow}>
									{@render rows(SHOWCASE_GROUPS.find((g) => g.id === id)?.items ?? [])}
								</div>
							{/snippet}
						</RailTabs>
					{/if}
				</div>
				<div class="shown" bind:clientHeight={sideHeight}>
					<div class="screen" bind:clientWidth={width}>{@render app()}</div>
					<div class="words" bind:clientHeight={wordsHeight}>
						<div class="say" aria-live="polite">
							<h2>{label(item.title)}</h2>
							<p>{label(item.line)}</p>
						</div>
						<div class="turns">{@render turns()}</div>
						{@render leaves()}
					</div>
				</div>
			</div>
		{:else}
			<div class="phone">
				{@render search()}
				<Select
					label={t('showcase.group')}
					hideLabel
					value={group}
					options={SHOWCASE_GROUPS.map((g) => ({ value: g.id, label: label(g.title) }))}
					disabled={searching}
					onChange={(id) => (group = id)}
					testid="showcase-group"
				/>
				<div class="scroll" {@attach moreGlow} data-testid="showcase-list">
					{@render rows(
						searching ? found : (SHOWCASE_GROUPS.find((g) => g.id === group)?.items ?? [])
					)}
				</div>
			</div>
			<BottomSheet bind:open title={label(item.title)} height="92dvh">
				<div class="sheet">
					<p class="line">{label(item.line)}</p>
					<div class="screen tall" bind:clientWidth={width} bind:clientHeight={height}>
						{@render app()}
					</div>
					<div class="foot">
						<div class="turns">{@render turns()}</div>
						{@render leaves()}
					</div>
				</div>
			</BottomSheet>
		{/if}
	</ErrorBoundary>
</Page>

<style>
	/* Side by side: the list on the left, the app and its words on the right. */
	.beside {
		display: grid;
		grid-template-columns: calc(21 * var(--u)) minmax(0, 1fr);
		grid-template-rows: minmax(0, 1fr);
		gap: var(--space-4);
		height: 100%;
		min-height: 0;
	}
	.side,
	.shown,
	.phone {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
		min-height: 0;
	}
	.phone {
		height: 100%;
	}
	.scroll {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
	}
	.side .scroll {
		padding-inline-start: var(--space-2);
	}
	.screen {
		position: relative;
		min-width: 0;
		contain: inline-size;
	}
	/* A phone's sheet less its title, words and buttons, so those stay on screen. */
	.tall {
		height: calc(92dvh - 16 * var(--u) - env(safe-area-inset-bottom));
		min-height: calc(10 * var(--u));
		overflow: hidden;
	}
	.rows {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		width: 100%;
		min-height: var(--tap-target);
		padding: 0 var(--space-3);
		border: 0;
		border-radius: var(--radius-sm);
		background-color: transparent;
		color: inherit;
		font: inherit;
		text-align: start;
	}
	.phone .row {
		border-bottom: 1px solid var(--surface-selected);
		border-radius: 0;
	}
	.row[aria-pressed='true'] {
		background: var(--surface-selected);
		color: var(--heading);
		font-weight: 700;
	}
	.where {
		margin-inline-start: auto;
		color: var(--on-surface-muted);
		font-size: 0.85em;
		font-weight: var(--text-weight);
	}
	/* Room for the longest words, so the app over them never changes size. */
	.words {
		display: flex;
		flex-wrap: wrap;
		align-items: start;
		gap: var(--space-4);
		min-height: 6rem;
	}
	/* On a row of its own where the buttons would squeeze it (a small window, sidebar open). */
	.say {
		flex: 1 1 14rem;
		min-width: 0;
		min-height: 5rem;
	}
	h2 {
		margin: 0 0 var(--space-1);
		color: var(--heading);
		font-size: 1.25rem;
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
		line-height: calc(1.4 * var(--line-spacing));
	}
	.line {
		min-height: calc(4.2em * var(--line-spacing));
	}
	.turns {
		display: flex;
		flex: none;
		align-items: center;
		gap: var(--space-2);
	}
	.place {
		min-width: 4.5em;
		color: var(--on-surface-muted);
		font-size: 0.9em;
		text-align: center;
	}
	.sheet {
		display: grid;
		gap: var(--space-3);
	}
	.foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
</style>
