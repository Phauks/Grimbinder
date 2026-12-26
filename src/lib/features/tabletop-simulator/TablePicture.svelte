<script lang="ts">
	import type { TablePicture } from '#lib/core/tabletop-simulator/table-file.ts';

	/**
	 * A picture from a Tabletop Simulator table, loaded from where its maker put it: the whole of
	 * it, or its square of a sheet of cards, stretched to a card as that game does.
	 */
	let { picture }: { picture: TablePicture } = $props();
	const square = $derived(picture.square);
	const card = $derived(!!square || picture.use === 'character');
</script>

<span class="picture" class:card>
	<img
		src={picture.url}
		alt=""
		loading="lazy"
		decoding="async"
		referrerpolicy="no-referrer"
		draggable="false"
		class:sheet={!!square}
		style:--columns={square?.columns}
		style:--rows={square?.rows}
		style:--column={square && square.at % square.columns}
		style:--row={square && Math.floor(square.at / square.columns)}
	/>
</span>

<style>
	/* Every tile the same shape, so changing what a picture is moves nothing. */
	.picture {
		position: relative;
		display: block;
		aspect-ratio: 5 / 7;
		overflow: hidden;
		border-radius: var(--radius-sm);
	}
	.picture.card {
		background: var(--surface-hover);
	}
	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	img.sheet {
		inset: auto;
		left: calc(var(--column) * -100%);
		top: calc(var(--row) * -100%);
		width: calc(var(--columns) * 100%);
		height: calc(var(--rows) * 100%);
		max-width: none;
		object-fit: fill;
	}
</style>
