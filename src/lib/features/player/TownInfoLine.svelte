<script lang="ts">
	import type { ScriptMeta } from '#lib/core/data/index.ts';
	import AdminWatching from '#lib/features/grimoire/AdminWatching.svelte';
	import InfoLine from '#lib/features/grimoire/InfoLine.svelte';
	import { CornerText } from '#lib/features/grimoire/corner-text.svelte.ts';
	import type { PlayerGrimTown } from './player-grim-town.ts';

	/**
	 * The game's info along Public Town's foot, the same line the Storyteller's board has under its
	 * bank (Trevor, 2026-12-31: "how we show info differently on board now, ie, game info"). Only
	 * words: nothing on a display can be pressed.
	 */
	interface Props {
		meta?: ScriptMeta;
		town?: PlayerGrimTown;
		/** The room the line takes at the town's foot, in px, which the seats keep clear of. */
		height?: number;
	}
	let { meta, town, height = $bindable(0) }: Props = $props();

	const text = new CornerText(() => ({
		meta,
		storytellerName: town?.storytellerName,
		corner: town?.corner,
		roomCode: town?.roomCode
	}));
</script>

<!-- An admin watching is said over the line, not on it. -->
<div class="over" style:--foot-room="{height}px"><AdminWatching roomCode={town?.roomCode} /></div>
<div class="foot" bind:clientHeight={height}>
	<InfoLine {text} />
</div>

<style>
	.over {
		display: contents;
	}
	.foot {
		position: absolute;
		inset: auto 0 0;
		z-index: var(--z-above);
		/* Clear of the camera and corners when the town fills the screen (FullScreenStage). */
		padding: 0 var(--edge-right, 0rem) var(--edge-bottom, 0rem) var(--edge-left, 0rem);
		pointer-events: none;
	}
</style>
