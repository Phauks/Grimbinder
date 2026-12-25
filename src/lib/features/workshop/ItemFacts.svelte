<script lang="ts">
	import { managesItem } from '#lib/core/workshop/workshop-people.ts';
	import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import type { WorkshopItem, WorkshopPage } from '#lib/core/workshop/workshop.ts';
	import { languageName } from '#lib/i18n/language-name.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Placeholder from '#lib/ui/primitives/Placeholder.svelte';
	import AuthorLink from './AuthorLink.svelte';
	import { KIND_PAGES } from './kinds/kind-pages.ts';
	import { typeName } from './workshop-names.ts';
	import { aiText, countLabel, playersText } from './workshop-text.ts';

	/**
	 * An item's facts beside its page: who made it, its game, languages, version and numbers.
	 * Until they are here, soft bars stand beside the names every item has.
	 */
	interface Props {
		/** Its whole page, once it is here. */
		page: WorkshopPage | undefined;
		/** The item, which a list may have brought before its page. */
		item: WorkshopItem | undefined;
		/** The version Download and Play get. */
		wanted: number;
		/** The languages it is in, its own first. */
		languages: readonly string[];
		/** Empty until the game's name is known. */
		gameNameOf: (game: string | undefined) => string;
	}
	let { page, item, wanted, languages, gameNameOf }: Props = $props();

	/** Who accepted working on it; those still invited show only in the dialog. */
	const collaborators = $derived(
		(page?.people ?? []).filter((person) => person.accepted && person.role === 'collaborator')
	);
	const manages = $derived(managesItem(page?.role));
	const date = (at: number) => intl.date(at, { dateStyle: 'medium' });

	/** What nearly every item has, each with a bar about as long as what it says. */
	const waiting = $derived([
		[t('workshop.fact.author'), '5rem'],
		[t('workshop.fact.game'), '7rem'],
		[t('workshop.fact.players'), '4rem'],
		[t('languages.title'), '4rem'],
		[t('workshop.fact.version'), '2rem'],
		[t('workshop.fact.updated'), '6rem'],
		[t('workshop.fact.published'), '6rem'],
		[t('workshop.fact.downloads'), '2rem'],
		[t('workshop.ai'), '8rem'],
		[t('workshop.fact.tags'), '6rem']
	]);
</script>

<dl class="facts" aria-busy={!page}>
	{#if item}{@render facts(item)}{:else}
		{#each waiting as [label, width] (label)}
			<dt>{label}</dt>
			<dd><Placeholder {width} /></dd>
		{/each}
	{/if}
</dl>

{#snippet facts(i: WorkshopItem)}
	<dt>{t('workshop.fact.author')}</dt>
	<dd><AuthorLink name={i.author} /></dd>
	{#if collaborators.length}
		<dt>{t('workshop.people.title')}</dt>
		<dd data-testid="workshop-collaborators">
			{#each collaborators as { name }, index (name)}{index ? ', ' : ''}<AuthorLink {name} />{/each}
		</dd>
	{/if}
	{#if i.kind !== 'game'}
		<dt>{t('workshop.fact.game')}</dt>
		<!-- A laurel or background fits any game. -->
		<dd>
			{#if !i.game}{t('workshop.playersAny')}{:else}{#if gameNameOf(i.game)}{gameNameOf(
						i.game
					)}{:else}<Placeholder width="7rem" />{/if}{/if}
		</dd>
	{/if}
	{#if i.type !== undefined}
		<dt>{t('workshop.filter.type')}</dt>
		<dd>{typeName(i.game, i.type)}</dd>
	{/if}
	{#if i.count !== undefined}
		<dt>{countLabel(i.kind)}</dt>
		<dd class="num">{intl.number(i.count)}</dd>
	{/if}
	{#each (page && KIND_PAGES[i.kind].facts?.(page)) ?? [] as fact (fact.testid)}
		<dt>{fact.label}</dt>
		<dd class="num" data-testid={fact.testid}>{fact.value}</dd>
	{/each}
	{#if i.kind !== 'info-tokens'}
		<dt>{t('workshop.fact.players')}</dt>
		<dd>{playersText(i)}</dd>
	{/if}
	{#if manages || i.access !== 'everyone'}
		<dt>{t('workshop.access')}</dt>
		<dd data-testid="workshop-access">{t(`workshop.access.${i.access}`)}</dd>
	{/if}
	<dt>{t('languages.title')}</dt>
	<dd data-testid="workshop-languages">
		{#if languages.length}
			{intl.list(languages.map(languageName))}
		{:else}
			<NoneState inline />
		{/if}
	</dd>
	<dt>{t('workshop.fact.version')}</dt>
	<dd class="num" data-testid="workshop-version">{versionLabel(wanted)}</dd>
	<dt>{t('workshop.fact.updated')}</dt>
	<dd>{date(i.updated)}</dd>
	<dt>{t('workshop.fact.published')}</dt>
	<dd>{date(i.published)}</dd>
	<dt>{t('workshop.fact.downloads')}</dt>
	<dd class="num" data-testid="workshop-downloads">{intl.number(i.downloads)}</dd>
	<dt>{t('workshop.ai')}</dt>
	<dd data-testid="workshop-ai">
		{aiText(i.ai)}
		{#if i.ai}
			<span class="by">{t(i.ai.admin ? 'workshop.ai.byAdmin' : 'workshop.ai.byAuthor')}</span>
		{/if}
	</dd>
	<dt>{t('workshop.fact.tags')}</dt>
	<dd>
		{#if i.tags.length === 0}
			<NoneState inline />
		{:else}
			<span class="tags">
				{#each i.tags as tag (tag)}<span class="tag">{tag}</span>{/each}
			</span>
		{/if}
	</dd>
{/snippet}

<style>
	.facts {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--space-2) var(--space-3);
		margin: 0;
	}
	.facts dt,
	.facts dd {
		align-self: center;
	}
	.facts dt {
		color: var(--on-surface-muted);
	}
	.facts dd {
		margin: 0;
	}
	.by {
		display: block;
		color: var(--on-surface-muted);
		font-size: 0.85em;
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3em;
	}
	.tag {
		padding: 0.05em 0.55em;
		border-radius: var(--radius-full);
		border: var(--card-border);
		font-size: 0.85em;
		white-space: nowrap;
	}
</style>
