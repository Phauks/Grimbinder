<script lang="ts">
	import { givenGroups } from '#lib/core/payments/given-plan.ts';
	import { act, loadGroups } from '#lib/features/admin/act-api.ts';
	import type { AdminGroup } from '#lib/core/protocol/admin/admin-groups-protocol.ts';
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
	import type { AdminAccount } from '#lib/core/protocol/account/admin-accounts-protocol.ts';
	import GiveProSheet from './GiveProSheet.svelte';

	/**
	 * Who has Pro free, grouped by what it thanks them for (Trevor, 2026-12-23: "community members
	 * or certain groups of members"), the player groups with licenses, and where an admin gives
	 * either or takes it back.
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

	/** Undefined until they come, so "None" never shows while they load. */
	let licensed = $state.raw<AdminGroup[]>();
	let shownCode = $state<string>();
	const shownGroup = $derived(licensed?.find(({ code }) => code === shownCode));
	let confirmGroup = $state(false);
	const load = () =>
		loadGroups().then(
			(next) => (licensed = next),
			() => {
				licensed ??= [];
				toast(t('account.admin.listFailed'), t('reports.sendFailedDetail'));
			}
		);
	$effect(() => void load());
	const licenseLine = ({ licenses }: AdminGroup) =>
		licenses
			? t('account.admin.licensesHeld', {
					held: licenses.holders.length,
					count: licenses.count,
					howLong: givenWords(licenses)
				})
			: '';

	function done() {
		void load();
		onDone();
	}

	async function takeGroup() {
		if (!shownGroup) return;
		busy = true;
		try {
			await act({ action: 'take-group', group: shownGroup.code });
			toast(t('act.done.take-group'));
		} catch (error) {
			toast(t('act.failed'), error instanceof Error ? error.message : undefined);
		} finally {
			busy = false;
			done();
		}
	}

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
	{#if groups.length || licensed?.length}
		<ul>
			{#each licensed ?? [] as each (each.code)}
				<ItemRow
					icon="groups"
					name={each.name}
					line={licenseLine(each)}
					onclick={() => (shownCode = each.code)}
				>
					{#snippet state()}<CountBadge count={each.licenses?.count ?? 0} />{/snippet}
				</ItemRow>
			{/each}
			{#each groups as { reason, people, until } (reason)}
				<ItemRow icon="gift" name={reason} line={endOf(until)} onclick={() => (shown = reason)}>
					{#snippet state()}<CountBadge count={people.length} />{/snippet}
				</ItemRow>
			{/each}
		</ul>
	{:else if licensed}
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
		<Button variant="quiet" icon="undo" disabled={busy} onclick={() => askTake(group?.people ?? [])}
			>{t('account.admin.takeAll')}</Button
		>
		<Button icon="add" disabled={busy} onclick={() => sheet?.ask({ reason: group?.reason })}
			>{t('account.admin.addPeople')}</Button
		>
	{/snippet}
</Dialog>

<Dialog
	bind:open={() => shownGroup !== undefined, (open) => (shownCode = open ? shownCode : undefined)}
	title={shownGroup?.name ?? ''}
>
	{#if shownGroup?.licenses}
		<p>
			{licenseLine(shownGroup)}<br />
			{t('account.admin.givenFor', { reason: shownGroup.licenses.reason })}<br />
			{t('account.admin.groupFacts', {
				owner: shownGroup.owner ?? t('friends.noUsername'),
				members: shownGroup.members
			})}
		</p>
		<ul data-testid="given-pro-holders">
			{#each shownGroup.licenses.holders as { id, username } (id)}
				<ItemRow icon="account" name={username ?? t('friends.noUsername')} line="" />
			{:else}
				<NoneState icon="account" text={t('none.licenseHolders')} />
			{/each}
		</ul>
	{/if}
	{#snippet actions()}
		<Button variant="quiet" icon="undo" disabled={busy} onclick={() => (confirmGroup = true)}
			>{t('account.admin.takeAll')}</Button
		>
		<Button icon="edit" disabled={busy} onclick={() => sheet?.ask({ group: shownGroup })}
			>{t('account.admin.changeLicenses')}</Button
		>
	{/snippet}
</Dialog>
<ConfirmDialog
	bind:open={confirmGroup}
	title={t('account.admin.takeGroupTitle', { name: shownGroup?.name ?? '' })}
	description={t('act.what.take-pro')}
	danger
	disabled={busy}
	onConfirm={() => void takeGroup()}
/>

<GiveProSheet
	bind:this={sheet}
	{accounts}
	reasons={groups.map(({ reason }) => reason)}
	onDone={done}
/>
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
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
