<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { lastGame, type LastGame } from './last-game.svelte.ts';

	/**
	 * Takes a game to go back to off this device, asking first: a saved game or a town is deleted,
	 * a room left. The menu's last game and Your games' See all call `ask`.
	 */
	/** The game the open confirmation is about, kept while it closes. */
	let asking = $state.raw<LastGame>();
	let open = $state(false);

	export function ask(game: LastGame): void {
		asking = game;
		open = true;
	}

	const text = $derived(
		asking?.kind === 'storyteller' || asking?.kind === 'table'
			? { title: t('shell.lastGameDeleteTitle'), body: t('shell.lastGameDeleteBody') }
			: asking?.kind === 'room'
				? { title: t('shell.lastGameLeaveTitle'), body: t('shell.lastGameLeaveBody') }
				: { title: t('shell.lastGameDeleteTownTitle'), body: t('shell.lastGameDeleteTownBody') }
	);

	async function remove() {
		const gone = asking;
		if (!gone) return;
		// What removes a game downloads when one is removed: the menu's row is on every screen.
		if (gone.kind === 'storyteller') {
			const { forgetGame } = await import('#lib/features/game/forget-game.ts');
			await forgetGame(gone.gameId);
		} else if (gone.kind === 'room') {
			const { leaveRoom } = await import('#lib/features/room/room-connection.ts');
			await leaveRoom(gone.code);
		} else if (gone.kind === 'table') {
			const { endTablePlay } = await import('#lib/features/history/table-play-links.ts');
			await endTablePlay(gone.play.game);
		} else {
			const { forgetLocalTown } = await import('#lib/features/player/local-town.svelte.ts');
			forgetLocalTown(gone.game.visit.key);
		}
		await lastGame.refresh();
	}
</script>

<ConfirmDialog
	bind:open
	title={text.title}
	danger={asking?.kind !== 'room'}
	onConfirm={() => void remove()}
>
	<p>{text.body}</p>
</ConfirmDialog>
