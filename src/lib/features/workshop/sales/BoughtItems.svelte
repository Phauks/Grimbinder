<script lang="ts">
	import { resolve } from '$app/paths';
	import type { WorkshopMine } from '#lib/core/workshop/workshop.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { returnItem } from '../workshop-api.ts';
	import { loadMine } from '../workshop-publish.svelte.ts';
	import { kindIcon } from '../workshop-text.ts';
	import { day, money } from './sales-text.ts';

	/** What this account bought in the Workshop, on My items, each with its refund while it can be had. */
	type Bought = WorkshopMine['bought'][number];
	let { bought }: { bought: readonly Bought[] } = $props();

	let returning = $state.raw<Bought>();
	let asking = $state(false);
	let busy = $state(false);

	const paid = ({ purchase }: Bought) => money(purchase.paid, purchase.currency);
	const refundable = ({ purchase }: Bought) => Date.now() < purchase.refundUntil;
	const line = (one: Bought) =>
		t(refundable(one) ? 'sales.bought.until' : 'sales.bought.line', {
			price: paid(one),
			date: day(one.purchase.paidAt),
			// The last day it can be had: the time runs to the end of it everywhere.
			until: intl.date(one.purchase.refundUntil - 24 * 60 * 60 * 1000, {
				day: 'numeric',
				month: 'short'
			})
		});

	async function refund() {
		if (!returning) return;
		busy = true;
		try {
			await returnItem(returning.item.id);
			toast(t('sales.refund.done', { amount: paid(returning) }));
			await loadMine();
		} catch (e) {
			toast(t('sales.failed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}
</script>

<PageSection title={t('sales.bought')} count={bought.length} card>
	<ul data-testid="workshop-bought">
		{#each bought as one (one.item.id)}
			<ItemRow
				icon={kindIcon(one.item.kind)}
				name={one.item.name}
				line={line(one)}
				href={resolve('/workshop/[id]', { id: one.item.id })}
			>
				{#snippet end()}
					<Button
						variant="quiet"
						aria-label={t('sales.refund.label', { name: one.item.name })}
						disabled={busy || !refundable(one)}
						onclick={() => {
							returning = one;
							asking = true;
						}}>{t('sales.refund')}</Button
					>
				{/snippet}
			</ItemRow>
		{/each}
	</ul>
</PageSection>

<ConfirmDialog
	bind:open={asking}
	title={t('sales.refund.title', { name: returning?.item.name ?? '' })}
	description={t('sales.refund.text', { amount: returning ? paid(returning) : '' })}
	danger
	onConfirm={() => void refund()}
/>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
</style>
