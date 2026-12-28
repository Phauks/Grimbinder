<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { rulesetById } from '#lib/core/data/ruleset/index.ts';
	import { boardGames } from '#lib/features/modes/board-games.ts';
	import { gameOfItem, workshopGame } from '#lib/features/workshop/game-item.ts';
	import type { AiUse } from '#lib/core/workshop/workshop-ai.ts';
	import type { WorkshopTag } from '#lib/core/workshop/workshop.ts';
	import { usedTags } from '#lib/core/workshop/workshop-search.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import {
		searchFromIn,
		searchHref,
		searchKindIn,
		searchTermIn,
		type SearchKind
	} from '#lib/features/workshop/search-kind.ts';
	import { workshopList } from '#lib/features/workshop/workshop-list.svelte.ts';
	import { aiOptions, gameOptions } from '#lib/features/workshop/workshop-options.ts';
	import WorkshopKindSelect from '#lib/features/workshop/WorkshopKindSelect.svelte';
	import WorkshopTable from '#lib/features/workshop/WorkshopTable.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import ImportBox from './ImportBox.svelte';
	import { libraryConnectors } from './library-connectors.svelte.ts';
	import { restoreScripts } from './current-script.svelte.ts';
	import ScriptPicker from './ScriptPicker.svelte';
	import ScriptSearchBar from './ScriptSearchBar.svelte';
	import { storedWorkshop } from './search-sources.ts';
	import { fetchSharedRef } from './share-codes.ts';
	import { sharedRefFromHash } from './share.ts';

	/**
	 * Search (Trevor, 2026-10-17: "Rename scripts to search"): finding what people publish. It
	 * opens on the Workshop's games, game modes, special rules, scripts and characters (Trevor,
	 * 2026-12-17, layout A: a table under Kind, Game and Tags drop-downs). Kind Scripts searches
	 * the script sites in the Library's connectors too, under the Sources drop-down. Import is in
	 * the Library, where the user's own scripts live.
	 */
	let picker: ScriptPicker | undefined = $state();
	let adder: ImportBox | undefined = $state();
	let term = $state(searchTermIn(page.url.hash));
	let workshop = $state(storedWorkshop());
	let kind = $derived<SearchKind>(searchKindIn(page.url.hash));
	let game = $state('all');
	let tags = $state<WorkshopTag[]>([]);
	/** Characters' Type: `<game>:<type>`, or `any`. */
	let typeChoice = $state('any');
	let ai = $state<AiUse | 'any'>('any');

	const scripts = $derived(kind === 'script');
	/** A connector's Search its scripts searches it alone, without changing the Sources kept. */
	const only = $derived(libraryConnectors.get(searchFromIn(page.url.hash)));

	/** Only tags the listed items of the chosen kind carry; picks that no longer fit drop off. */
	const shownTags = $derived(usedTags(workshopList.items, kind === 'all' ? undefined : kind));
	const tagOptions = $derived(shownTags.map((tag) => ({ value: tag, label: tag })));
	const pickedTags = $derived(tags.filter((tag) => shownTags.includes(tag)));

	/**
	 * Characters' types, in each game's own words (the app knows many games, each naming its
	 * own types): the chosen game's, or every game's under its name.
	 */
	const typeGames = $derived(
		game === 'all' ? boardGames() : [rulesetById(gameOfItem(game))].filter((r) => r !== undefined)
	);
	const typeOptions = $derived([
		{ value: 'any', label: t('workshop.types.any') },
		...typeGames.flatMap((r) =>
			r.types.map((type) => ({
				value: `${workshopGame(r.id)}:${type.id}`,
				label: type.many,
				...(typeGames.length > 1 ? { group: r.name } : {})
			}))
		)
	]);
	/** The type picked, while it is one of the chosen game's. */
	const pickedType = $derived(
		kind === 'character' && typeOptions.some((o) => o.value === typeChoice) ? typeChoice : 'any'
	);

	const filter = $derived({
		term,
		kind: kind === 'all' ? undefined : kind,
		game: game === 'all' ? undefined : game,
		tags: pickedTags,
		...(ai === 'any' ? {} : { ai }),
		...(pickedType === 'any'
			? {}
			: {
					type: {
						game: pickedType.slice(0, pickedType.indexOf(':')),
						type: pickedType.slice(pickedType.indexOf(':') + 1)
					}
				})
	});

	function chooseKind(next: SearchKind) {
		kind = next;
		void goto(searchHref(next), { replace: true, reset: false });
	}

	/** A share link (`/workshop/search#c=…` and the like) loads through the usual checks, then is cleared. */
	async function openSharedLink() {
		const ref = sharedRefFromHash(location.hash);
		if (!ref) return;
		history.replaceState(history.state, '', location.pathname);
		// A shared script shows among the scripts once it is saved.
		kind = 'script';
		try {
			await adder?.loadFetched(await fetchSharedRef(ref));
		} catch (e) {
			toast(t('scripts.openSharedFailed'), errorMessage(e));
		}
	}

	onMount(() => {
		void restoreScripts().then(openSharedLink);
	});
