<script lang="ts">
	import { foldForSearch } from '#lib/core/text/fold.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { glossaryTerm, rulebookTerms } from '#lib/core/rules/glossary.ts';
	import { gameRuleset } from '#lib/features/reference/game-words.svelte.ts';
	import ContentsLayout, { type ContentsItem } from '#lib/ui/layout/ContentsLayout.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ReadAloudButton from '#lib/ui/primitives/ReadAloudButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import { glossaryDialog } from './glossary-dialog.svelte.ts';
	import RulebookEntry from './RulebookEntry.svelte';
	import { clearTermHandler } from './term-handler.ts';
	import { currentScript, restoreScripts } from '#lib/features/scripts/current-script.svelte.ts';
	import { almanacPage } from '#lib/features/scripts/saved-scripts.ts';
	import { outsideLink } from '#lib/core/text/outside-link.ts';

	$effect(() => {
		if (glossaryDialog.open) void restoreScripts();
	});
	// Terms in an entry open their popup over it, as anywhere else (Trevor, 2026-10-16).
	clearTermHandler();
	let search = $state('');
	let entryEl = $state<HTMLElement>();
	$effect(() => {
		if (!glossaryDialog.open) search = '';
	});

	/** Every entry of the rulebook of the game on screen, by name. */
	const all: ContentsItem[] = $derived(
		rulebookTerms(gameRuleset())
			.map((term) => ({ id: term.id, label: term.term }))
			.sort((a, b) => a.label.localeCompare(b.label))
	);
	const items = $derived.by(() => {
		const query = foldForSearch(search.trim());
		return query ? all.filter((item) => foldForSearch(item.label).includes(query)) : all;
	});
	const key = $derived(glossaryDialog.key);
	const entry = $derived(key ? glossaryTerm(key, gameRuleset()) : undefined);
	// The current script's almanac (Trevor, backlog P1); shown disabled when it has none, so
	// the header never moves.
	const almanac = $derived(almanacPage(currentScript.current?.meta, currentScript.saved?.source));
	/** The almanac's site, named in its button so its link can't hide where it goes. */
	const almanacHost = $derived(outsideLink(almanac)?.host);
</script>

<!--
	The game's whole rulebook in a dialog over any screen (Trevor, 2026-10-16; our own words
	since 2026-12-17): every entry in a searchable list on the left, the chosen entry's
	definition on the right, laid out like character details. On a phone the list comes first
	and an entry slides in over it.
-->
<Dialog bind:open={glossaryDialog.open} title={t('glossary.title')} size="full">
	<ContentsLayout
		label={t('glossary.entries')}
		{items}
		current={key}
		onSelect={(id) => (glossaryDialog.key = id)}
		home={key === undefined}
		paneAtHome={false}
		backLabel={t('glossary.title')}
		onBack={() => (glossaryDialog.key = undefined)}
	>
		{#snippet navTop()}
			<SearchField
				bind:value={search}
				label={t('glossary.search')}
				placeholder={t('glossary.searchPlaceholder')}
			/>
		{/snippet}
		{#if entry}
			<section
				class="entry"
				bind:this={entryEl}
				aria-label={entry.term}
				data-testid="glossary-entry"
			>
				<h3>{entry.term}</h3>
				<RulebookEntry term={entry} />
			</section>
		{/if}
	</ContentsLayout>
	{#snippet headActions()}
		<ReadAloudButton target={entry && entryEl} subject={key} />
		<IconButton
			icon="script"
			label={almanacHost
				? t('glossary.openAlmanacOn', { host: almanacHost })
				: t('glossary.openAlmanac')}
			href={almanac}
			disabled={!almanac}
		/>
	{/snippet}
</Dialog>

<style>
	.entry {
		line-height: calc(1.5 * var(--line-spacing));
	}
	.entry h3 {
		margin: 0 0 var(--space-2);
		font-size: 1rem;
	}
</style>
