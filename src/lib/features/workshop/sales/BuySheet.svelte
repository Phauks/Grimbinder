<script lang="ts">
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import Receipt from '#lib/features/plans/Receipt.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { resolve } from '$app/paths';
	import { buyItem } from '../workshop-api.ts';
	import { inSum } from './sales-text.ts';

	/** What buying an item means, before the payment company's own page takes the money. */
	let { open = $bindable(false), item }: { open?: boolean; item: WorkshopItem } = $props();

	let busy = $state(false);
	const points = ['sales.buy.yours', 'sales.buy.room', 'sales.buy.refund'] as const;

	async function pay() {
		if (!(await ensureAdult('workshop-sales'))) return;
		busy = true;
		try {
			location.assign((await buyItem(item.id)).url);
		} catch (e) {
			toast(t('sales.buy.failed'), errorMessage(e));
			busy = false;
		}
	}
</script>

<BottomSheet bind:open title={t('sales.buy.title', { name: item.name })}>
	<div class="buy" data-testid="workshop-buy">
		<Receipt
			lines={[{ label: item.name, amount: inSum(item.price ?? 0) }]}
			total={{ label: t('sales.buy.total'), amount: inSum(item.price ?? 0) }}
		/>
		<ul>
			{#each points as point (point)}
				<li><Icon name="check" />{t(point)}</li>
			{/each}
		</ul>
		<p>{t('sales.buy.seller', { author: item.author })}</p>
		{#if account.status === 'signed-in'}
			<Button variant="accent" disabled={busy} onclick={() => void pay()}
				>{t('sales.buy.pay')}</Button
			>
		{:else}
			<Button variant="accent" href={resolve('/account')}>{t('sales.buy.signIn')}</Button>
		{/if}
	</div>
</BottomSheet>

<style>
	.buy {
		display: grid;
		gap: var(--space-4);
		padding-block-end: var(--space-2);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-2);
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
