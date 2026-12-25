<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { downloadItem } from '#lib/features/workshop/workshop-api.ts';
	import { addDownload } from '#lib/features/workshop/workshop-library.svelte.ts';
	import { workshopList } from '#lib/features/workshop/workshop-list.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { libraryConnectors } from './library-connectors.svelte.ts';

	/**
	 * The script sites people can add, each a Workshop connector with its own Add button: Search's
	 * empty list, and "Add a script site" in Choose a script (Trevor, 2026-12-24, picked "A:
	 * Offered in the list"). No site is built in, so this is how the first one is found.
	 */

	/** The most used come first; the rest are a search of the Workshop away. */
	const MOST = 8;

	onMount(() => void workshopList.load());

	const sites = $derived(
		workshopList.items
			.filter((item) => item.kind === 'connector')
			.sort((a, b) => b.downloads - a.downloads)
			.slice(0, MOST)
	);
	const added = $derived(new Set(libraryConnectors.list.map((c) => c.item)));
	let adding = $state('');

	async function add(id: string) {
		adding = id;
		try {
			await addDownload('connector', await downloadItem(id));
		} catch (e) {
			toast(t('workshop.downloadFailed'), errorMessage(e));
		} finally {
			adding = '';
		}
	}
</script>

<div class="sites" data-testid="script-sites">
	<header>
		<span class="big"><Icon name="connector" /></span>
		<div>
			<h2>{t('scripts.sites.title')}</h2>
			<p>{t('scripts.sites.about')}</p>
		</div>
	</header>
	{#if sites.length > 0}
		<ul>
			{#each sites as site (site.id)}
				<ItemRow
					icon="connector"
					name={site.name}
					line={site.about.split('\n')[0]}
					wrap
					href={resolve('/workshop/[id]', { id: site.id })}
				>
					{#snippet end()}
						{#if added.has(site.id)}
							<Button variant="quiet" icon="check" disabled>{t('scripts.sites.added')}</Button>
						{:else}
							<Button
								variant="quiet"
								icon="add"
								aria-label={t('scripts.sites.addNamed', { name: site.name })}
								disabled={adding !== ''}
								onclick={() => void add(site.id)}
							>
								{t('scripts.sites.add')}
							</Button>
						{/if}
					{/snippet}
				</ItemRow>
			{/each}
		</ul>
	{:else if workshopList.status === 'ready'}
		<NoneState icon="connector" text={t('none.connectors')} />
	{:else}
		<p role="status">
			{workshopList.status === 'failed' ? workshopList.error : t('workshop.loading')}
		</p>
	{/if}
</div>

<style>
	.sites {
		display: grid;
		align-content: start;
		min-width: 0;
	}
	header {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding-block: var(--space-3);
	}
	.big {
		display: grid;
		font-size: 2.5rem;
		color: var(--on-surface-muted);
	}
	h2 {
		margin: 0;
		font-size: 1.25rem;
	}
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
