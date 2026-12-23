<script lang="ts">
	import { goto } from '$app/navigation';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import type { TableGame } from './table-games.ts';

	/**
	 * New game's Create for a game played on its own screen, with nothing else to choose (Trevor,
	 * 2026-12-18: "The point on the new game screen is to select what game to play, not the
	 * details yet"): any game of it left in play is cleared, and its screen opens on its setup.
	 */
	interface Props {
		game: TableGame;
		/** New game's Keep seats: off, its setup starts with no players. */
		keepSeats: boolean;
		/** Chosen in the Room with people in it: each plays on their own device. */
		ownDevices?: boolean;
		/** Just before it opens, for New game to keep what its Back returns to. */
		onstart: () => void;
	}

	let { game, keepSeats, ownDevices = false, onstart }: Props = $props();

	async function create() {
		await game.clear?.();
		if (!keepSeats) (await game.seats?.())?.forgetPlayers();
		if (ownDevices) await game.onOwnDevices?.();
		onstart();
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- screen() resolves it
		await goto(game.screen());
	}
</script>

<Button
	variant="accent"
	icon="grimoire"
	onclick={() => void create()}
	data-testid="table-game-create">{t('modes.start')}</Button
>
