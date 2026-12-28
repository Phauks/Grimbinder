<script lang="ts">
	import { costOf, costParts, keptBytes } from '#lib/core/protocol/admin/usage-costs.ts';
	import { NO_RECORD } from '#lib/core/protocol/admin/usage-signs.ts';
	import type { AccountSign, PersonUsage } from '#lib/core/protocol/admin/usage-protocol.ts';
	import { PRO_RECORDING_BYTES } from '#lib/core/record/playback.ts';
	import { formatBytes } from '#lib/i18n/bytes.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import BarChart from '#lib/ui/charts/BarChart.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { clearSign, loadPersonUsage } from './account-usage-api.ts';
	import { amountWords, limitWords, SIGN_ICONS, signName } from './sign-words.ts';
	import { monthName, roomsWords, usd } from './usage-words.ts';

	/** One account's month: what each part cost, the six months, and what may be a sign of abuse. */
	interface Props {
		picked?: { account: string; name: string; month: string };
		/** Opens the account; left out when it is already open below. */
		onAccount?: (account: string) => void;
		/** A sign was cleared as fine: whoever lists them reads them again. */
		onCleared?: () => void;
	}
	let { picked = $bindable(), onAccount, onCleared }: Props = $props();

	let usage = $state.raw<PersonUsage>();
	$effect(() => {
		const account = picked?.account;
		usage = undefined;
		if (account === undefined) return;
		loadPersonUsage(account).then(
			(got) => {
				if (picked?.account === account) usage = got;
			},
			() => {
				toast(t('account.usage.loadFailed'), t('reports.sendFailedDetail'));
				picked = undefined;
			}
		);
	});

	const month = $derived(picked?.month ?? '');
	const shown = $derived(usage?.months.find((each) => each.month === month));
	const numbers = $derived(shown?.numbers ?? {});
	const record = $derived(shown?.record ?? NO_RECORD);
	const cost = $derived(costParts(numbers, month));
	const none = t('common.none');
	const parts = $derived<{ icon: IconSlot; name: string; line: string; cost: number }[]>([
		{
			icon: 'callOpen',
			name: t('account.usage.calls'),
			line: roomsWords(numbers),
			cost: cost.calls
		},
		{
			icon: 'data',
			name: t('account.usage.files'),
			line: t('account.usage.of', {
				used: formatBytes(keptBytes(numbers)),
				room: formatBytes(usage?.room ?? 0)
			}),
			cost: cost.files
		},
		{
			icon: 'recording',
			name: t('account.usage.recordings'),
			line: numbers.recordings
				? t('account.usage.of', {
						used: formatBytes(numbers.recordings),
						room: formatBytes(PRO_RECORDING_BYTES)
					})
				: none,
			cost: cost.recordings
		},
		{
			icon: 'assistance',
			name: t('account.usage.helper'),
			line: numbers.helper ? t('account.usage.requests', { count: numbers.helper }) : none,
			cost: cost.helper
		},
		{
			icon: 'messages',
			name: t('account.usage.emailsTo'),
			line: intl.number(numbers.emails ?? 0),
			cost: cost.emails
		}
	]);
	const bars = $derived(
		(usage?.months ?? []).map((each) => ({
			from: `${each.month}-01`,
			to: `${each.month}-01`,
			value: costOf(each.numbers, each.month)
		}))
	);
	const counts = $derived([
		{ name: t('account.usage.upheld'), count: record.upheld },
		{ name: t('account.usage.open'), count: record.open },
		{ name: t('account.usage.limited'), count: numbers.limited },
		{ name: t('account.usage.refused'), count: numbers.refused },
		{ name: t('account.usage.takenDown'), count: record.takenDown }
	]);

	let clearing = $state(false);
	async function looksFine({ sign }: AccountSign) {
		const account = picked?.account;
		if (account === undefined) return;
		clearing = true;
		try {
			await clearSign({ account, month, sign });
			const again = await loadPersonUsage(account);
			if (picked?.account === account) usage = again;
			onCleared?.();
		} catch {
			toast(t('account.sign.fineFailed'), t('reports.sendFailedDetail'));
		} finally {
			clearing = false;
		}
	}
