<script lang="ts">
	import { managesItem } from '#lib/core/workshop/workshop-people.ts';
	import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import type { WorkshopPage } from '#lib/core/workshop/workshop.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { languageName } from '#lib/i18n/language-name.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import AiFact from './AiFact.svelte';
	import AuthorLink from './AuthorLink.svelte';
	import { KIND_PAGES } from './kinds/kind-pages.ts';
	import { typeName } from './workshop-names.ts';
	import { countLabel, playersText } from './workshop-text.ts';

	/** An item's facts beside its page: who made it, its game, languages, version and numbers. */
	interface Props {
		page: WorkshopPage;
		/** The version Download and Play get. */
		wanted: number;
		/** The languages it is in, its own first. */
		languages: readonly string[];
		gameNameOf: (game: string | undefined) => string;
		/** What it says about AI changed. */
		onChanged: () => Promise<void>;
	}
	let { page, wanted, languages, gameNameOf, onChanged }: Props = $props();

	const i = $derived(page.item);
	/** Who accepted working on it; those still invited show only in the dialog. */
	const collaborators = $derived(
		page.people.filter((person) => person.accepted && person.role === 'collaborator')
	);
	const manages = $derived(managesItem(page.role));
	const date = (at: number) => intl.date(at, { dateStyle: 'medium' });
</script>

<dl class="facts">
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
		<dd>{i.game ? gameNameOf(i.game) : t('workshop.playersAny')}</dd>
	{/if}
	{#if i.type !== undefined}
		<dt>{t('workshop.filter.type')}</dt>
		<dd>{typeName(i.game, i.type)}</dd>
	{/if}
	{#if i.count !== undefined}
		<dt>{countLabel(i.kind)}</dt>
		<dd class="num">{intl.number(i.count)}</dd>
	{/if}
	{#each KIND_PAGES[i.kind].facts?.(page) ?? [] as fact (fact.testid)}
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
	<dd>
		<AiFact
			item={i}
			mayChange={account.admin || (page.role !== undefined && !i.ai?.admin)}
			{onChanged}
		/>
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
</dl>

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
