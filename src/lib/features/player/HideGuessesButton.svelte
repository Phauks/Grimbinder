<script lang="ts">
	import HideContentsButton from '#lib/ui/primitives/HideContentsButton.svelte';
	import { playerSettings } from './player-settings.svelte.ts';

	/**
	 * Hide guesses: the eye that hides this phone's guesses, notes and reminders on its grim
	 * (Settings has the same switch). In a game it is the toolbar's (Trevor, 2026-12-18, option
	 * A: "Hide guesses moves to the toolbar"); a script page with no game keeps it on the grim.
	 */
</script>

<HideContentsButton
	hidden={playerSettings.current.hideGuesses}
	onchange={(hideGuesses) => playerSettings.update({ hideGuesses })}
	testid="hide-guesses"
/>
