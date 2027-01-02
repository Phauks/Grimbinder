<script lang="ts">
	import type { ComponentProps, Snippet } from 'svelte';
	import type { ScriptMeta } from '#lib/core/data/index.ts';
	import AdminWatching from '#lib/features/grimoire/AdminWatching.svelte';
	import InfoLine from '#lib/features/grimoire/InfoLine.svelte';
	import { CornerText } from '#lib/features/grimoire/corner-text.svelte.ts';
	import TownGameInfo from '#lib/features/modes/TownGameInfo.svelte';
	import type { PlayerGrimTown } from './player-grim-town.ts';

	/**
	 * The game's info along the foot of a player's grim, under the reminder tray, and of Public
	 * Town (Trevor, 2026-12-31: "how we show info differently on board now, ie, game info"): the
	 * same line the Storyteller's board has under its bank. The script's name opens Game info; on
	 * a display nothing can be pressed.
	 */
	interface Props {
		meta?: ScriptMeta;
		table?: Pick<PlayerGrimTown, 'storytellerName' | 'storyteller' | 'corner'>;
		/** The room whose join code it shows. */
		roomCode?: string;
		/** Which town this is, from 0, in a game with several. */
		town?: number;
		/** What else Game info tells of; a display opens none. */
		info?: Pick<ComponentProps<typeof TownGameInfo>, 'roomCode' | 'seats'>;
		/** The room the line takes at the town's foot, in px, which the seats keep clear of. */
		height?: number;
	}
	let { meta, table, roomCode, town, info, height = $bindable(0) }: Props = $props();

	const text = new CornerText(() => ({
		meta,
		storytellerName: table?.storytellerName,
		corner: table?.corner,
		roomCode,
		town
	}));
</script>

<!-- An admin watching is said over the line, and a player's tray, not on them. -->
<div class="over" style:--foot-room={info ? undefined : `${height}px`}>
	<AdminWatching {roomCode} />
</div>
<div class="foot" bind:clientHeight={height}>
	<InfoLine {text} opens={info && meta ? opens : undefined} />
</div>

{#snippet opens(name: Snippet)}<TownGameInfo
		meta={meta!}
		storytellerName={table?.storytellerName?.trim()}
		storyteller={table?.storyteller}
		corner={table?.corner}
		{...info!}>{@render name()}</TownGameInfo
	>{/snippet}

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