</script>

<Dialog
	bind:open={() => picked !== undefined, (open) => (picked = open ? picked : undefined)}
	title={picked?.name ?? t('account.usage')}
	description={month && t('account.usage.in', { month: monthName(month) })}
	size="wide"
>
	<div class="usage" data-testid="person-usage" aria-busy={!usage}>
		{#each shown?.signs ?? [] as sign (sign.sign)}
			<div class="sign" data-testid="usage-sign">
				<span class="icon"><Icon name={SIGN_ICONS[sign.sign]} /></span>
				<div>
					<strong>{signName(sign.sign)}</strong>
					<span class="muted"
						>{t('account.sign.over', {
							amount: amountWords(sign.sign, sign.amount, record),
							limit: limitWords(sign.sign)
						})}</span
					>
				</div>
				<Button
					variant="quiet"
					icon="check"
					disabled={clearing}
					onclick={() => void looksFine(sign)}>{t('account.sign.fine')}</Button
				>
			</div>
		{/each}
		<div class="halves">
			<section>
				<div class="head">
					<h3>{t('account.usage.cost')}</h3>
					<b>{usd(costOf(numbers, month))}</b>
				</div>
				<ul>
					{#each parts as part (part.icon)}
						<ItemRow icon={part.icon} name={part.name} line={part.line}>
							{#snippet state()}<span class="amount">{usd(part.cost)}</span>{/snippet}
						</ItemRow>
					{/each}
				</ul>
			</section>
			<section>
				<div class="head"><h3>{t('account.usage.sixMonths')}</h3></div>
				<BarChart
					label={t('account.usage.sixMonths')}
					{bars}
					span="month"
					say={usd}
					picked={`${month}-01`}
				/>
				<dl>
					{#each counts as { name, count } (name)}
						<dt>{name}</dt>
						<dd>{intl.number(count ?? 0)}</dd>
					{/each}
				</dl>
			</section>
		</div>
		{#if onAccount}
			<div class="foot">
				<Button
					icon="profile"
					onclick={() => {
						const account = picked!.account;
						picked = undefined;
						onAccount(account);
					}}>{t('account.usage.openAccount')}</Button
				>
			</div>
		{/if}
	</div>
</Dialog>

<style>
	.usage {
		display: grid;
		gap: var(--space-4);
		padding-top: var(--space-3);
		container-type: inline-size;
	}
	.sign {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3);
		border: var(--card-border);
		border-radius: var(--radius-md);
	}
	.sign div {
		display: grid;
	}
	.icon {
		color: var(--heading);
		font-size: 1.4em;
		line-height: 1;
	}
	.muted {
		font-size: 0.9em;
		color: var(--on-surface-muted);
	}
	@container (max-width: 30rem) {
		.sign {
			grid-template-columns: auto minmax(0, 1fr);
		}
		.sign :global(button) {
			grid-column: 1 / -1;
			justify-self: stretch;
		}
	}
	.usage[aria-busy='true'] {
		opacity: 0.5;
	}
	.halves {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
		gap: var(--space-4) calc(2 * var(--u));
		align-items: start;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
	}
	h3 {
		margin: 0;
		font-size: 1.1rem;
	}
	.head b {
		font-family: var(--font-heading);
		font-size: 1.5rem;
		color: var(--heading);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.amount {
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	dl {
		margin: var(--space-3) 0 0;
		display: grid;
		grid-template-columns: 1fr auto;
		gap: var(--space-1) var(--space-3);
	}
	dt {
		color: var(--on-surface-muted);
	}
	dd {
		margin: 0;
		text-align: end;
		font-variant-numeric: tabular-nums;
	}
	.foot {
		display: flex;
		justify-content: flex-end;
	}
</style>
