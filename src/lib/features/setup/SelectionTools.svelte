<!--
	The buttons beside a setup list's search, the same on Characters and Bluffs (Trevor,
	2026-12-26: "Characters and bluffs should have identical button controls"): Random, Show
	only selected and Clear, each acting on its own list alone. Locked ones stay through them.
-->
<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';

	interface Props {
		onRandom: () => void;
		/** The list shows only what is selected. */
		onlySelected: boolean;
		/** How many Clear would take out. */
		clearable: number;
		/** How many are selected, locked ones too. */
		total: number;
		onClear: () => void;
		/** Nothing can be chosen here now: Random and Show only selected wait. */
		disabled?: boolean;
	}

	let {
		onRandom,
		onlySelected = $bindable(),
		clearable,
		total,
		onClear,
		disabled = false
	}: Props = $props();

	let clearOpen = $state(false);
</script>

<Button variant="quiet" icon="random" aria-label={t('setup.random')} {disabled} onclick={onRandom}
	>{t('setup.randomShort')}</Button
>
<IconButton
	icon="selectedOnly"
	label={t('setup.selectedOnly')}
	aria-pressed={onlySelected}
	{disabled}
	onclick={() => (onlySelected = !onlySelected)}
/>
<IconButton
	icon="clearSelection"
	label={t('setup.clearSelection')}
	disabled={clearable === 0}
	onclick={() => (clearOpen = true)}
/>
<ConfirmDialog bind:open={clearOpen} title={t('setup.clear.title')} danger onConfirm={onClear}>
	<p>
		{t(clearable < total ? 'setup.clear.bodyLocked' : 'setup.clear.body', { count: clearable })}
	</p>
</ConfirmDialog>
