<script lang="ts">
	import { BLEED, TOKEN_SIZE } from '#lib/core/print/print-game.ts';
	import type { Character } from '#lib/core/data/index.ts';
	import { FALLBACK_ICON_URL, reminderIconUrl } from '#lib/features/characters/icon-url.ts';
	import { iconFallback } from '#lib/ui/token/icon-fallback.ts';
	import { fitWords } from './fit-words.ts';

	/** A reminder token as a printer wants it: a square its round token is cut from. */
	let { character, words }: { character: Character; words: string } = $props();
	const side = `${TOKEN_SIZE.width + 2 * BLEED}in`;
</script>

<div class="token" style:width={side} style:height={side}>
	<img
		src={reminderIconUrl(character, undefined)}
		alt=""
		referrerpolicy="no-referrer"
		{@attach iconFallback(FALLBACK_ICON_URL)}
	/>
	<p {@attach fitWords({ min: 4.5, max: 9 })}>{words}</p>
</div>

<style>
	.token {
		box-sizing: border-box;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: 0.42in minmax(0, 1fr);
		justify-items: center;
		/* Inside the round cut, with a sixteenth of an inch to spare. */
		padding: 0.24in 0.28in 0.26in;
		background: var(--print-card);
		color: var(--print-card-ink);
		text-align: center;
	}
	img {
		width: 0.42in;
		height: 0.42in;
		object-fit: contain;
	}
	p {
		display: grid;
		place-content: center;
		width: 100%;
		min-height: 0;
		margin: 0;
		overflow: hidden;
		font-family: var(--font-ability);
		line-height: 1.1;
	}
</style>
