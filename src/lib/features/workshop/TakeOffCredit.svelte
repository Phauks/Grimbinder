<script lang="ts">
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { peopleOn } from '#lib/features/credits/credit-rows.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import { takeOffCredits } from './workshop-api.ts';

	/** An admin takes someone who asks off an item's credits, on every version (plan M210). */
	let { item, onChanged }: { item: WorkshopItem; onChanged: () => Promise<void> } = $props();

	const names = $derived(peopleOn(item.credits ?? []).map(({ name }) => name));
	let open = $state(false);
	let busy = $state(false);
	let picked = $state<string>();
	const name = $derived(picked !== undefined && names.includes(picked) ? picked : names[0]);

	async function takeOff() {
		if (!name) return;
		const gone = name;
		busy = true;
		try {
			await takeOffCredits(item.id, gone);
			await onChanged();
			toast(t('credits.takenOff', { name: gone }));
		} catch (e) {
			toast(t('workshop.takeDownFailed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}
</script>

<SettingRow label={t('credits.title')} description={t('credits.takeOffNote')}>
	{#snippet control()}
		<Button disabled={busy || !names.length} onclick={() => (open = true)}
			>{t('credits.takeOff')}</Button
		>
	{/snippet}
</SettingRow>

<ConfirmDialog
	bind:open
	title={t('credits.takeOff')}
	description={t('credits.takeOffConfirm')}
	danger
	disabled={busy || !name}
	onConfirm={() => void takeOff()}
>
	<Select
		label={t('credits.person')}
		value={name}
		options={names.map((value) => ({ value, label: value }))}
		onChange={(value) => (picked = value)}
	/>
</ConfirmDialog>
