<script lang="ts" module>
	import type { Character } from '#lib/core/data/index.ts';

	/** A card's face, the back of every card, or a token. */
	export type PrintPiece = { character?: Character; words?: string };
	/** What may come out wrong on paper. */
	export type PrintFault = 'missing' | 'blurry' | 'cut';
	/** A block of the rules, and how it is set. */
	export interface RulesBlock {
		as: 'title' | 'heading' | 'text';
		text: string;
	}
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import type { PdfPage } from '#lib/core/print/image-pdf.ts';
	import { PRINT_DPI, textPages, type CardSize } from '#lib/core/print/print-game.ts';
	import { iconsColoured } from '#lib/features/characters/coloured-icon.svelte.ts';
	import { fetchWithTimeout } from '#lib/ui/fetch.ts';
	import { picturesLoaded, screenshot } from '#lib/ui/screenshot.ts';
	import { textRuns } from '#lib/ui/text-runs.ts';
	import PrintCard from './PrintCard.svelte';
	import PrintToken from './PrintToken.svelte';

	/**
	 * Where a game's cards, tokens and rules are drawn off screen, one at a time, at exactly the
	 * size a printer asks for (plan M258).
	 */
	let { game, size }: { game: string; size: CardSize } = $props();

	/** CSS draws an inch as 96 pixels, and a point as 1/72 of an inch. */
	const PER_INCH = 96;
	const MM = 25.4;
	/** Fewer dots an inch than this look blurry in print. */
	const SHARP = 200;
	const PAGE_MARGIN = 0.75;

	let piece = $state.raw<PrintPiece>();
	let blocks = $state.raw<readonly RulesBlock[]>([]);
	let paper = $state.raw<readonly [number, number]>([8.5, 11]);
	/** Which blocks are on each page; all in one column while they are measured. */
	let pages = $state.raw<number[][]>();
	let root = $state<HTMLElement>();

	async function drawn(): Promise<HTMLElement> {
		await tick();
		await iconsColoured();
		await tick();
		await document.fonts?.ready;
		const element = root?.firstElementChild;
		if (!(element instanceof HTMLElement)) throw new Error('Nothing is drawn');
		await picturesLoaded(element);
		return element;
	}

	/** Whether the page may read a picture, so it can be drawn into another. */
	async function readable(src: string): Promise<boolean> {
		if (new URL(src, location.href).origin === location.origin || /^(data|blob):/.test(src))
			return true;
		return fetchWithTimeout(src, { referrerPolicy: 'no-referrer' }).then(
			({ ok }) => ok,
			() => false
		);
	}

	async function faultOf(element: HTMLElement): Promise<PrintFault | undefined> {
		for (const image of element.querySelectorAll('img')) {
			if (!(await readable(image.currentSrc || image.src))) return 'missing';
			// A drawing has no dots to run out of.
			const drawing = /^data:image\/svg|\.svg(\?|$)/.test(image.src);
			if (!drawing && image.naturalWidth < (image.offsetWidth / PER_INCH) * SHARP) return 'blurry';
		}
		return element.querySelector('[data-words-cut]') ? 'cut' : undefined;
	}

	/** A screenshot of exactly the size printers ask for, on the piece's own paper colour. */
	const shoot = (element: HTMLElement, type: 'image/png' | 'image/jpeg') =>
		screenshot(element, type, {
			scale: PRINT_DPI / PER_INCH,
			exact: true,
			backgroundColor: getComputedStyle(element).backgroundColor
		});

	/** One piece's picture, and what may be wrong with it. */
	export async function picture(wanted: PrintPiece): Promise<{ blob: Blob; fault?: PrintFault }> {
		piece = wanted;
		const element = await drawn();
		const fault = await faultOf(element);
		return { blob: await shoot(element, 'image/png'), fault };
	}

	/** The rules as pages of `onPaper`, in inches. */
	export async function rules(
		text: readonly RulesBlock[],
		onPaper: readonly [number, number]
	): Promise<PdfPage[]> {
		piece = undefined;
		[blocks, paper, pages] = [text, onPaper, undefined];
		const column = await drawn();
		const heights = [...column.querySelectorAll('[data-block]')].map((block, i) => ({
			height: block.getBoundingClientRect().height,
			heading: text[i].as === 'heading'
		}));
		pages = textPages(heights, (onPaper[1] - 2 * PAGE_MARGIN) * PER_INCH);
		await drawn();
		const made: PdfPage[] = [];
		for (const page of root?.querySelectorAll<HTMLElement>('.page') ?? []) {
			const shot = await shoot(page, 'image/jpeg');
			made.push({
				jpeg: new Uint8Array(await shot.arrayBuffer()),
				paperMm: [onPaper[0] * MM, onPaper[1] * MM],
				marginMm: 0,
				text: textRuns(page, MM / PER_INCH)
			});
		}
		blocks = [];
		return made;
	}
</script>

{#snippet block(at: number)}
	<p class={blocks[at].as} data-block>{blocks[at].text}</p>
{/snippet}

<div class="stage" bind:this={root} aria-hidden="true">
	{#if piece}
		{#key piece}
			{#if piece.character && piece.words !== undefined}
				<PrintToken character={piece.character} words={piece.words} />
			{:else}
				<PrintCard character={piece.character} {game} {size} />
			{/if}
		{/key}
	{:else if blocks.length}
		{#each pages ?? [blocks.map((_, i) => i)] as page, n (n)}
			<div
				class="page"
				style:width="{paper[0]}in"
				style:height={pages && `${paper[1]}in`}
				style:padding="{PAGE_MARGIN}in"
			>
				{#each page as at (at)}{@render block(at)}{/each}
			</div>
		{/each}
	{/if}
</div>

<style>
	/* Off screen, but not hidden: a picture of something hidden is blank. */
	.stage {
		--shadow: none;
		position: fixed;
		top: 0;
		left: -300vw;
		display: grid;
		justify-items: start;
		pointer-events: none;
	}
	.page {
		box-sizing: border-box;
		overflow: hidden;
		background: var(--print-paper);
		color: var(--print-ink);
		font-family: var(--font-ability);
	}
	/* Padding, not margins, so the blocks' heights add up to the page's. */
	p {
		margin: 0;
		padding-bottom: 6pt;
		font-size: 11pt;
		line-height: 1.4;
		white-space: pre-line;
		overflow-wrap: anywhere;
	}
	.title,
	.heading {
		font-family: var(--font-heading);
		line-height: 1.2;
	}
	.title {
		padding-bottom: 12pt;
		font-size: 26pt;
	}
	.heading {
		padding-top: 10pt;
		font-size: 16pt;
	}
</style>
