<script lang="ts">
	import type { CoveredPrice } from '#lib/core/payments/covered-fees.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { money } from './payments-client.ts';

	interface Props {
		covering: CoveredPrice;
		currency: string;
		/** Off until they turn it on (Trevor, 2026-12-22: "users can choose to"). */
		covers: boolean;
	}
	let { covering, currency, covers = $bindable() }: Props = $props();
	const cents = (amount: number) => money(amount, currency);
</script>

<!-- The choice to cover the payment fees, inside a Receipt, with the sum behind it. -->
<Toggle label={t('plans.buy.cover')} checked={covers} onChange={(checked) => (covers = checked)} />
<!-- Always in place, so turning it on moves nothing. "About", since the real fee depends on the
     card. -->
<div class="sum" class:off={!covers} data-testid="cover-sum">
	<span
		>{t('plans.buy.share', {
			percent: intl.number(covering.rate, { style: 'percent', maximumFractionDigits: 1 }),
			total: cents(covering.total)
		})}</span
	><span class="money">{cents(covering.fee - covering.fixed)}</span>
	<span>{t('plans.buy.fixed')}</span><span class="money">{cents(covering.fixed)}</span>
</div>

<style>
	.sum {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: var(--space-1) var(--space-3);
		font-size: 0.95rem;
		color: var(--on-surface-muted);
	}
	.off {
		opacity: 0.6;
	}
	.money {
		font-variant-numeric: tabular-nums;
		text-align: end;
	}
</style>
