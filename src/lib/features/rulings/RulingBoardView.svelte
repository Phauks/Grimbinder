<script lang="ts">
	import type { SharedGrimoire } from '#lib/core/sync/room.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SharedBoard from '#lib/features/room/SharedBoard.svelte';
	import { rulings } from './rulings.svelte.ts';

	/** The board that came with a question, to look at: the table alone, its seats numbered. */
	let { id }: { id: string } = $props();

	let shared = $state.raw<SharedGrimoire>();
	let problem = $state('');
	let height = $state(0);

	$effect(() => {
		let current = true;
		shared = undefined;
		problem = '';
		rulings.board(id).then(
			(board) => {
				if (current) shared = JSON.parse(board) as SharedGrimoire;
			},
			(e: unknown) => {
				if (current) problem = e instanceof Error ? e.message : String(e);
			}
		);
		return () => (current = false);
	});
</script>

<div
	class="board"
	role="group"
	aria-label={t('rulings.board')}
	data-testid="ruling-board"
	bind:clientHeight={height}
>
	{#if problem}<p>{problem}</p>
	{:else if height}
		<SharedBoard
			{shared}
			toolbar={false}
			plain
			boxHeight={height}
			onProblem={(why) => (problem = why ?? '')}
		/>
	{/if}
</div>

<style>
	/* Its height before the board is in, so the answer under it never moves. */
	.board {
		--panel-room: 100%;
		position: relative;
		/* Keeps the board's backdrop, made for the whole screen, inside the frame. */
		contain: strict;
		block-size: clamp(18rem, 44dvh, 28rem);
		overflow: hidden;
		border: var(--border-width) solid var(--border);
		border-radius: var(--radius-md);
	}
	p {
		margin: 0;
		padding: var(--space-3);
		color: var(--on-surface-muted);
	}
</style>
