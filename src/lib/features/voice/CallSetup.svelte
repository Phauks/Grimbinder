<script lang="ts">
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import type { GameCall } from './game-call.svelte.ts';

	/**
	 * This device's voice and video set-up (CallSetupDialog), mounted once beside the screen and
	 * opened by the call itself before a first call, or by the Call view. Most people open it once,
	 * so a game's screen doesn't load it first (`scripts/check-load-size.ts`).
	 */
	interface Props {
		gameCall: GameCall;
	}
	let { gameCall }: Props = $props();
</script>

{#if gameCall.call?.on}<LazyDialog
		load={() => import('./CallSetupDialog.svelte')}
		bind:open={gameCall.setupOpen}
		{gameCall}
	/>{/if}
