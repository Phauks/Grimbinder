<script lang="ts">
	import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import { resolve } from '$app/paths';
	import { WORKSHOP_KINDS, type WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { readStored, writeStored } from '#lib/ui/stored.ts';
	import { libraryVersion } from '../workshop-library.svelte.ts';
	import { kindIcon } from '../workshop-text.ts';
	import type { KindSectionProps } from './kind-view.ts';

	/**
	 * What a collection holds, grouped by kind, as cards or a list, each saying whether it is in
	 * the Library (Trevor, 2026-12-18). An item taken down since isn't listed.
	 */
	let { item, needs }: KindSectionProps = $props();

	type View = 'icons' | 'list';
	const KEY = 'grim-games:workshop:contents:v1';
	let view = $state<View>(readStored(KEY) === 'list' ? 'list' : 'icons');

	const held = $derived(needs.filter((need) => item.needs.includes(need.id)));
	const groups = $derived(
		WORKSHOP_KINDS.map((kind) => ({
			kind,
			items: held.filter((need) => need.kind === kind)
		})).filter((group) => group.items.length > 0)
	);
	const there = (need: WorkshopItem) => libraryVersion(need.id) !== undefined;

	function show(next: View) {
		view = next;
		writeStored(KEY, next);
	}
</script>

{#snippet library(need: WorkshopItem)}
	<Icon name={there(need) ? 'check' : 'download'} />
	{there(need) ? t('workshop.inLibrary') : t('workshop.notYet')}
{/snippet}

<PageSection title={t('workshop.contents')}>
	{#snippet aside()}
		<!-- eslint-disable-next-line grim/dropdown-choice -- as in the mockup Trevor approved (2026-12-18): two icons -->
		<ChoiceGroup
			label={t('workshop.contentsView')}
			hideLabel
			layout="row"
			value={view}
			options={[
				{ value: 'icons', label: t('workshop.contentsIcons') },
				{ value: 'list', label: t('workshop.contentsList') }
			]}
			onChange={show}
		>
			{#snippet item(choice)}
				<Icon name={choice.value === 'list' ? 'asList' : 'asIcons'} />
			{/snippet}
		</ChoiceGroup>
	{/snippet}
	<div class="groups" data-testid="bundle-contents">
		{#each groups as group (group.kind)}
			<section aria-label={t(`workshop.kinds.${group.kind}`)}>
				<h3>
					<Icon name={kindIcon(group.kind)} />
					{t(`workshop.kinds.${group.kind}`)}
					<span class="count">{intl.number(group.items.length)}</span>
				</h3>
				{#if view === 'list'}
					<ul class="rows">
						{#each group.items as need (need.id)}
							<ItemRow
								icon={kindIcon(need.kind)}
								name={need.name}
								line="{need.author} · {t('workshop.versionName', {
									version: versionLabel(need.version)
								})}"
								href={resolve('/workshop/[id]', { id: need.id })}
								have={there(need)}
							>
								{#snippet state()}{@render library(need)}{/snippet}
							</ItemRow>
						{/each}
					</ul>
				{:else}
					<ul class="cards">
						{#each group.items as need (need.id)}
							<li>
								<a class="card" href={resolve('/workshop/[id]', { id: need.id })}>
									<span class="icon"><Icon name={kindIcon(need.kind)} /></span>
									<span class="name">{need.name}</span>
									<span class="muted">{need.author}</span>
									<span class="state" class:have={there(need)}>{@render library(need)}</span>
								</a>
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		{:else}
			<NoneState icon="bundle" text={t('none.items')} />
		{/each}
	</div>
</PageSection>

<style>
	.groups {
		display: grid;
		gap: var(--space-4);
		margin-bottom: var(--space-3);
	}
	h3 {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0 0 var(--space-2);
		font-size: 1em;
		color: var(--heading);
	}
	.count {
		color: var(--on-surface-muted);
		font-variant-numeric: tabular-nums;
	}
	.rows,
	.cards {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
	.cards {
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 9rem), 1fr));
		gap: var(--space-2);
	}
	.card {
		display: grid;
		gap: var(--space-1);
		height: 100%;
		padding: var(--space-3);
		border: var(--card-border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		color: inherit;
		text-decoration: none;
	}
	.card:hover {
		background: var(--surface-hover);
	}
	.icon {
		font-size: 1.8em;
		line-height: 1;
		color: var(--heading);
	}
	.name {
		color: var(--heading);
		overflow-wrap: anywhere;
	}
	.muted,
	.state {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	.state {
		display: inline-flex;
		align-items: center;
		align-self: end;
		gap: 0.3em;
	}
	.state.have {
		color: var(--on-surface);
	}
</style>
