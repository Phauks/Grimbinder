<script lang="ts" generics="V extends string">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import type { PaneChoice } from './pane-choice.svelte.ts';

	/**
	 * Moves the panels beside a game's board (PanelMover, plan M225), on its top bar next to the
	 * pane's own window. Only where the pane is beside the board with room to spare; an upright
	 * tablet or a phone has none to put anything elsewhere.
	 */
	let { choice }: { choice: PaneChoice<string, V> } = $props();
	const layout = $derived(choice.layout);

	let button = $state<HTMLButtonElement>();
	let was = false;
	/** Done: the keyboard goes back to where it came from. */
	$effect(() => {
		if (was && !layout.moving) button?.focus({ preventScroll: true });
		was = layout.moving;
	});
</script>

{#if choice.beside === 'side' && layout.offered}
	<IconButton
		bind:ref={button}
		icon="movePanels"
		label={t('room.panels.move')}
		outlined
		data-move-panels
		data-testid="move-panels"
		disabled={choice.own.out}
		onclick={() => {
			layout.shut = false;
			layout.moving = true;
		}}
	/>
{/if}
