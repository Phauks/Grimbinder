<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { readBundleFile } from '#lib/core/workshop/bundle-file.ts';
	import { WORKSHOP_KINDS, type WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import {
		linkedLine,
		linkedScripts,
		linkedSite,
		type LinkedFrom
	} from '#lib/features/scripts/linked-scripts.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import WaitingRows from '#lib/ui/layout/WaitingRows.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { readStored, writeStored } from '#lib/ui/stored.ts';
	import ItemNote from '../ItemNote.svelte';
	import { fetchItemFile } from '../workshop-api.ts';
	import { libraryVersion } from '../workshop-library.svelte.ts';
	import { kindIcon } from '../workshop-text.ts';
	import type { KindSectionProps } from './kind-view.ts';

	/**
	 * What a collection holds, grouped by kind, as cards or a list, each saying whether it is in
	 * the Library (Trevor, 2026-12-18). An item taken down since isn't listed. The scripts it links
	 * to on other sites come first (Trevor, 2026-12-24), each opened from its own site.
	 */
	let { id, item, needs, hidden }: KindSectionProps = $props();

	type View = 'icons' | 'list';
	const KEY = 'grim-games:workshop:contents:v1';
	let view = $state<View>(readStored(KEY) === 'list' ? 'list' : 'icons');

	/** The scripts it links to, which only its file names; undefined until that is read. */
	let scripts = $state.raw<ReturnType<typeof linkedScripts>>();
	/** What its collector wrote about each item it holds (Trevor, 2026-12-25), by the item's id. */
	let notes = $state.raw(new Map<string, string>());
	/** What it holds waits for its file, which has the notes and the scripts above it, so no row moves. */
	const waits = $derived(!hidden && !scripts);
	onMount(() => {
		if (hidden) return;
		fetchItemFile(id).then(
			({ file, version }) => {
				const read = readBundleFile(file);
				const from: LinkedFrom = { item: id, version };
				if (read.ok) {
					notes = new Map(read.file.items.flatMap(({ id, note }) => (note ? [[id, note]] : [])));
				}
				scripts = read.ok ? linkedScripts(read.file, from) : [];
			},
			// Offline or taken down: its page says so, and what the Workshop holds still shows.
			() => (scripts = [])
		);
	});
	let opened = $state.raw<ReturnType<typeof linkedScripts>[number]>();
	let opening = $state(false);
	function open(script: NonNullable<typeof opened>) {
		opened = script;
		opening = true;
	}

	const held = $derived(needs.filter((need) => item.needs.includes(need.id)));
	/** The scripts it links to are what it is for, so they come first. */
	const order = $derived(
		scripts?.length ? [...new Set(['script' as const, ...WORKSHOP_KINDS])] : WORKSHOP_KINDS
	);
	const groups = $derived(
		order
			.map((kind) => ({
				kind,
				linked: kind === 'script' ? (scripts ?? []) : [],
				items: waits ? [] : held.filter((need) => need.kind === kind)
			}))
			.filter((group) => group.linked.length + group.items.length > 0)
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

{#snippet noted(text: string | undefined)}
	{#if text}<ItemNote note={{ text, onlyYou: false }} />{/if}
{/snippet}

{#snippet site(link: string)}
	<Icon name="openInNewTab" />{linkedSite(link)}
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
					<span class="count">{intl.number(group.linked.length + group.items.length)}</span>
				</h3>
				{#if view === 'list'}
					<ul class="rows">
						{#each group.linked as script (script.link)}
							<ItemRow
								icon={kindIcon('script')}
								name={script.name}
								line={linkedLine(script)}
								onclick={() => open(script)}
							>
								{#snippet state()}{@render site(script.link)}{/snippet}
								{#snippet below()}{@render noted(script.note)}{/snippet}
							</ItemRow>
						{/each}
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
								{#snippet below()}{@render noted(notes.get(need.id))}{/snippet}
							</ItemRow>
						{/each}
					</ul>
				{:else}
					<ul class="cards">
						{#each group.linked as script (script.link)}
							<li>
								<button type="button" class="card" onclick={() => open(script)}>
									<span class="icon"><Icon name={kindIcon('script')} /></span>
									<span class="name">{script.name}</span>
									<span class="muted">{linkedLine(script)}</span>
									{@render noted(script.note)}
									<span class="state">{@render site(script.link)}</span>
								</button>
							</li>
						{/each}
						{#each group.items as need (need.id)}
							<li>
								<a class="card" href={resolve('/workshop/[id]', { id: need.id })}>
									<span class="icon"><Icon name={kindIcon(need.kind)} /></span>
									<span class="name">{need.name}</span>
									<span class="muted">{need.author}</span>
									{@render noted(notes.get(need.id))}
									<span class="state" class:have={there(need)}>{@render library(need)}</span>
								</a>
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		{:else}
			{#if waits}
				<WaitingRows label={t('workshop.loading')} rows={Math.max(1, item.count ?? 0)} />
			{:else}
				<NoneState icon="bundle" text={t('none.items')} />
			{/if}
		{/each}
	</div>
</PageSection>

{#if opened}
	<LazyDialog
		load={() => import('#lib/features/scripts/LinkedScriptDialog.svelte')}
		bind:open={opening}
		script={opened}
	/>
{/if}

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
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		height: 100%;
		padding: var(--space-3);
		border: var(--card-border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		color: inherit;
		text-decoration: none;
	}
	button.card {
		width: 100%;
		font: inherit;
		text-align: start;
		cursor: pointer;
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
		margin-top: auto;
		gap: 0.3em;
	}
	.state.have {
		color: var(--on-surface);
	}
</style>
