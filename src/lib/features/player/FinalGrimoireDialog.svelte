<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { SharedGrimoire } from '#lib/core/sync/room.ts';
	import type { EndedGame } from '#lib/features/board/game-progress.ts';
	import FairPlayNotice from '#lib/features/show/FairPlayNotice.svelte';
	import SharedBoard from '#lib/features/room/SharedBoard.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';

	/**
	 * The finished grimoire the Storyteller shared (Share grim, plan R5), over the whole screen
	 * so every seat and History's strip show (Trevor, 2026-11-15, option B). The Grim tab keeps
	 * the player's own town under it, guesses and all; closing it shows them again, and the
	 * Final grimoire switch in the grim's corner opens it again.
	 *
	 * `live`: Grim view's instead (Trevor, 2026-11-16), the game as it goes, with the board's
	 * own toolbar, after promising not to spoil the game.
	 */
	interface Props {
		open: boolean;
		grimoire: SharedGrimoire;
		live?: boolean;
		over?: EndedGame;
		/** The room it came through, which holds the board's background picture. */
		room?: string;
	}

	let { open = $bindable(), grimoire, live = false, over, room }: Props = $props();
	let pledged = $state(false);
	/** The dialog's room for the board, under its title. */
	let height = $state(0);
</script>

{#if live && !pledged}<ConfirmDialog
		bind:open
		title={t('room.watch.pledgeTitle')}
		onConfirm={() => {
			pledged = true;
			open = true;
		}}
	>
		<FairPlayNotice kind="watch" />
	</ConfirmDialog>
{:else}<Dialog
		title={t(live ? 'room.watch.title' : 'room.finalGrimoire')}
		size="screen"
		scroll={false}
		bind:open
	>
		<div
			class="final"
			data-testid={live ? 'grim-view-board' : 'final-grimoire'}
			bind:clientHeight={height}
		>
			<SharedBoard
				shared={grimoire}
				{over}
				{room}
				toolbar={live}
				history={live}
				boxHeight={height || undefined}
			/>
		</div>
	</Dialog>{/if}

<style>
	.final {
		height: 100%;
	}
</style>