</script>

<svelte:window onhashchange={() => void openSharedLink()} />

<Page>
	{#snippet toolbar()}
		<div class="filters" data-testid="search-filters">
			<ScriptSearchBar
				part="search"
				bind:term
				bind:workshop
				placeholder={scripts ? undefined : t('workshop.searchPlaceholder')}
			/>
			<WorkshopKindSelect value={kind} onChange={chooseKind} />
			<!-- Game and Tags narrow the Workshop's items; scripts have their own filters. -->
			<Select
				label={t('workshop.filter.game')}
				hideLabel
				value={game}
				options={gameOptions()}
				disabled={scripts}
				onChange={(value) => (game = value)}
			/>
			<Select
				label={t('workshop.filter.tags')}
				hideLabel
				multiple
				placeholder={t('workshop.tags.any')}
				values={pickedTags}
				options={tagOptions}
				disabled={scripts || tagOptions.length === 0}
				onValuesChange={(values) => (tags = values)}
			/>
			<!-- Each kind's own filter in one place, so the row keeps its length: Scripts by source
			     (in the page, not the header, Trevor 2026-12-18), Characters by type. -->
			{#if scripts}<ScriptSearchBar
					part="source"
					bind:workshop
					{only}
					onleaveonly={() => chooseKind('script')}
					onfindconnectors={() => chooseKind('connector')}
				/>{:else}<Select
					label={t('workshop.filter.type')}
					hideLabel
					value={pickedType}
					options={typeOptions}
					disabled={kind !== 'character'}
					onChange={(value) => (typeChoice = value)}
				/>{/if}
			<Select
				label={t('workshop.ai')}
				hideLabel
				value={ai}
				options={aiOptions()}
				disabled={scripts}
				onChange={(value) => (ai = value)}
				testid="search-ai"
			/>
		</div>
	{/snippet}
	<!-- Share links only: adding scripts is the Library's (Trevor, 2026-10-17). -->
	<ImportBox bind:this={adder} button={false} fileGuide onsaved={() => picker?.showSaved()} />
	<ErrorBoundary area="scripts">
		{#if scripts}
			<ScriptPicker bind:this={picker} bind:term {workshop} only={only?.item} />
		{:else}
			<WorkshopTable {filter} />
		{/if}
	</ErrorBoundary>
</Page>

<style>
	/* The search box, then Kind, Game, Tags, Type and AI use: one row on a laptop, two rows of
	   three on a tablet, and on a phone the box and AI use on rows of their own with two drop-downs
	   a row between them, so their words fit. */
	.filters {
		flex: 1 1 100%;
		display: grid;
		grid-template-columns: minmax(12rem, 1.6fr) repeat(5, minmax(0, 1fr));
		align-items: center;
		gap: var(--space-2);
	}
	@media (max-width: 80rem) {
		.filters {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (max-width: 44rem) {
		.filters {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.filters > :global(:first-child),
		.filters > :global(:last-child) {
			grid-column: 1 / -1;
		}
	}
</style>
