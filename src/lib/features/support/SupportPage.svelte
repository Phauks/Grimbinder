<script lang="ts">
	import { PRO_MONTH } from '#lib/core/payments/plans.ts';
	import {
		SUPPORT_AMOUNTS,
		SUPPORT_LEAST,
		SUPPORT_MOST,
		SUPPORT_MOST_MONTHS,
		SUPPORT_OPEN,
		canSupportWith,
		isSupport,
		supportMonths,
		supportPlan
	} from '#lib/core/payments/support.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import type { PaymentsStatus } from '#lib/core/payments/payments-api.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { payments, wholeMoney } from '#lib/features/plans/payments-client.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import TextField from '#lib/ui/primitives/TextField.svelte';

	// Support, at /sponsor (plan M196; Trevor, 2026-12-24, option A: "its own Support page").
	// Admins only until core/payments/support.ts opens it; its button stays off while the payment
	// company doesn't sell it.
	const price = (cents: number) => wholeMoney(cents, PRO_MONTH.currency);

	let every = $state<'month' | 'once'>('month');
	let amount = $state<number>(SUPPORT_AMOUNTS[1]);
	/** A one-time amount of their own, in whole units of the currency, as typed. */
	let other = $state('');
	const own = $derived(every === 'once' && other ? Number(other) * 100 : undefined);
	const wrong = $derived(own !== undefined && !canSupportWith(own));
	const shown = $derived(price(own ?? amount));

	let status = $state.raw<PaymentsStatus>();
	let busy = $state(false);
	$effect(() => {
		if (account.status !== 'signed-in' || !(SUPPORT_OPEN || account.admin)) return;
		// Left as it is when payments can't be reached: the button stays off.
		payments.status().then(
			(now) => (status = now),
			() => {}
		);
	});
	/** Nobody pays for two plans at once, but anyone can give once. */
	const has = $derived(every === 'month' && status?.subscribed === true);
	const plan = $derived(supportPlan(amount));
	const onSale = $derived.by(() => {
		const plans = status?.plans.filter((offer) => isSupport(offer.plan)) ?? [];
		if (every === 'once') return plans.length > 0 && canSupportWith(own ?? amount);
		// People see our amount and pay the company's, so one that differs is never offered.
		return plans.some((offer) => offer.plan === plan && offer.amount === amount);
	});

	async function pay(): Promise<void> {
		// What is on sale is read once the account is known.
		if (account.status !== 'signed-in') return void (await ensureSignedIn(t('support.signIn')));
		if (!(await ensureAdult('pro'))) return;
		busy = true;
		try {
			const { url } = await (every === 'once'
				? payments.support(own ?? amount)
				: payments.checkout(plan, false));
			location.assign(url);
		} catch (e) {
			toast(t('support.failed'), e instanceof Error ? e.message : String(e));
			busy = false;
		}
	}

	/** The months the one-time amount chosen gives; none while monthly, or for too little. */
	const months = $derived(every === 'once' ? supportMonths(own ?? amount) : 0);
	const perks = $derived([
		[
			t('support.pro'),
			months
				? t('support.pro.once', { amount: shown, count: months })
				: t('support.pro.detail', { price: price(PRO_MONTH.amount), most: SUPPORT_MOST_MONTHS })
		],
		[t('support.mark'), t('support.mark.detail')],
		[t('support.credits'), t('support.credits.detail')]
	]);
</script>

<Page title={t('support.title')}>
	{#if SUPPORT_OPEN || account.admin}
		<div class="support">
			<p>{t('support.intro')}</p>
			<Panel first>
				<PageSection title={t('support.give')} card>
					<div class="give">
						<!-- eslint-disable-next-line grim/dropdown-choice -- as in the mockup Trevor picked (2026-12-24, option A): how often and how much show at once -->
						<ChoiceGroup
							label={t('support.often')}
							hideLabel
							layout="joined"
							value={every}
							options={[
								{ value: 'month', label: t('support.monthly') },
								{ value: 'once', label: t('support.once') }
							]}
							onChange={(value) => (every = value)}
						/>
						<ChoiceGroup
							label={t('support.amount')}
							hideLabel
							layout="joined"
							value={own === undefined ? String(amount) : ''}
							options={SUPPORT_AMOUNTS.map((cents) => ({
								value: String(cents),
								label: price(cents)
							}))}
							onChange={(value) => {
								amount = Number(value);
								other = '';
							}}
						/>
						<!-- Always in place: a company takes an amount of one's own only once. -->
						<TextField
							label={t('support.other')}
							bind:value={other}
							inputmode="numeric"
							filter={(value) => value.replace(/\D/g, '').slice(0, 4)}
							placeholder={t('support.other.range', {
								least: price(SUPPORT_LEAST),
								most: price(SUPPORT_MOST)
							})}
							disabled={every === 'month'}
							invalid={wrong}
						/>
						<Button
							variant="accent"
							onclick={pay}
							disabled={busy || (account.status === 'signed-in' && (!onSale || has))}
						>
							{has
								? t('plans.have')
								: every === 'month'
									? t('support.pay.month', { amount: shown })
									: t('support.pay.once', { amount: shown })}
						</Button>
						<!-- Both in the same place, so changing how often moves nothing. -->
						<div class="terms small">
							<p class:off={every !== 'month'}>{t('support.small.month')}</p>
							<p class:off={every !== 'once'}>{t('support.small.once')}</p>
						</div>
					</div>
				</PageSection>
				{#snippet second()}
					<PageSection title={t('support.get')} card>
						<ul>
							{#each perks as [name, detail] (name)}
								<li>
									<Icon name="check" />
									<span><strong>{name}</strong><span class="small">{detail}</span></span>
								</li>
							{/each}
						</ul>
						<p class="small same">{t('support.same')}</p>
					</PageSection>
				{/snippet}
			</Panel>
		</div>
	{:else}
		<NoneState text={t('support.notOpen')} />
	{/if}
</Page>

<style>
	.support {
		display: grid;
		gap: var(--space-4);
		max-width: 56rem;
		padding-block: var(--space-3);
	}
	p {
		margin: 0;
	}
	.give,
	ul {
		display: grid;
		gap: var(--space-3);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--space-3);
		align-items: start;
	}
	strong,
	li .small {
		display: block;
	}
	.small {
		font-size: 0.9rem;
		color: var(--on-surface-muted);
	}
	.terms {
		display: grid;
	}
	.terms p {
		grid-area: 1 / 1;
	}
	.off {
		visibility: hidden;
	}
	.same {
		margin-top: var(--space-4);
	}
</style>
