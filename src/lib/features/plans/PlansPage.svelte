<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PaymentsStatus } from '#lib/core/payments/payments-api.ts';
	import { FILE_ROOM, PLANS_OPEN, PRO_MONTH } from '#lib/core/payments/plans.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { formatBytes } from '#lib/i18n/bytes.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { payments } from './payments-client.ts';
	import SubscribeSheet from './SubscribeSheet.svelte';

	// Plans, at /plans: Free Forever beside Pro as one table (Trevor, 2026-12-22: "make table
	// matrix instead of cards"). Admins only until core/payments/plans.ts opens it.
	const price = (cents: number) =>
		intl.number(cents / 100, {
			style: 'currency',
			currency: PRO_MONTH.currency,
			minimumFractionDigits: cents % 100 ? 2 : 0
		});

	let status = $state.raw<PaymentsStatus>();
	let buying = $state(false);
	/** Nothing for someone who has Pro already. */
	const offers = $derived(status && !status.subscribed ? status.plans : []);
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
	 * account, its files and its mark, stays with whoever pays.
	 */
	const rows = $derived<[label: string, free: string | true, pro: string | true][]>([
		[t('plans.games'), true, true],
		[t('plans.run'), true, true],
		[t('plans.rooms'), true, true],
		[t('plans.make'), true, true],
		[t('plans.workshop'), true, true],
		[t('plans.groups'), true, true],
		[t('plans.devices'), true, true],
		[t('plans.video'), t('plans.video.free'), t('plans.video.pro')],
		[t('plans.record'), t('plans.no'), t('plans.record.pro')],
		[t('plans.files'), formatBytes(FILE_ROOM.free), formatBytes(FILE_ROOM.pro)],
		[t('plans.mark'), t('plans.no'), t('plans.mark.pro')]
	]);
</script>

{#snippet has(what: string | true)}
	{#if what === true}
		<Icon name="check" /><span class="visually-hidden">{t('plans.included')}</span>
	{:else}{what}{/if}
{/snippet}

<Page title={t('plans.title')}>
	{#if PLANS_OPEN || account.admin}
		<div class="plans">
			<p>{t('plans.intro')}</p>
			<table>
				<caption class="visually-hidden">{t('plans.compare')}</caption>
				<thead>
					<tr>
						<th scope="col"><span class="visually-hidden">{t('plans.feature')}</span></th>
						<th scope="col">
							<span class="name">{t('plans.free')}</span>
							<span class="price">{price(0)}</span>
							<span class="per">{t('plans.free.per')}</span>
						</th>
						<th scope="col" class="pro">
							<span class="name">{t('plans.pro')}</span>
							<span class="price">{price(PRO_MONTH.amount)}</span>
							<span class="per">{t('plans.pro.per')}</span>
						</th>
					</tr>
				</thead>
				<tbody>
					{#each rows as [label, free, pro] (label)}
						<tr>
							<th scope="row">{label}</th>
							<td>{@render has(free)}</td>
							<td class="pro">{@render has(pro)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
			<!-- Always in place, and disabled while nothing is on sale. -->
			<div class="get">
				{#if account.status === 'signed-in'}
					<Button variant="accent" onclick={() => (buying = true)} disabled={!offers.length}
						>{status?.subscribed ? t('plans.have') : t('plans.get')}</Button
					>
				{:else}
					<Button variant="accent" href={resolve('/account')}>{t('plans.get')}</Button>
				{/if}
			</div>
			<p class="small">{t('plans.small')}</p>
		</div>
		{#if offers.length}<SubscribeSheet bind:open={buying} {offers} />{/if}
	{:else}
		<NoneState text={t('plans.notOpen')} />
	{/if}
</Page>

<style>
	.plans {
		display: grid;
		gap: var(--space-4);
		max-width: 60rem;
		padding-block: var(--space-3);
	}
	p {
		margin: 0;
	}
	table {
		width: 100%;
		overflow: hidden;
		table-layout: fixed;
		border-collapse: separate;
		border-spacing: 0;
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--card-background);
		box-shadow: var(--shadow);
	}
	th,
	td {
		padding: var(--space-3) var(--space-2);
		line-height: calc(1.3 * var(--line-spacing));
		text-align: center;
		overflow-wrap: break-word;
	}
	thead th:first-child {
		width: 38%;
	}
	tbody th,
	tbody td {
		border-top: var(--card-border);
	}
	tbody th {
		padding-inline-start: var(--space-3);
		font-weight: var(--text-weight);
		text-align: start;
	}
	.name,
	.price,
	.per {
		display: block;
	}
	.name,
	.price {
		color: var(--heading);
	}
	.price {
		font-size: 1.6rem;
	}
	.per {
		font-size: 0.85rem;
		font-weight: var(--text-weight);
		color: var(--on-surface-muted);
	}
	.pro {
		background: var(--surface-selected);
	}
	td.pro {
		font-weight: 700;
	}
	.get {
		display: grid;
	}
	.small {
		font-size: 0.9rem;
		color: var(--on-surface-muted);
	}
	@media (min-width: 40rem) {
		.get {
			justify-content: end;
		}
	}
</style>
