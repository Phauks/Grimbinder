<script lang="ts">
	import { OUR_SHARE, saleSum, type SellerInfo } from '#lib/core/payments/sales.ts';
	import { BRAND } from '#lib/core/brand.ts';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import Receipt from '#lib/features/plans/Receipt.svelte';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { setPrice } from '../workshop-api.ts';
	import PriceSelect from './PriceSelect.svelte';
	import { inSum, priceText, whyFree } from './sales-text.ts';

	/**
	 * What an item costs, on its page. Whoever manages it changes that here, and sees what each
	 * sale is made of: the payment company's fee, our share and what they get.
	 */
	interface Props {
		item: WorkshopItem;
		/** For who manages it, while sales are on. */
		manage?: SellerInfo;
		onChanged: () => Promise<void>;
	}
	let { item, manage, onChanged }: Props = $props();

	let open = $state(false);
	let busy = $state(false);
	let price = $state<number | null>(null);

	const free = $derived(whyFree(item.kind, item.game));
	const sum = $derived(manage && saleSum(price ?? 0, price ? manage.fees : { rate: 0, fixed: 0 }));

	async function save() {
		if (price !== null && !(await ensureAdult('workshop-sales'))) return;
		busy = true;
		try {
			await setPrice(item.id, price);
			await onChanged();
			open = false;
			toast(t('sales.saved'));
		} catch (e) {
			toast(t('sales.failed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}
</script>

<div class="fact" data-testid="workshop-price">
	<span>
		{priceText(item.price)}
		{#if item.price !== undefined && manage && manage.seller !== 'ready'}
			<span class="by">{t('sales.notOpen')}</span>
		{/if}
	</span>
	{#if manage}
		<IconButton
			icon="edit"
			label={t('sales.change')}
			onclick={() => {
				price = item.price ?? null;
				open = true;
			}}
		/>
	{/if}
</div>

<Dialog bind:open title={t('sales.change')}>
	<div class="form">
		<PriceSelect bind:price disabled={free !== undefined} />
		{#if sum}
			<!-- In place at every price, Free too, so choosing one moves nothing. -->
			<Receipt
				lines={[
					{ label: t('sales.sum.price'), amount: inSum(sum.amount) },
					{ label: t('sales.sum.fee'), amount: inSum(-sum.fee) },
					{
						label: t('sales.sum.ours', {
							app: BRAND.name,
							percent: intl.number(OUR_SHARE, { style: 'percent' })
						}),
						amount: inSum(-sum.ours)
					}
				]}
				total={{ label: t('sales.sum.theirs'), amount: inSum(sum.theirs) }}
			/>
		{/if}
		<p>
			{free ?? `${t('sales.sum.note')} ${t('sales.keep')}`}
		</p>
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void save()}
			disabled={busy || free !== undefined}
		/>
	{/snippet}
</Dialog>

<style>
	.fact {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
	.by {
		display: block;
		color: var(--on-surface-muted);
		font-size: 0.85em;
	}
	.form {
		display: grid;
		gap: var(--space-4);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
