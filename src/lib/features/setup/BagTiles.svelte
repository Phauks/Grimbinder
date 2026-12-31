<script lang="ts">
	import type { Snippet } from 'svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import type { SeatId } from '#lib/core/model/index.ts';
	import type { BagSlot } from '#lib/core/rules/setup/bag-plan.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { useLettering } from '#lib/ui/fonts/lettering.svelte.ts';
	import type { TileMark } from './tile-face.ts';
	import { fitTiles, TILE_GAP } from './tile-fit.ts';
	import TileMarkFace from './TileMarkFace.svelte';

	/**
	 * The bag as players see it: face-down tiles in places that never move. They are saloon
	 * chips, as large as the screen has room for, and a drawn one leaves an empty ring (Trevor,
	 * 2026-12-31: "Saloon chips"). Setup's draw and a game mode's deal both use it (Trevor,
	 * 2026-10-18: every mode draws from "the same pick a tile bag"), on a Page with `fill`.
	 */
	interface Props {
		slots: readonly BagSlot[];
		/** Each place's face (tileMarks), in slot order. */
		marks: readonly TileMark[];
		/** "Seat 3 · Ana", for a held tile's label. */
		seatLabel: (seatId: SeatId | undefined) => string;
		onpick: (slot: BagSlot) => void;
		/** A line under the tiles, whose room is kept so nothing moves. */
		below?: Snippet;
	}

	let { slots, marks, seatLabel, onpick, below }: Props = $props();

	const markName = (number: number) => marks[number - 1]?.name ?? String(number);
	// A colour fills the whole token, with ink that reads on it (Trevor, 2026-10-17).
	function colourOf(number: number) {
		const mark = marks[number - 1];
		return mark?.kind === 'colour' ? mark : undefined;
	}

	const lettering = useLettering(() =>
		marks.map((mark) => (mark.kind === 'text' ? mark.text : '')).join('')
	);

	let width = $state(0);
	let height = $state(0);
	/** Sizes in px from rem, so the text size setting counts. */
	const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
	const fit = $derived(
		width && height
			? fitTiles(slots.length, { width, height, least: 5.5 * rem(), most: 13 * rem() })
			: undefined
	);
</script>

<div class="table">
	<div class="room" bind:clientWidth={width} bind:clientHeight={height} {@attach moreGlow}>
		<ol
			class="tiles"
			aria-label={t('setup.draw.bag')}
			style={lettering.style}
			style:--tile="{fit?.size ?? 0}px"
			style:--gap={TILE_GAP}
			style:--columns={fit?.columns}
		>
			{#each slots as s (s.tileId)}
				{@const mark = marks[s.number - 1]}
				<li>
					<button
						type="button"
						class="tile"
						data-state={s.state}
						disabled={s.state === 'drawn'}
						aria-label={s.state === 'held'
							? t('setup.draw.tileHeld', {
									number: markName(s.number),
									seat: seatLabel(s.seatId)
								})
							: s.state === 'drawn'
								? t('setup.draw.tileDrawn', { number: markName(s.number) })
								: t('setup.draw.tile', { number: markName(s.number) })}
						onclick={() => onpick(s)}
					>
						<span
							class="face"
							style:background={s.state === 'drawn' ? undefined : colourOf(s.number)?.colour}
							style:color={s.state === 'drawn' ? undefined : colourOf(s.number)?.ink}
							>{#if mark}<TileMarkFace {mark} />{/if}</span
						>
						{#if s.state === 'held'}<span class="held">{t('setup.draw.held')}</span>{/if}
					</button>
				</li>
			{/each}
		</ol>
	</div>
	{#if below}<div class="below">{@render below()}</div>{/if}
</div>

<style>
	/* The room the page has left, the tiles in its middle; a bag too big for it scrolls. */
	.table {
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		height: 100%;
		min-height: 0;
	}
	.room {
		display: grid;
		align-items: safe center;
		justify-items: center;
		min-height: 0;
		overflow-y: auto;
	}
	.below {
		min-height: 2.5rem;
		text-align: center;
	}
	/* Rows centred, a short last one too. */
	.tiles {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: calc(var(--tile) * var(--gap));
		/* A hair over, so rounding never drops a tile to the next row. */
		width: calc(var(--tile) * (var(--columns, 1) + (var(--columns, 1) - 1) * var(--gap)) + 0.05rem);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* A chip: stripes round its edge, a rim, and the token's own face in the middle. */
	.tile {
		position: relative;
		display: grid;
		place-items: center;
		width: var(--tile);
		height: var(--tile);
		padding: 0;
		border: 0;
		border-radius: 50%;
		background:
			radial-gradient(circle, transparent 66%, var(--chip-shade) 71%),
			repeating-conic-gradient(
				from -11.25deg,
				var(--chip-stripe) 0 22.5deg,
				var(--chip-edge) 0 45deg
			);
		box-shadow:
			0 calc(0.035 * var(--tile)) 0 var(--chip-side),
			0 calc(0.07 * var(--tile)) calc(0.1 * var(--tile)) var(--chip-shade);
		color: var(--on-token);
		cursor: pointer;
		touch-action: manipulation;
	}
	@media (hover: hover) {
		.tile:hover:not(:disabled) {
			filter: brightness(1.1);
		}
	}
	.face {
		position: relative;
		display: grid;
		place-items: center;
		width: 74%;
		height: 74%;
		border-radius: 50%;
		background: var(--token-face);
		box-shadow: 0 0 0 calc(0.014 * var(--tile)) var(--chip-rim);
		font-family: var(--font-heading);
		font-size: calc(0.27 * var(--tile));
		font-weight: var(--font-heading-weight);
		line-height: 1;
	}
	/* A stitched ring inside the rim. */
	.face::before {
		content: '';
		position: absolute;
		inset: 5%;
		border: calc(0.01 * var(--tile)) dashed var(--chip-rim);
		border-radius: 50%;
	}
	.held {
		position: absolute;
		bottom: 18%;
		font-family: var(--font-control);
		font-size: calc(0.1 * var(--tile));
		line-height: 1;
	}
	.tile[data-state='held'] {
		outline: calc(0.03 * var(--tile)) solid var(--accent);
		outline-offset: calc(0.02 * var(--tile));
	}
	/* An empty ring where the chip was. */
	.tile[data-state='drawn'] {
		border: 0.15rem dashed var(--chip-empty);
		background: none;
		box-shadow: none;
		cursor: default;
	}
	.tile[data-state='drawn'] .face::before {
		content: none;
	}
	.tile[data-state='drawn'] .face {
		background: none;
		box-shadow: none;
		color: var(--chip-empty);
	}
</style>
