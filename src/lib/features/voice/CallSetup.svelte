<script lang="ts">
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import type { GameCall } from './game-call.svelte.ts';

	/**
	 * This device's voice and video set-up (CallSetupDialog), mounted once beside the screen and
	 * opened by the call itself before a first call, or by the Call view. Before it comes the
	 * question a call on someone's own computer asks (CallOnHost). Most people open either once,
	 * so a game's screen doesn't load them first (`scripts/check-load-size.ts`). So is the
	 * question to a computer's person when the call is about to move there (RunHere).
	 */
	interface Props {
		gameCall: GameCall;
	}
	let { gameCall }: Props = $props();
	const route = $derived(gameCall.call?.route);
	const asks = $derived(!!route?.asks);
</script>

{#if gameCall.call?.linked && route}
	<LazyDialog
		load={() => import('./CallOnHost.svelte')}
		bind:open={() => gameCall.setupOpen && asks, (open) => (gameCall.setupOpen = open)}
		{route}
		name={route.computer?.by && gameCall.call.names[route.computer.by]}
		code={gameCall.call.code}
		onJoin={() => (gameCall.setupOpen = gameCall.needsSetup)}
	/>
	<LazyDialog
		load={() => import('./CallSetupDialog.svelte')}
		bind:open={() => gameCall.setupOpen && !asks, (open) => (gameCall.setupOpen = open)}
		{gameCall}
	/>
{/if}
{#if gameCall.call}
	<LazyDialog
		load={() => import('./RunHere.svelte')}
		open={gameCall.call.servers.asksMine}
		servers={gameCall.call.servers}
	/>
{/if}
