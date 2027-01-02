<script lang="ts" generics="V extends string">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import type { PaneChoice } from './pane-choice.svelte.ts';

	/**
	 * Closes a game's sidebar down to its tabs, so the board has its room, and opens it again
	 * (Trevor, 2027-01-01): the last button on the game's top bar, next to it.
	 */
	let { choice }: { choice: PaneChoice<string, V> } = $props();
	const shut = $derived(choice.shut);
</script>

{#if choice.beside}
	<IconButton
		icon={shut ? 'sidebarOpen' : 'sidebarShut'}
		label={t(shut ? 'room.pane.open' : 'room.pane.shut')}
		outlined
		aria-expanded={!shut}
		data-pane-shut
		data-testid="pane-shut"
		disabled={choice.own.out}
		onclick={() => (choice.layout.shut = !shut)}
	/>
{/if}
