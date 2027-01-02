<script lang="ts">
	import { pieceInk, SCRIPT_PIECE } from '#lib/core/open-table/piece-colours.ts';
	import { cornersOf, pictureStyle, tableRoomOf } from './piece-look.ts';
	import { roomTablePicturePath } from '#lib/core/sync/room-table.ts';
	import type { ShownPiece } from '#lib/core/open-table/pieces.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ClockFace from './ClockFace.svelte';
	import CounterFace from './CounterFace.svelte';
	import DieFace from './DieFace.svelte';

	/**
	 * A piece of the open table with the side that is up, as wide as its host (`--piece-width`):
	 * its words on its colour, or a card's plain back. A pile shows an edge under it. A die, a
	 * counter and a clock show what they read, and the place of an empty pile its name.
	 */
	interface Props {
		piece: Pick<ShownPiece, 'shape' | 'face' | 'square' | 'use' | 'die' | 'counter' | 'clock'> & {
			count?: number;
		};
		/** A counter's ends can be pressed here to change it (TableSurface hears them). */
		steps?: boolean;
	}
	let { piece, steps = false }: Props = $props();
	const { colour, words, ink, picture } = $derived(piece.face);
	const room = tableRoomOf();
	const bag = $derived(piece.shape === 'bag');

	/** Of the piece's width: how big its words are by shape, and how wide a letter of them is. */
	const SIZE = { card: 0.19, token: 0.19, board: 0.05, bag: 0.16 } as const;
	const ROOM = { card: 0.88, token: 0.74, board: 0.88, bag: 0.88 } as const;
	const shape = $derived(piece.shape in SIZE ? (piece.shape as keyof typeof SIZE) : 'token');
	const LETTER = 0.68;
	/** Small enough that the longest word stays on one line, down to a size still worth reading. */
	const size = $derived.by(() => {
		const longest = Math.max(1, ...(words ?? '').split(/\s+/).map((word) => word.length));
		// A playing card's rank and suit fill it.
		const usual = piece.shape === 'card' && (words?.length ?? 9) < 4 ? 0.38 : SIZE[shape];
		return Math.max(usual / 2, Math.min(usual, ROOM[shape] / (longest * LETTER)));
	});
</script>

{#if piece.use && piece.count === 0}<span class="spot" data-shape={cornersOf(piece)}
		>{t(`open-table.place.${piece.use.as}`)}</span
	>{:else if piece.die}<DieFace die={piece.die} colour={colour ?? SCRIPT_PIECE} />
{:else}<span
		class="face"
		data-shape={cornersOf(piece)}
		data-use={piece.use?.as}
		data-picture={!!picture || undefined}
		style={picture && pictureStyle(picture, roomTablePicturePath(room() ?? '', picture.file))}
		data-pile={(!bag && (piece.count ?? 1) > 1) || undefined}
		data-back={(!colour && !picture) || undefined}
		style:background-color={colour}
		style:color={ink ?? (colour && pieceInk(colour))}
		style:--words={size}
		>{#if bag}<span class="bag"><Icon name="bag" /></span>{/if}{#if piece.clock}<ClockFace
				clock={piece.clock}
				{words}
			/>{:else if piece.counter !== undefined}<CounterFace
				value={piece.counter}
				{words}
				{steps}
			/>{:else if words && !picture}<span class="words">{words}</span>{/if}</span
	>{/if}

<style>
	.face {
		box-sizing: border-box;
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		overflow: hidden;
		padding: calc(var(--piece-width) * 0.06);
		border-radius: calc(var(--piece-width) * 0.08);
		box-shadow: var(--piece-shadow);
		font-size: calc(var(--piece-width) * var(--words));
		font-weight: 600;
		line-height: 1.15;
		text-align: center;
	}
	[data-shape='token'] {
		border-radius: 50%;
		padding: calc(var(--piece-width) * 0.1);
	}
	[data-shape='board'] {
		place-items: start center;
		border-radius: calc(var(--piece-width) * 0.02);
	}
	[data-shape='bag'] {
		place-content: center;
		border-radius: calc(var(--piece-width) * 0.3);
	}
	[data-shape='counter'],
	[data-shape='clock'] {
		padding: 0;
		border-radius: calc(var(--piece-width) * 0.06);
	}
	.bag {
		font-size: calc(var(--piece-width) * 0.5);
		line-height: 1;
	}
	/* A cut-out picture keeps its own edge. */
	[data-picture]:not([data-shape='card']) {
		background-color: transparent;
		box-shadow: none;
		filter: drop-shadow(
			0 calc(var(--piece-width) * 0.02) calc(var(--piece-width) * 0.03) var(--shadow)
		);
	}
	/* A card's back: the app's own pattern, the same for every card. */
	[data-back] {
		background: var(--piece-back);
	}
	[data-pile] {
		box-shadow: var(--piece-pile-shadow);
	}
	/* Where a pile goes that has nothing in it now. */
	.spot {
		box-sizing: border-box;
		display: grid;
		place-items: center;
		height: 100%;
		border: calc(0.15 * var(--u)) dashed var(--border);
		border-radius: calc(var(--piece-width) * 0.08);
		color: var(--on-surface-muted);
		font-size: calc(var(--piece-width) * 0.19);
	}
	/* Cards out of the game are there to look at, and not in play. */
	.face[data-use='removed'] {
		filter: grayscale(0.85) brightness(0.6);
	}
	.words {
		max-width: 100%;
		overflow-wrap: anywhere;
	}
</style>
