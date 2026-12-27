<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import type { WorkshopKind } from '#lib/core/workshop/workshop.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { downloadItem } from './workshop-api.ts';
	import { addDownload } from './workshop-library.svelte.ts';
	import { downloads } from './workshop-downloads.svelte.ts';
	import { workshopList } from './workshop-list.svelte.ts';
	import { kindIcon } from './workshop-text.ts';

	/**
	 * The Workshop's items of one kind, each with its own Add button, where a screen needs one the
	 * Library doesn't have: a script site for Search, a converter for another game's script.
	 */
	interface Props {
		kind: WorkshopKind;
		/** The items this device already has; its downloads when left out. */
		added?: ReadonlySet<string>;
		/** Said when the Workshop has none. */
		none: string;
		/** The most used come first; the rest are a search of the Workshop away. */
		most?: number;
	}

	let { kind, added = new Set(Object.keys(downloads.all)), none, most = 8 }: Props = $props();

	onMount(() => void workshopList.load());

	const items = $derived(
		workshopList.items
			.filter((item) => item.kind === kind)
			.sort((a, b) => b.downloads - a.downloads)
			.slice(0, most)
	);
	let adding = $state('');

	async function add(id: string) {
		adding = id;
		try {
			await addDownload(kind, await downloadItem(id));
		} catch (e) {
			toast(t('workshop.downloadFailed'), errorMessage(e));
		} finally {
			adding = '';
		}
	}
</script>

{#if items.length > 0}
	<ul>
		{#each items as item (item.id)}
			<ItemRow
				icon={kindIcon(kind)}
				name={item.name}
				line={item.about.split('\n')[0]}
				wrap
				href={resolve('/workshop/[id]', { id: item.id })}
			>
				{#snippet end()}
					{#if added.has(item.id)}
						<Button variant="quiet" icon="check" disabled>{t('scripts.sites.added')}</Button>
					{:else}
						<Button
							variant="quiet"
							icon="add"
							aria-label={t('scripts.sites.addNamed', { name: item.name })}
							disabled={adding !== ''}
							onclick={() => void add(item.id)}
						>
							{t('scripts.sites.add')}
						</Button>
					{/if}
				{/snippet}
			</ItemRow>
		{/each}
	</ul>
{:else if workshopList.status === 'ready'}
	<NoneState icon={kindIcon(kind)} text={none} />
{:else}
	<p role="status">
		{workshopList.status === 'failed' ? workshopList.error : t('workshop.loading')}
	</p>
{/if}

<style>
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
