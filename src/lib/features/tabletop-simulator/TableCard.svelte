<script lang="ts">
	import type { Character } from '#lib/core/data/index.ts';
	import CharacterToken from '#lib/features/characters/CharacterToken.svelte';
	import { gameTypeTone, typeLabel } from '#lib/features/reference/game-words.svelte.ts';
	import { largestFit } from '#lib/ui/largest-fit.ts';

	/**
	 * One card of an exported table, drawn to be pictured (`screenshot.ts`): a character's face,
	 * or with no character the back of every card, which names the game.
	 */
	let { character, game }: { character?: Character; game: string } = $props();

	/** The words shrink until the longest ability fits its card. */
	function fitWords(box: HTMLElement) {
		const apply = (scale: number) => (box.style.fontSize = `${scale}rem`);
		apply(
			largestFit(
				(scale) => {
					apply(scale);
					return box.scrollHeight <= box.clientHeight && box.scrollWidth <= box.clientWidth;
				},
				{ min: 0.5, max: character ? 1.15 : 2.2 }
			)
		);
	}
</script>

<div
	class="card"
	class:back={!character}
	data-tone={character && gameTypeTone(character.type)}
	data-testid="table-card"
>
	{#if character}
		<CharacterToken {character} size={150} showName={false} />
		<!-- eslint-disable-next-line grim/names-as-badges -- the name printed on its own card -->
		<strong class="name">{character.name}</strong>
		<span class="type">{typeLabel(character.type)}</span>
		<!-- eslint-disable-next-line grim/character-display -- a printed card, pictured: no glossary to open -->
		<p class="words" {@attach fitWords}>{character.ability}</p>
	{:else}
		<p class="words title" {@attach fitWords}>{game}</p>
	{/if}
</div>

<style>
	/* A playing card's shape, 2.5 by 3.5 inches: Tabletop Simulator stretches a picture to it. */
	.card {
		--edge: var(--heading);
		box-sizing: border-box;
		width: 18rem;
		aspect-ratio: 5 / 7;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: auto auto auto minmax(0, 1fr);
		justify-items: center;
		padding: 1.1rem 1rem 1rem;
		border: 0.4rem solid var(--edge);
		background: var(--surface);
		color: var(--on-surface);
		text-align: center;
	}
	.card[data-tone='good'] {
		--edge: var(--good);
	}
	.card[data-tone='evil'] {
		--edge: var(--evil);
	}
	.card[data-tone^='team-'] {
		--edge: var(--team);
	}
	.name {
		margin-top: 0.5rem;
		font-family: var(--font-heading);
		font-size: 1.5rem;
		line-height: 1.15;
	}
	.type {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	.words {
		align-self: stretch;
		width: 100%;
		min-height: 0;
		margin: 0.6rem 0 0;
		overflow: hidden;
		font-family: var(--font-ability);
		line-height: calc(1.35 * var(--line-spacing));
	}
	.back {
		grid-template-rows: minmax(0, 1fr);
	}
	.title {
		display: grid;
		place-content: center;
		margin: 0;
		color: var(--heading);
		font-family: var(--font-heading);
		line-height: calc(1.2 * var(--line-spacing));
	}
</style>
