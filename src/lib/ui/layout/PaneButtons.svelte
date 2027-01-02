<script lang="ts" generics="V extends string">
	import type { PaneChoice } from './pane-choice.svelte.ts';
	import PanelMoveButton from './PanelMoveButton.svelte';
	import PaneShutButton from './PaneShutButton.svelte';
	import PaneWindowButton from './PaneWindowButton.svelte';

	/**
	 * What is done with a game's sidebar, last on its top bar, next to it: move its panels, its own
	 * window, close it. One strip with a line between each, as the day timer (Trevor, 2027-01-02).
	 */
	let { choice }: { choice: PaneChoice<string, V> } = $props();
</script>

{#if choice.beside}
	<span class="strip" data-frame="strip">
		<PanelMoveButton {choice} /><PaneWindowButton own={choice.own} /><PaneShutButton {choice} />
	</span>
{/if}

<style>
	.strip {
		display: inline-flex;
		flex: none;
	}
	/* Its words are hidden beside the board, so nothing keeps room for them: a square as the rest. */
	.strip > :global([data-pane-window='beside'][data-pane-window]) {
		width: var(--tap-target);
		padding: 0;
		gap: 0;
	}
</style>
