<script lang="ts">
	import { givenGroups } from '#lib/core/payments/given-plan.ts';
	import { act } from '#lib/features/admin/act-api.ts';
	import { givenWords } from '#lib/features/admin/act-words.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import type { AdminAccount } from './admin-accounts-protocol.ts';
	import GiveProSheet from './GiveProSheet.svelte';

	/**
	 * Who has Pro free, grouped by what it thanks them for (Trevor, 2026-12-23: "community members
	 * or certain groups of members"), and where an admin gives it or takes it back.
	 */
	interface Props {
		accounts: readonly AdminAccount[];
		onDone: () => void;
	}
	let { accounts, onDone }: Props = $props();

	const groups = $derived(givenGroups(accounts));
	let shown = $state<string>();
	const group = $derived(groups.find(({ reason }) => reason === shown));
	let taking = $state.raw<AdminAccount[]>([]);
	let confirmOpen = $state(false);
	let busy = $state(false);
	let sheet = $state<ReturnType<typeof GiveProSheet>>();

	const nameOf = (each: AdminAccount) => each.username ?? each.email;
	const endOf = (until: number | null | undefined) =>
		until === undefined ? t('account.admin.endsDiffer') : givenWords({ until });

	function askTake(people: AdminAccount[]) {
		taking = people;
		confirmOpen = true;
	}

	async function take() {
		busy = true;
		try {
			for (const { id } of taking) await act({ action: 'take-pro', account: id });
			toast(t('act.done.take-pro'));
		} catch (error) {
			toast(t('act.failed'), error instanceof Error ? error.message : undefined);
		} finally {
			busy = false;
			onDone();
		}
	}
</script>

<div class="given" data-testid="given-pro">
	<div class="tools">
		<Button icon="gift" onclick={() => sheet?.ask()}>{t('account.admin.givePro')}</Button>
	</div>
	{#if groups.length}
		<ul>
			{#each groups as { reason, people, until } (reason)}
				<ItemRow icon="gift" name={reason} line={endOf(until)} onclick={() => (shown = reason)}>
					{#snippet state()}<CountBadge count={people.length} />{/snippet}
				</ItemRow>
			{/each}
		</ul>
	{:else}
		<NoneState icon="gift" text={t('none.givenPro')} fill />
	{/if}
</div>

<Dialog
	bind:open={() => group !== undefined, (open) => (shown = open ? shown : undefined)}
	title={group?.reason ?? ''}
>
	<ul data-testid="given-pro-people">
		{#each group?.people ?? [] as person (person.id)}
			<ItemRow icon="account" name={nameOf(person)} line={endOf(person.given?.until)}>
				{#snippet end()}
					<IconButton
						icon="undo"
						label={t('account.admin.takeFrom', { name: nameOf(person) })}
						disabled={busy}
						onclick={() => askTake([person])}
					/>
				{/snippet}
			</ItemRow>
		{/each}
	</ul>
	{#snippet actions()}
		<Button
			variant="quiet"
			icon="undo"
			disabled={busy}
			onclick={() => askTake(group?.people ?? [])}>{t('account.admin.takeAll')}</Button
		>
		<Button icon="add" disabled={busy} onclick={() => sheet?.ask({ reason: group?.reason })}
			>{t('account.admin.addPeople')}</Button
		>
	{/snippet}
</Dialog>

<GiveProSheet bind:this={sheet} {accounts} reasons={groups.map(({ reason }) => reason)} {onDone} />
<ConfirmDialog
	bind:open={confirmOpen}
	title={t('account.admin.takeTitle', { count: taking.length })}
	description={t('act.what.take-pro')}
	danger
	disabled={busy}
	onConfirm={() => void take()}
/>

<style>
	.given {
		display: grid;
		gap: var(--space-3);
	}
	.tools {
		display: flex;
		justify-content: flex-end;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
