<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import YourGames from '#lib/features/game/YourGames.svelte';
	import FindGames from '#lib/features/public-games/FindGames.svelte';

	/**
	 * Join game under its room code (plan M273; Trevor, 2027-01-02, of the Private and Public tabs
	 * it had: "can we just make it one page", and he picked "A: Code, your games, one list"): the
	 * games to go back to, then every game to join.
	 */
	let { onJoin }: { onJoin: (code: string) => void } = $props();

	const wide = new MediaQuery('min-width: 62rem', true);
</script>

<YourGames rows={wide.current ? 3 : 2} across />
<FindGames {onJoin} />
