<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { canPopOut, type PaneWindow } from './pane-window.svelte.ts';

	/**
	 * Puts a game's pane in its own window, and back beside the board (Trevor, 2026-12-24, picked
	 * "A: The whole sidebar"): the last button on the game's top bar, next to the pane. Only on a
	 * computer; a phone or tablet has no second window.
	 */
	let { own }: { own: PaneWindow } = $props();
	const can = canPopOut();
	const label = $derived(t(own.out ? 'room.pane.popBack' : 'room.pane.popOut'));
</script>

{#if can}
	<Button
		variant="quiet"
		icon={own.out ? 'paneBeside' : 'openItem'}
		aria-label={label}
		title={label}
		data-pane-window={own.out ? 'out' : 'beside'}
		data-testid="pane-window-button"
		onclick={() => (own.out ? own.close() : own.open())}
		><span class="tool-label" class:beside={!own.out}>{t('room.pane.popBack')}</span></Button
	>
{/if}

<style>
	/* Beside the board the icon says it; the words are for the way back. */
	.beside.beside {
		display: none;
	}
</style>
