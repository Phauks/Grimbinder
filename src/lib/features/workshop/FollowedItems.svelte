<script lang="ts">
	import { resolve } from '$app/paths';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import WaitingRows from '#lib/ui/layout/WaitingRows.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { followed } from './workshop-followed.svelte.ts';
	import { libraryVersion } from './workshop-library.svelte.ts';
	import { kindIcon, sinceText } from './workshop-text.ts';
	import { addWithNeeds } from './workshop-updates.svelte.ts';

	/**
	 * New from creators you follow, in Updates (M172, Trevor, 2026-12-23): what they published
	 * in the last month and you don't have.
	 */
	let busy = $state('');

	async function get(item: WorkshopItem) {
		busy = item.id;
		try {
			await addWithNeeds(item);
			toast(t('workshop.downloaded'));
		} catch (e) {
			toast(t('workshop.downloadFailed'), errorMessage(e));
		} finally {
			busy = '';
		}
	}
</script>

<PageSection title={t('workshop.updates.followed')}>
	{#if followed.status === 'failed'}
		<p class="muted" role="alert">{t('workshop.updates.failed')}: {followed.error}</p>
	{:else if followed.status !== 'ready'}
		<WaitingRows label={t('workshop.loading')} rows={2} />
	{:else if followed.items.length === 0}
		<NoneState icon="follow" text={t('none.newItems')} />
	{:else}
		<ul class="rows" data-testid="followed-items">
			{#each followed.items as item (item.id)}
				<ItemRow
					icon={kindIcon(item.kind)}
					name={item.name}
					line={[t(`workshop.kind.${item.kind}`), item.author, sinceText(item.published)].join(
						' · '
					)}
					href={resolve('/workshop/[id]', { id: item.id })}
				>
					{#snippet below()}
						<!-- Its short description (Trevor, 2026-12-27). -->
						<span class="about">{item.about.split('\n')[0]}</span>
					{/snippet}
					{#snippet end()}
						<IconButton
							icon="download"
							label={t('workshop.updates.get', { name: item.name })}
							disabled={busy !== '' || libraryVersion(item.id) !== undefined}
							onclick={() => void get(item)}
						/>
					{/snippet}
				</ItemRow>
			{/each}
		</ul>
	{/if}
</PageSection>

<style>
	.about {
		display: -webkit-box;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow-wrap: anywhere;
		font-size: 0.9em;
		line-height: calc(1.3 * var(--line-spacing));
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.muted {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
</style>
