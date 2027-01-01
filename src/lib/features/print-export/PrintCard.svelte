<script lang="ts">
	import { BLEED, CARD_SIZES, type CardSize } from '#lib/core/print/print-game.ts';
	import type { Character } from '#lib/core/data/index.ts';
	import CharacterToken from '#lib/features/characters/CharacterToken.svelte';
	import { gameTypeTone, typeLabel } from '#lib/features/reference/game-words.svelte.ts';
	import { fitWords } from './fit-words.ts';

	/**
	 * One card of a game as a printer wants it (plan M258), at its real size with what is cut off:
	 * a character's face, or with no character the back of every card, which names the game. It has
	 * no border and no dark edge, as a cut can be an eighth of an inch out
	 * (https://help.thegamecrafter.com/article/32-designer-tips).
	 */
	interface Props {
		character?: Character;
		game: string;
		size: CardSize;
		/** Shows where it is cut and where its words stay inside, in a preview. */
		lines?: boolean;
	}
	let { character, game, size, lines = false }: Props = $props();

	const width = $derived(CARD_SIZES[size].width + 2 * BLEED);
	const height = $derived(CARD_SIZES[size].height + 2 * BLEED);
	/** How much of the card its picture takes: less on a small one, which needs the room for words. */
	const top = $derived(size === 'mini' ? 0.38 : 0.46);
	/** CSS draws an inch as 96 pixels. */
	const icon = $derived(Math.round(Math.min(width * 0.45, height * (top - 0.13)) * 96));
	/** Type sizes, in points, in step with the card's width. */
	const nameSize = $derived(Math.min(18, width * 6.5));
</script>

<div
	class="card"
	class:back={!character}
	style:width="{width}in"
	style:height="{height}in"
	style:--bleed="{BLEED}in"
	style:--top="{top * 100}%"
	style:--type-size="{nameSize / 2}pt"
	data-tone={character && gameTypeTone(character.type)}
	data-testid="print-card"
>
	{#key size}
		{#if character}
			<div class="top"><CharacterToken {character} size={icon} showName={false} /></div>
			<div class="body">
				<!-- eslint-disable-next-line grim/names-as-badges -- the name printed on its own card -->
				<strong {@attach fitWords({ min: 7, max: nameSize })}>{character.name}</strong>
				<span>{typeLabel(character.type)}</span>
				<!-- eslint-disable-next-line grim/character-display -- a printed card: no glossary to open -->
				<p {@attach fitWords({ min: 5, max: 12 })}>{character.ability}</p>
			</div>
		{:else}
			<p class="title" {@attach fitWords({ min: 10, max: 28 })}>{game}</p>
		{/if}
	{/key}
	{#if lines}<i class="cut"></i><i class="safe"></i>{/if}
</div>

<style>
	.card {
		--tone: var(--print-card-other);
		position: relative;
		box-sizing: border-box;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: var(--top) minmax(0, 1fr);
		overflow: hidden;
		background: var(--print-card);
		color: var(--print-card-ink);
		text-align: center;
	}
	.card[data-tone='good'] {
		--tone: var(--print-card-good);
	}
	.card[data-tone='evil'] {
		--tone: var(--print-card-evil);
	}
	.card[data-tone^='team-'] {
		--tone: var(--team);
	}
	.top {
		display: grid;
		place-items: center;
		padding-top: var(--bleed);
		background: radial-gradient(
			circle at 50% 60%,
			color-mix(in srgb, var(--tone) 22%, var(--print-card)) /* colour-ok: a team's tint in print */,
			color-mix(in srgb, var(--tone) 62%, var(--print-card)) /* colour-ok: the same tint */
		);
	}
	.body {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: auto auto minmax(0, 1fr);
		/* Words stay inside the printer's safe line. */
		padding: 0.08in calc(2 * var(--bleed) + 0.04in) calc(2 * var(--bleed) + 0.04in);
	}
	strong {
		max-height: 2.6em;
		overflow: hidden;
		font-family: var(--font-heading);
		line-height: 1.3;
	}
	span {
		font-size: var(--type-size);
		line-height: 1.3;
	}
	p {
		min-height: 0;
		margin: 0.06in 0 0;
		overflow: hidden;
		font-family: var(--font-ability);
		line-height: 1.3;
	}
	.back {
		grid-template-rows: minmax(0, 1fr);
		background: radial-gradient(circle, var(--print-back-middle), var(--print-back));
		color: var(--print-back-ink);
	}
	.title {
		display: grid;
		place-content: center;
		margin: 0;
		padding: calc(2 * var(--bleed) + 0.05in);
		font-family: var(--font-heading);
		line-height: 1.15;
	}
	i {
		position: absolute;
		pointer-events: none;
	}
	.cut {
		inset: var(--bleed);
		border: 2px solid var(--print-cut);
		border-radius: 0.125in;
	}
	.safe {
		inset: calc(2 * var(--bleed));
		border: 2px dashed var(--print-safe);
		border-radius: 0.06in;
	}
</style>
