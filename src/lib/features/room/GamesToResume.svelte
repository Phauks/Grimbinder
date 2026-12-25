<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import SavedGamesSection from '#lib/features/game/SavedGamesSection.svelte';
	import PlayersOnlyGames from '#lib/features/player/PlayersOnlyGames.svelte';
	import ComingUp from '#lib/features/schedule/ComingUp.svelte';
	import YourGames from './YourGames.svelte';

	/**
	 * Beside Join game's code form: joining and resuming on one page, games played above games
	 * hosted (Trevor, 2026-10-28).
	 */
	interface Props {
		/** A room was pressed that this device plays in. */
		onOpen: (code: string) => void;
	}
	let { onOpen }: Props = $props();
</script>

<!-- Games scheduled ahead that this account posted, hosts or goes to (plan M117). -->
<ComingUp list="mine" />
<YourGames
	onOpen={(code, town) => (town ? void goto(resolve('/town/[code]', { code })) : onOpen(code))}
/>
<!-- Towns kept with no Storyteller (plan M55), between the two. -->
<PlayersOnlyGames />
<SavedGamesSection />
