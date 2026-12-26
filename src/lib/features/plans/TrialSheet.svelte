<script lang="ts">
	import { AGES } from '#lib/core/ages.ts';
	import type { PlanOffer } from '#lib/core/payments/payment-provider.ts';
	import { FILE_ROOM, TRIAL_HELPER_ASKS } from '#lib/core/payments/plans.ts';
	import { TRIAL_DAYS, TRIAL_REMIND_DAYS, trialEnds } from '#lib/core/payments/trials.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { formatBytes } from '#lib/i18n/bytes.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { money, payments } from './payments-client.ts';
	import Receipt from './Receipt.svelte';

	/**
	 * Starting the free trial (Trevor, 2026-12-24: "make them attach a card for a free trial"). The
	 * price, the day of the first payment and how to stop it stand beside the button that agrees.
	 */
	interface Props {
		open?: boolean;
		/** What it turns into: the monthly plan. */
		offer: PlanOffer;
	}
	let { open = $bindable(false), offer }: Props = $props();

	let busy = $state(false);
	const date = $derived(
		open ? intl.date(trialEnds(Date.now()), { month: 'long', day: 'numeric' }) : ''
	);
	const rows = $derived([
		[t('plans.trial.video'), t('plans.trial.videoFor')],
		[t('plans.trial.record'), t('plans.record.pro')],
		[
			t('plans.trial.helper', { age: AGES.helper }),
			t('plans.trial.asks', { count: TRIAL_HELPER_ASKS })
		]
	]);

	async function start(): Promise<void> {
		if (!(await ensureAdult('pro'))) return;
		busy = true;
		try {
			location.assign((await payments.startTrial(offer.plan)).url);
		} catch (e) {
			toast(t('plans.buy.failed'), e instanceof Error ? e.message : String(e));
			busy = false;
		}
	}
</script>

<BottomSheet bind:open title={t('plans.trial.title', { count: TRIAL_DAYS })}>
	<div class="trial" data-testid="trial">
		<dl>
			{#each rows as [what, has] (what)}
				<div>
					<dt>{what}</dt>
					<dd>{has}</dd>
				</div>
			{/each}
		</dl>
		<Receipt
			lines={[
				{ label: t('plans.trial.from', { date }), amount: money(offer.amount, offer.currency) }
			]}
			total={{ label: t('plans.trial.today'), amount: money(0, offer.currency) }}
		/>
		<p>{t('plans.trial.stop', { date, count: TRIAL_REMIND_DAYS })}</p>
		<Button variant="accent" onclick={start} disabled={busy}>{t('plans.trial.agree')}</Button>
		<p class="small">{t('plans.trial.small', { size: formatBytes(FILE_ROOM.free) })}</p>
	</div>
</BottomSheet>

<style>
	.trial {
		display: grid;
		gap: var(--space-4);
		padding-block-end: var(--space-2);
	}
	p,
	dl,
	dd {
		margin: 0;
	}
	dl > div {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--space-3);
		padding-block: var(--space-2);
		border-bottom: 1px solid var(--row-line);
	}
	dt,
	.small {
		color: var(--on-surface-muted);
	}
	dd {
		font-weight: 700;
		text-align: end;
	}
	.small {
		font-size: 0.9rem;
	}
</style>
