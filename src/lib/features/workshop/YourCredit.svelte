<script lang="ts">
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import TakeMeOffDialog from './TakeMeOffDialog.svelte';
	import { answerInvitation } from './workshop-api.ts';

	/** Someone credited with their account takes their link, or their whole name, off (plan M210). */
	let { item, onChanged }: { item: WorkshopItem; onChanged: () => Promise<void> } = $props();

	let linkOpen = $state(false);
	let nameOpen = $state(false);
	let busy = $state(false);

	async function leave(takeOff: boolean) {
		busy = true;
		try {
			await answerInvitation({
				credit: item.id,
				accept: false,
				...(takeOff ? { takeOff: true as const } : {})
			});
			await onChanged();
		} catch (e) {
			toast(t('credits.answerFailed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}
</script>

<div>
	<!-- eslint-disable-next-line grim/delete-button -- beside Take my name off, a trash can wouldn't say which goes (Trevor, 2026-12-26, picked as drawn) -->
	<Button variant="quiet" disabled={busy} onclick={() => (linkOpen = true)}
		>{t('credits.removeLink')}</Button
	>
	<Button variant="quiet" disabled={busy} onclick={() => (nameOpen = true)}
		>{t('credits.takeMeOff')}</Button
	>
</div>
<ConfirmDialog
	bind:open={linkOpen}
	title={t('credits.removeLink')}
	description={t('credits.removeLinkConfirm')}
	danger
	onConfirm={() => void leave(false)}
/>
<TakeMeOffDialog bind:open={nameOpen} name={item.name} onConfirm={() => void leave(true)} />

<style>
	div {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		padding-top: var(--space-3);
	}
</style>
