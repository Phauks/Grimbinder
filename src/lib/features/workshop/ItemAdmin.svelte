<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { managesItem } from '#lib/core/workshop/workshop-people.ts';
	import type { WorkshopPage } from '#lib/core/workshop/workshop.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import AiChange from './AiChange.svelte';
	import TakeOffCredit from './TakeOffCredit.svelte';
	import ItemPeople from './ItemPeople.svelte';
	import { setHidden, setPicked, takeDown } from './workshop-api.ts';
	import { aiText } from './workshop-text.ts';

	/**
	 * An item page's Manage window (Trevor, 2026-12-25: deleting an item goes "into an admin tab that
	 * is available if you have the access to it"; a button by the title since 2026-12-28): a row for
	 * each thing this person may do to the item, for who works on it and the app's admins.
	 */
	interface Props {
		page: WorkshopPage;
		onHidden: (hidden: boolean) => void;
		/** An admin put it at the top of Discover just now, or took it off. */
		onPicked: (picked: number | undefined) => void;
		/** What it says about AI changed. */
		onChanged: () => Promise<void>;
		/** They stopped working on it. */
		onLeft: () => void;
	}
	let { page, onHidden, onPicked, onChanged, onLeft }: Props = $props();

	const item = $derived(page.item);
	/** An admin's correction stays until an admin changes it. */
	const mayStateAi = $derived(account.admin || (page.role !== undefined && !item.ai?.admin));
	/** One Search doesn't list can't be picked, but a pick can always be taken off. */
	const pickable = $derived(
		item.picked !== undefined || (item.access === 'everyone' && !page.hidden)
	);
	let busy = $state(false);
	let showPeople = $state(false);
	let takingDown = $state(false);

	/** Gone for good, after typing its name; Search no longer lists it. */
	async function confirmTakeDown() {
		busy = true;
		try {
			await takeDown(item.id);
			toast(t('workshop.takenDown', { name: item.name }));
			await goto(resolve('/workshop/search'));
		} catch (e) {
			toast(t('workshop.takeDownFailed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}

	/** An admin hides it after a report, or shows it again (Trevor, 2026-12-18). */
	async function toggleHidden() {
		const hidden = !page.hidden;
		busy = true;
		try {
			await setHidden(item.id, hidden);
			onHidden(hidden);
		} catch (e) {
			toast(t('workshop.takeDownFailed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}

	/** An admin makes it Discover's pick, or takes it off (Trevor, 2026-12-26). */
	async function togglePicked() {
		const picked = item.picked === undefined;
		busy = true;
		try {
			await setPicked(item.id, picked);
			onPicked(picked ? Date.now() : undefined);
		} catch (e) {
			toast(t('workshop.takeDownFailed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}
</script>

<div data-testid="workshop-manage">
	{#if page.role === 'collaborator'}
		<SettingRow label={t('workshop.people.title')} description={t('workshop.admin.people')}>
			{#snippet control()}
				<IconButton
					icon="accounts"
					label={t('workshop.people.title')}
					onclick={() => (showPeople = true)}
				/>
			{/snippet}
		</SettingRow>
	{/if}
	<SettingRow label={t('workshop.ai')} description={aiText(item.ai)}>
		{#snippet control()}
			<AiChange {item} disabled={!mayStateAi} {onChanged} />
		{/snippet}
	</SettingRow>
	{#if account.admin}
		<TakeOffCredit {item} {onChanged} />
		<SettingRow
			label={t('workshop.admin.pick')}
			description={t(pickable ? 'workshop.admin.pickNote' : 'workshop.admin.pickHidden')}
		>
			{#snippet control()}
				<Button icon="discover" disabled={busy || !pickable} onclick={() => void togglePicked()}
					>{t(item.picked === undefined ? 'workshop.pick' : 'workshop.unpick')}</Button
				>
			{/snippet}
		</SettingRow>
		<SettingRow label={t('workshop.admin.hide')} description={t('workshop.admin.hideNote')}>
			{#snippet control()}
				<Button
					icon={page.hidden ? 'show' : 'hide'}
					disabled={busy}
					onclick={() => void toggleHidden()}
					>{page.hidden ? t('workshop.unhide') : t('workshop.hide')}</Button
				>
			{/snippet}
		</SettingRow>
	{/if}
	{#if managesItem(page.role) || account.admin}
		<SettingRow label={t('workshop.admin.takeDown')} description={t('workshop.admin.takeDownNote')}>
			{#snippet control()}
				<DeleteButton
					label={t('workshop.takeDownLabel', { name: item.name })}
					disabled={busy}
					onclick={() => (takingDown = true)}
				/>
			{/snippet}
		</SettingRow>
	{/if}
</div>

{#if page.role === 'collaborator'}
	<ItemPeople bind:open={showPeople} {page} {onLeft} />
{/if}

<ConfirmDialog
	bind:open={takingDown}
	title={t('workshop.takeDownTitle', { name: item.name })}
	danger
	disabled={busy}
	confirmPhrase={item.name}
	description={t('workshop.takeDownText')}
	onConfirm={() => void confirmTakeDown()}
/>
