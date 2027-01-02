<script lang="ts">
	import { SCREEN_LOOK } from '#lib/core/open-table/piece-colours.ts';
	import { sizeOfPiece, type ShownPiece } from '#lib/core/open-table/pieces.ts';
	import type { ScreenBlock } from '#lib/core/open-table/screen-blocks.ts';
	import type { ScreenPart, TableScreen } from '#lib/core/open-table/screens.ts';
	import PieceFace from '../PieceFace.svelte';
	import ScreenView from './ScreenView.svelte';

	/** A game's own screen, or a block of one, as wide as there is room for, to be used. */
	interface Props {
		screen: TableScreen;
		/** Only this much of it. */
		block?: ScreenBlock;
		/** The piece it lies on, which shows under it. */
		piece?: ShownPiece;
		onpress: (part: number, value: string | undefined) => void;
		offline: boolean;
	}
	let { screen, block, piece, onpress, offline }: Props = $props();

	/** CSS pixels one of its own is at most: a small one grows a little, and no more. */
	const MOST = 1.5;
	let wide = $state(0);
	const shown = $derived<{ width: number; height: number; x?: number; y?: number }>(
		block ?? { width: screen.width, height: screen.height }
	);
	const parts = $derived<readonly ScreenPart[]>(block?.parts ?? screen.parts);
	const scale = $derived(Math.min(wide / shown.width, MOST));
	/** Where the piece is under it, in the screen's own pixels from its middle. */
	const under = $derived.by(() => {
		const { at } = screen;
		if (!piece || !at) return undefined;
		const turn = (-at.turn * Math.PI) / 180;
		const from = at.on === undefined ? piece : { x: 0, y: 0 };
		const [x, y] = [(from.x - at.x) / at.unit, (from.y - at.y) / at.unit];
		const size = sizeOfPiece(piece);
		return {
			x: x * Math.cos(turn) - y * Math.sin(turn),
			y: x * Math.sin(turn) + y * Math.cos(turn),
			left: screen.width / 2 - (block?.x ?? 0),
			top: screen.height / 2 - (block?.y ?? 0),
			width: size.width / at.unit,
			height: size.height / at.unit,
			turn: piece.turn * 90 - at.turn
		};
	});
</script>

<div class="room" bind:clientWidth={wide}>
	{#if wide}<div
			class="large"
			style:--p="{scale}px"
			style:background={SCREEN_LOOK.ground}
			data-testid="open-table-large-screen"
		>
			{#if piece && under}<span
					class="under"
					style:--piece-width="calc({under.width} * var(--p))"
					style:height="calc({under.height} * var(--p))"
					style:left="calc({under.left + under.x} * var(--p))"
					style:top="calc({under.top + under.y} * var(--p))"
					style:rotate="{under.turn}deg"><PieceFace {piece} /></span
				>{/if}
			<ScreenView
				{...shown}
				whole={{ width: screen.width, height: screen.height }}
				{parts}
				pixel="{scale}px"
				{onpress}
				{offline}
			/>
		</div>{/if}
</div>

<style>
	.room {
		display: grid;
		justify-items: center;
	}
	.large {
		--reach: var(--tap-target);
		position: relative;
		overflow: hidden;
		border-radius: var(--radius);
	}
	.under {
		position: absolute;
		display: block;
		width: var(--piece-width);
		translate: -50% -50%;
	}
</style>
