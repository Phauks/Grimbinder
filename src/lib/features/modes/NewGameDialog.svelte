<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { setCreateSlot, type CreateAction } from './create-game.ts';

	/**
	 * The dialog New game opens in, over the Room or a game's board, with Create game at its foot
	 * whatever is scrolled to (Trevor, 2026-12-23).
	 */
	interface Props {
		open: boolean;
		title: string;
		children: Snippet;
	}
	let { open = $bindable(), title, children }: Props = $props();

	let create = $state.raw<CreateAction>();
	setCreateSlot((action) => (create = action));
</script>

<Dialog bind:open {title} size="max" {children}>
	{#snippet actions()}
		<Button
			variant="accent"
			icon="grimoire"
			disabled={!create || create.disabled}
			onclick={() => create?.run()}
			data-testid="create-game">{t('modes.start')}</Button
		>
	{/snippet}
</Dialog>
