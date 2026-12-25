<script lang="ts">
	import { onDestroy } from 'svelte';
	import type { Game } from '#lib/core/model/index.ts';
	import { carryFrom, clearNextGame, setNextGame } from '#lib/features/game/next-game.ts';
	import type NewGame from '#lib/features/grimoire/NewGame.svelte';
	import { pickFromVote, type VotePick } from '#lib/features/room/vote-pick.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import NewGameDialog from './NewGameDialog.svelte';
	import { notBegun } from './new-game-draft.ts';

	/**
	 * New game from inside a game (Trevor, 2026-10-24): no script change mid-game, but "a way
	 * to Start A New Game", as "a tiny modal version of the new game screen" so the game mode,
	 * special rules and the room's vote can change too; the vote runs over the board too. The room, seat count and names carry
	 * over (next-game.ts); the current game ends when the new one starts, so closing the sheet
	 * changes nothing. A game not yet begun is dropped without asking. New game's own code, and
	 * the vote's, download when first asked for: the board opens without them.
	 */
	interface Props {
		game: Game;
		/** Start game was tapped (Game time runs). */
		started: boolean;
		/** Already ended: in History, so there is nothing to ask. */
		ended?: boolean;
	}

	let { game, started, ended = false }: Props = $props();

	let asking = $state(false);
	let open = $state(false);
	let voting = $state(false);
	let newGame = $state<NewGame>();
	let Setup = $state.raw<typeof NewGame>();

	/** Game info's New game: asks first when there is a game to end. */
	export function begin() {
		const drop = !started && notBegun(game);
		if (drop || ended) show(drop);
		else asking = true;
	}
	/**
	 * Room vote, on the game screen (Trevor, 2026-11-01), from this sheet's own Room vote (only
	 * there, Trevor 2026-11-15: the board's ⋯ has no item for it).
	 */
	function vote() {
		voting = true;
	}
	/** Play from the vote: into the open sheet, or opening it with the winner chosen. */
	function play(pick: VotePick) {
		if (open && newGame) newGame.applyVote(pick);
		else {
			pickFromVote(pick);
			begin();
		}
	}
	async function show(drop: boolean) {
		Setup ??= (await import('#lib/features/grimoire/NewGame.svelte')).default;
		setNextGame(carryFrom(game, drop));
		open = true;
	}
	// Closed without starting, or the board left with it open: nothing carries into a later
	// game. A game started from the sheet has taken the carry by then.
	$effect(() => {
		if (!open) clearNextGame();
	});
	onDestroy(clearNextGame);
</script>

<ConfirmDialog
	bind:open={asking}
	title={t('modes.newGame.ask')}
	description={t('modes.newGame.askText')}
	danger
	onConfirm={() => show(false)}
/>

<NewGameDialog bind:open title={t('setup.newGame')}>
	{#if open && Setup}<Setup bind:this={newGame} compact onRoomVote={vote} />{/if}
</NewGameDialog>

<LazyDialog
	load={() => import('#lib/features/room/RoomVoteSheet.svelte')}
	bind:open={voting}
	onPlay={play}
/>
