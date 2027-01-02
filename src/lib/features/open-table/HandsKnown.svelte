<script lang="ts">
	import { KNOWN, type Known } from '#lib/core/open-table/known.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';

	/**
	 * On the device that runs the room: what everyone can tell of each hand (Trevor, 2027-01-02).
	 * Opening hands shows what people hold now, so it is asked first.
	 */
	interface Props {
		known: Known;
		disabled: boolean;
		onchange: (known: Known) => void;
	}
	let { known, disabled, onchange }: Props = $props();
	let asking = $state(false);
</script>

<div>
	<Select
		label={t('open-table.knownHands')}
		value={known}
		options={KNOWN.map((value) => ({ value, label: t(`open-table.known.${value}`) }))}
		{disabled}
		onChange={(to) => {
			if (to === 'all') asking = true;
			else onchange(to);
		}}
		testid="hands-known"
	/>
</div>
<ConfirmDialog
	bind:open={asking}
	title={t('open-table.knownAllTitle')}
	description={t('open-table.knownAllText')}
	onConfirm={() => onchange('all')}
/>

<style>
	/* A row of the Session's list, as the ActionRows round it. */
	div {
		padding: var(--space-2) var(--space-1);
		border-bottom: 1px solid var(--border);
	}
</style>
