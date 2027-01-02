<script lang="ts">
	import type { TablePicture } from '#lib/core/tabletop-simulator/table-file.ts';

	/**
	 * A picture from a Tabletop Simulator table, loaded from where its maker put it: the whole of
	 * it, or its square of a sheet of cards, in its own shape.
	 */
	let { picture }: { picture: TablePicture } = $props();
	const square = $derived(picture.square);
	const card = $derived(!!square || picture.use === 'character');
	/** Nothing until it has loaded. */
	let [width, height] = $state([0, 0]);
	/** What the picture, or its square, is wide for its height. */
	const ratio = $derived(
		width && height ? (width * (square?.rows ?? 1)) / (height * (square?.columns ?? 1)) : undefined
	);
</script>

<span class="picture">
	<span class="shape" class:card data-testid="table-picture" style:--ratio={ratio}>
		<img
			src={picture.url}
			alt=""
			loading="lazy"
			decoding="async"
			referrerpolicy="no-referrer"
			draggable="false"
			bind:naturalWidth={width}
			bind:naturalHeight={height}
			style:--columns={square?.columns}
			style:--rows={square?.rows}
			style:--column={square && square.at % square.columns}
			style:--row={square && Math.floor(square.at / square.columns)}
		/>
	</span>
</span>

<style>
	/* Every tile the same shape, so changing what a picture is moves nothing. */
	.picture {
		--tile: 5 / 7;
		display: grid;
		place-items: center;
		aspect-ratio: var(--tile);
	}
	/* As large as fits in the tile; a card's shape until the picture's own is known. */
	.shape {
		--ratio: calc(var(--tile));
		position: relative;
		width: calc(min(1, var(--ratio) / (var(--tile))) * 100%);
		height: calc(min(1, var(--tile) / var(--ratio)) * 100%);
		overflow: hidden;
		border-radius: var(--radius-sm);
	}
	.shape.card {
		background: var(--surface-hover);
	}
	img {
		position: absolute;
		left: calc(var(--column, 0) * -100%);
		top: calc(var(--row, 0) * -100%);
		width: calc(var(--columns, 1) * 100%);
		height: calc(var(--rows, 1) * 100%);
		max-width: none;
	}
</style>
