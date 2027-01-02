<script lang="ts">
	import type { Character } from '#lib/core/data/index.ts';
	import {
		BLEED,
		CARD_SIZES,
		pageGrid,
		type CardSize,
		type PrintedCard
	} from '#lib/core/print/print-game.ts';
	import TableCard from '#lib/features/tabletop-simulator/TableCard.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { ExportTo } from './export-to.ts';
	import PrintCard from './PrintCard.svelte';

	/**
	 * What the chosen export makes: a card with its cut and its words' edge, a page to print at
	 * home, or the card of a Tabletop Simulator table. Always one height, so nothing moves.
	 */
	interface Props {
		to: ExportTo;
		cards: readonly PrintedCard[];
		game: string;
		size: CardSize;
		/** In inches. */
		paper: readonly [number, number];
	}
	let { to, cards, game, size, paper }: Props = $props();

	let room = $state({ width: 0, height: 0 });
	/** A card with something to read on it. */
	const shown = $derived<Character | undefined>(
		(cards.find(({ character }) => character.ability) ?? cards[0])?.character
	);
	const card = $derived(CARD_SIZES[size]);
	const grid = $derived(pageGrid(paper, card));
	/** The first page's cards, a file for every copy. */
	const page = $derived(
		cards
			.flatMap(({ character, copies }) => Array.from({ length: copies }, () => character))
			.slice(0, grid.places.length)
	);
	/** In inches: an exported table's card is 18 rem by 25.2, close to three by four. */
	const drawn = $derived(
		to === 'home'
			? paper
			: to === 'table'
				? [3, 4.2]
				: [card.width + 2 * BLEED, card.height + 2 * BLEED]
	);
	const zoom = $derived(
		Math.min(room.width / (drawn[0] * 96), room.height / (drawn[1] * 96)) || 0.1
	);
</script>

<div class="preview" aria-hidden="true" data-testid="print-preview">
	<div class="room" bind:clientWidth={room.width} bind:clientHeight={room.height}>
		<div style:zoom>
			{#if to === 'table'}
				<TableCard character={shown} {game} />
			{:else if to === 'home'}
				<div class="page" style:width="{paper[0]}in" style:height="{paper[1]}in">
					{#each page as character, i (i)}
						<div
							class="place"
							style:left="{grid.places[i].x}in"
							style:top="{grid.places[i].y}in"
							style:width="{card.width}in"
							style:height="{card.height}in"
						>
							<div style:margin="-{BLEED}in"><PrintCard {character} {game} {size} /></div>
						</div>
					{/each}
				</div>
			{:else}
				<PrintCard character={shown} {game} {size} lines />
			{/if}
		</div>
	</div>
	<div class="key" class:none={to === 'table'}>
		<span class="cut">{t('print-export.cut')}</span>
		<span class="safe" class:none={to === 'home'}>{t('print-export.safe')}</span>
	</div>
</div>

<style>
	.preview {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	.room {
		display: grid;
		place-items: center;
		height: 22rem;
		overflow: hidden;
	}
	.page {
		position: relative;
		background: var(--print-paper);
	}
	.place {
		position: absolute;
		overflow: hidden;
		outline: 0.02in solid var(--print-cut);
	}
	.key {
		display: flex;
		justify-content: center;
		gap: var(--space-4);
		font-size: 0.85rem;
	}
	.key span::before {
		content: '';
		display: inline-block;
		width: 1.4em;
		margin-inline-end: 0.5em;
		vertical-align: middle;
		border-top: 2px solid var(--print-cut);
	}
	.key .safe::before {
		border-top: 2px dashed var(--print-safe);
	}
	.none {
		visibility: hidden;
	}
	/* On a phone the preview stays above the choices, so it leaves them room. */
	@media (max-width: 40rem) {
		.room {
			height: 12rem;
		}
	}
</style>
