<script lang="ts">
	import { AGES } from '#lib/core/ages.ts';
	import type { PaymentsStatus } from '#lib/core/payments/payments-api.ts';
	import {
		FILE_ROOM,
		HELPER_ASKS,
		PLANS_OPEN,
		PRO_MONTH,
		SHARED_MONTH
	} from '#lib/core/payments/plans.ts';
	import { peopleOn } from '#lib/core/payments/shared-plan.ts';
	import { isSupport, SUPPORT_OPEN } from '#lib/core/payments/support.ts';
	import { TRIAL_DAYS } from '#lib/core/payments/trials.ts';
	import { MediaQuery } from 'svelte/reactivity';
	import { resolve } from '$app/paths';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { formatBytes } from '#lib/i18n/bytes.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CheckList from '#lib/ui/layout/CheckList.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import ComparisonTable, { type ComparisonRow } from '#lib/ui/table/ComparisonTable.svelte';
	import { payments, wholeMoney } from './payments-client.ts';
	import SubscribeSheet from './SubscribeSheet.svelte';

	// Plans, at /plans: Free Forever beside Pro as one table (Trevor, 2026-12-22: "make table
	// matrix instead of cards"), then what both have as ticks (Trevor, 2026-12-31, picked "A:
	// Everything on one screen"). Admins only until core/payments/plans.ts opens it.
	const price = (cents: number) => wholeMoney(cents, PRO_MONTH.currency);

	/** Room for Pro's buttons under its price; a phone's column is narrower than one of them. */
	const roomy = new MediaQuery('min-width: 75rem', true);

	const supports = $derived(SUPPORT_OPEN || account.admin);

	let status = $state.raw<PaymentsStatus>();
	let buying = $state(false);
	let giving = $state(false);
	let trying = $state(false);
	/** What is on sale opens once it is read for the account. */
	async function signInFor(trial: boolean) {
		if (!(await ensureSignedIn(t('plans.signIn')))) return;
		if (trial) trying = true;
		else buying = true;
	}
	/** Nothing for someone who has Pro already. */
	const offers = $derived(
		status && !status.subscribed ? status.plans.filter(({ plan }) => !isSupport(plan)) : []
	);
	const trialOf = $derived(
		status?.trial === 'open'
			? offers.find(({ plan, every }) => every === 'month' && peopleOn(plan) === 1)
			: undefined
	);
	$effect(() => {
		if (account.status !== 'signed-in' || !(PLANS_OPEN || account.admin)) return;
		// Left as it is when payments can't be reached: the button stays off.
		payments.status().then(
			(now) => (status = now),
			() => {}
		);
	});

	/**
	 * A row: what it is, then what each plan has of it; `true` is a tick. What Pro adds to a game
	 * reaches everyone in it while one Pro member plays (Trevor, 2026-12-22); what it adds to an
	 * account, its asks of the AI Helper, its files and its mark, stays with whoever pays.
	 */
	const adds = $derived<ComparisonRow[]>([
		[t('plans.video'), t('plans.video.free'), t('plans.video.pro')],
		[t('plans.record'), false, t('plans.record.pro')],
		[t('plans.helper', { age: AGES.helper }), false, t('plans.helper.pro', { count: HELPER_ASKS })],
		[t('plans.files'), formatBytes(FILE_ROOM.free), formatBytes(FILE_ROOM.pro)],
		[t('plans.mark'), false, t('plans.mark.pro')]
	]);
	const both = $derived(
		[
			t('plans.games'),
			t('plans.run'),
			t('plans.rooms'),
			t('plans.make'),
			t('plans.workshop'),
			t('plans.groups'),
			t('plans.devices')
		].map((name) => ({ name }))
	);
</script>

<!-- Always in place, and disabled while nothing is on sale. -->
{#snippet buy()}
	<span class="buy" class:under={roomy.current}>
		{#if account.status === 'signed-in'}
			<Button variant="accent" onclick={() => (trying = true)} disabled={!trialOf}
				>{status?.trial === 'full'
					? t('plans.trial.full')
					: t('plans.trial.title', { count: TRIAL_DAYS })}</Button
			>
			<Button onclick={() => (buying = true)} disabled={!offers.length}
				>{status?.subscribed ? t('plans.have') : t('plans.get')}</Button
			>
		{:else}
			<Button variant="accent" onclick={() => signInFor(true)}
				>{t('plans.trial.title', { count: TRIAL_DAYS })}</Button
			>
			<Button onclick={() => signInFor(false)}>{t('plans.get')}</Button>
		{/if}
	</span>
{/snippet}

{#snippet free()}
	<span class="name">{t('plans.free')}</span>
	<span class="price">{price(0)}</span>
	<span class="per">{t('plans.free.per')}</span>
{/snippet}

{#snippet pro()}
	<span class="name">{t('plans.pro')}</span>
	<span class="price">{price(PRO_MONTH.amount)}</span>
	<span class="per">{t('plans.pro.per')}</span>
	<span class="per"
		>{t('plans.pro.shared', {
			price: price(SHARED_MONTH.amount),
			count: SHARED_MONTH.people
		})}</span
	>
	{#if roomy.current}{@render buy()}{/if}
{/snippet}

<Page>
	{#if PLANS_OPEN || account.admin}
		<div class="plans">
			<ComparisonTable
				strong
				caption={t('plans.compare')}
				first={free}
				second={pro}
				groups={[{ title: t('plans.adds'), rows: adds }]}
			/>
			{#if !roomy.current}{@render buy()}{/if}
			<p class="small">{t('plans.small')}</p>
			<section>
				<h2>{t('plans.both')}</h2>
				<CheckList items={both} across />
			</section>
			{#if account.status === 'signed-in' || supports}
				<div class="give">
					{#if account.status === 'signed-in'}
						<Button icon="friends" onclick={() => (giving = true)} disabled={!status?.plans.length}
							>{t('plans.gift.title')}</Button
						>
					{/if}
					{#if supports}
						<Button icon="sponsor" href={resolve('/support-us')}>{t('support.more')}</Button>
					{/if}
				</div>
			{/if}
		</div>
		<LazyDialog load={() => import('./GiftSheet.svelte')} bind:open={giving} />
		{#if offers.length}<SubscribeSheet bind:open={buying} {offers} />{/if}
		<LazyDialog
			load={() => import('./TrialSheet.svelte')}
			bind:open={() => trying && trialOf !== undefined, (value) => (trying = value)}
			offer={trialOf!}
		/>
	{:else}
		<NoneState text={t('plans.notOpen')} />
	{/if}
</Page>

<style>
	.plans {
		display: grid;
		gap: var(--space-4);
		padding-block: var(--space-3);
	}
	p {
		margin: 0;
	}
	.name,
	.price,
	.per {
		display: block;
	}
	.price {
		font-size: 2.1rem;
		line-height: 1.15;
		color: var(--heading);
	}
	.per {
		font-size: 0.85rem;
		font-weight: var(--text-weight);
		color: var(--on-surface-muted);
	}
	.buy,
	.give {
		display: grid;
		gap: var(--space-3);
	}
	section,
	.give {
		padding-top: var(--space-4);
		border-top: 1px solid var(--row-line);
	}
	h2 {
		margin: 0 0 var(--space-3);
		font-size: 1rem;
	}
	.small {
		font-size: 0.9rem;
		color: var(--on-surface-muted);
	}
	@media (min-width: 40rem) {
		.buy,
		.give {
			display: flex;
			flex-wrap: wrap;
		}
	}
	/* Under Pro's price. */
	.buy.under {
		justify-content: center;
		gap: var(--space-2);
		margin-top: var(--space-3);
	}
</style>
