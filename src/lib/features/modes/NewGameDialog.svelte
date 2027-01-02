<script lang="ts">
	import type { Snippet } from 'svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { setCreateSlot, type CreateAction } from './create-game.ts';
	import NewGameFoot from './NewGameFoot.svelte';

	/**
	 * The dialog New game opens in, over the Room or a game's board, with Room vote and Create game
	 * at its foot whatever is scrolled to (Trevor, 2026-12-23). New game fills it and scrolls its own
	 * parts.
	 */
	interface Props {
		open: boolean;
		title: string;
		onRoomVote: () => void;
		children: Snippet;
	}
	let { open = $bindable(), title, onRoomVote, children }: Props = $props();

	let create = $state.raw<CreateAction>();
	setCreateSlot((action) => (create = action));
</script>

<Dialog bind:open {title} size="max" scroll={false} {children}>
	{#snippet actions()}<NewGameFoot {create} {onRoomVote} />{/snippet}
</Dialog>
