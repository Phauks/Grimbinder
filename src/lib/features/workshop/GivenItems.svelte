<script lang="ts">
	import { resolve } from '$app/paths';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { answerInvitation } from './workshop-api.ts';
	import { loadMine } from './workshop-publish.svelte.ts';
	import { kindIcon } from './workshop-text.ts';

	/**
	 * What others shared with this account to download or test (Trevor, 2026-12-22), on My items:
	 * a private one is in no list, so this is where it is found again. Leaving gives it up.
	 */
	let { items }: { items: readonly WorkshopItem[] } = $props();

	let leaving = $state.raw<WorkshopItem>();
	let asking = $state(false);

	async function leave() {
		if (!leaving) return;
		try {
			await answerInvitation({ accept: false, item: leaving.id });
			await loadMine();
		} catch (e) {
			toast(t('workshop.people.failed'), errorMessage(e));
		}
	}
</script>

<PageSection title={t('workshop.given')} count={items.length} card>
	<ul data-testid="workshop-given">
		{#each items as item (item.id)}
			<ItemRow
				icon={kindIcon(item.kind)}
				name={item.name}
				line={t('workshop.given.line', {
					kind: t(`workshop.kind.${item.kind}`),
					author: item.author
				})}
				href={resolve('/workshop/[id]', { id: item.id })}
			>
				{#snippet end()}
					<IconButton
						icon="close"
						label={t('workshop.people.leaveLabel', { name: item.name })}
						onclick={() => {
							leaving = item;
							asking = true;
						}}
					/>
				{/snippet}
			</ItemRow>
		{/each}
	</ul>
</PageSection>

<ConfirmDialog
	bind:open={asking}
	title={t('workshop.given.leaveTitle', { name: leaving?.name ?? '' })}
	description={t('workshop.given.leaveText')}
	danger
	onConfirm={() => void leave()}
/>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
</style>
