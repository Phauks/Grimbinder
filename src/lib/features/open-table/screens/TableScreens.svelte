<script lang="ts">
	import { blockName, largeBlocks } from '#lib/core/open-table/screen-blocks.ts';
	import {
		loneControl,
		pressId,
		screenTitle,
		type TableScreen
	} from '#lib/core/open-table/screens.ts';
	import type { ShownPiece } from '#lib/core/open-table/pieces.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ScreenView from './ScreenView.svelte';

	/**
	 * A game's own screens that lie on the table (Trevor, 2027-01-01, picked "B. In the panel"):
	 * each a picture of the screen, with its piece or by itself. Pressing one opens it large beside
	 * the table, where every part is big enough to press; one with a single button is that button.
	 * One made of menus far apart is each of those.
	 * The table hears the press (TableSurface).
	 */
	interface Props {
		screens: readonly TableScreen[];
		pieces: ReadonlyMap<string, ShownPiece>;
		/** Where a piece is drawn now, which is not where it lies while someone holds it. */
		placeOf: (piece: ShownPiece) => { x: number; y: number };
		offline: boolean;
	}
	let { screens, pieces, placeOf, offline }: Props = $props();

	const shown = $derived(
		screens.flatMap((screen) => {
			const { at } = screen;
			const piece = at?.on === undefined ? undefined : pieces.get(at.on);
			// Its piece is on its way here, or in a hand.
			if (!at || (at.on !== undefined && !piece)) return [];
			const from = piece ? placeOf(piece) : { x: 0, y: 0 };
			const turn = (at.turn * Math.PI) / 180;
			return largeBlocks(screen).map((block) => {
				const shown = { parts: screen.parts, ...block };
				const only = offline ? undefined : loneControl(shown);
				const lone = only && { part: only.id, press: pressId(screen.id, only.id) };
				const [dx, dy] = block
					? [
							(block.x + (block.width - screen.width) / 2) * at.unit,
							(block.y + (block.height - screen.height) / 2) * at.unit
						]
					: [0, 0];
				return {
					...{ screen, block, at, lone, name: blockName(screen, block) },
					title: screenTitle(shown),
					x: from.x + at.x + dx * Math.cos(turn) - dy * Math.sin(turn),
					y: from.y + at.y + dx * Math.sin(turn) + dy * Math.cos(turn)
				};
			});
		})
	);
</script>

{#each shown as { screen, block, at, lone, name, title, x, y } (name)}
	{@const alone = at.on === undefined}
	<svelte:element
		this={alone ? 'button' : 'span'}
		type={alone ? 'button' : undefined}
		role={alone ? 'button' : undefined}
		class="on-table"
		data-piece={at.on}
		data-script={alone ? (lone?.press ?? name) : undefined}
		aria-hidden={!alone || undefined}
		aria-label={alone ? (title ?? t('open-table.screen')) : undefined}
		style:left="calc({x} * var(--unit))"
		style:top="calc({y} * var(--unit))"
		style:rotate="{at.turn}deg"
		data-testid="open-table-screen"
	>
		<ScreenView
			{...block ?? screen}
			whole={{ width: screen.width, height: screen.height }}
			pixel="calc({at.unit} * var(--unit))"
			{lone}
		/>
	</svelte:element>
{/each}

<style>
	.on-table {
		position: absolute;
		display: block;
		min-width: 0;
		min-height: 0;
		translate: -50% -50%;
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		/* Only what shows of it can be pressed, never the empty room between. */
		pointer-events: none;
	}
</style>
