<script lang="ts">
	import { flushSync } from 'svelte';
	import { findWords } from '#lib/core/rulebooks/page-text.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import type { PdfBox } from '#lib/ui/pdf/pdf-box.ts';
	import PdfPage from '#lib/ui/pdf/PdfPage.svelte';
	import type { OpenBook } from './rule-shelf.svelte.ts';
	import { MOST_ZOOM, LEAST_ZOOM } from './zoom.ts';

	/**
	 * A rulebook's pages one under another, to scroll through. Where someone is in it stays put
	 * while the box gets wider or is closed and opened again. Two fingers, or Ctrl and the
	 * wheel, zoom the pages and not the app.
	 */
	interface Props {
		book: OpenBook;
		pdf: PdfBox;
		name: string;
		/** Words that were searched for, to mark. */
		query: string;
	}
	let { book, pdf, name, query }: Props = $props();

	let box = $state<HTMLElement>();
	let sheet = $state<HTMLElement>();
	const pageAt = (at: number) => sheet?.children[at - 1] as HTMLElement | undefined;
	/** Where it was scrolled to from here, which isn't someone scrolling. */
	let put = -1;
	/** Which part of a zoomed page's width is in the middle. */
	let across = 0.5;

	/** Scrolls to where the book says it is. */
	function keep() {
		const page = pageAt(book.place.page);
		if (!box || !page || !box.clientHeight) return;
		box.scrollTop = page.offsetTop + book.place.part * page.offsetHeight;
		box.scrollLeft = across * box.scrollWidth - box.clientWidth / 2;
		put = box.scrollTop;
	}
	$effect(() => {
		void book.place;
		keep();
	});
	$effect(() => {
		if (!sheet || !box) return;
		// The box too: the pages are laid out in it only once it has a height.
		const sizes = new ResizeObserver(keep);
		sizes.observe(sheet);
		sizes.observe(box);
		return () => sizes.disconnect();
	});

	/** The page most of the way up the box is the one being read. */
	const READING = 0.35;
	function scrolled() {
		if (!box || !sheet || !box.clientHeight) return;
		across = (box.scrollLeft + box.clientWidth / 2) / box.scrollWidth;
		if (Math.abs(box.scrollTop - put) < 2) return;
		put = -1;
		const pages = [...sheet.children] as HTMLElement[];
		const under = (y: number) => {
			const next = pages.findIndex((page) => page.offsetTop + page.offsetHeight > y);
			return next < 0 ? pages.length : next + 1;
		};
		const top = under(box.scrollTop);
		const first = pageAt(top)!;
		const part = Math.max(0, (box.scrollTop - first.offsetTop) / first.offsetHeight);
		put = box.scrollTop;
		book.page = under(box.scrollTop + READING * box.clientHeight);
		book.place = { page: top, part };
	}

	/** Zooms to `zoom`, what is at this point of the box staying there. */
	function zoomTo(zoom: number, x: number, y: number) {
		if (!box) return;
		const to = Math.min(MOST_ZOOM, Math.max(LEAST_ZOOM, zoom));
		const fromLeft = (box.scrollLeft + x) / box.scrollWidth;
		const fromTop = (box.scrollTop + y) / box.scrollHeight;
		flushSync(() => (book.zoom = to));
		box.scrollLeft = fromLeft * box.scrollWidth - x;
		box.scrollTop = fromTop * box.scrollHeight - y;
		put = -1;
		scrolled();
	}
	const WHEEL = 0.0025;

	function gestures(element: HTMLElement) {
		let pinch: { zoom: number; spread: number } | undefined;
		const spread = ({ touches: [a, b] }: TouchEvent) =>
			Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
		function wheel(event: WheelEvent) {
			if (!event.ctrlKey && !event.metaKey) return;
			event.preventDefault();
			const { left, top } = element.getBoundingClientRect();
			zoomTo(
				book.zoom * Math.exp(-event.deltaY * WHEEL),
				event.clientX - left,
				event.clientY - top
			);
		}
		function start(event: TouchEvent) {
			pinch = event.touches.length === 2 ? { zoom: book.zoom, spread: spread(event) } : undefined;
			if (pinch) event.preventDefault();
		}
		function move(event: TouchEvent) {
			if (!pinch || event.touches.length !== 2) return;
			event.preventDefault();
			const { left, top } = element.getBoundingClientRect();
			const [a, b] = event.touches;
			zoomTo(
				(pinch.zoom * spread(event)) / (pinch.spread || 1),
				(a.clientX + b.clientX) / 2 - left,
				(a.clientY + b.clientY) / 2 - top
			);
		}
		const off = new AbortController();
		const own = { passive: false, signal: off.signal };
		element.addEventListener('wheel', wheel, own);
		element.addEventListener('touchstart', start, own);
		element.addEventListener('touchmove', move, own);
		return () => off.abort();
	}
</script>

<!-- A box that scrolls can be reached by the keyboard. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
	class="pages"
	bind:this={box}
	role="region"
	aria-label={name}
	tabindex="0"
	onscroll={scrolled}
	{@attach gestures}
	{@attach moreGlow}
	data-testid="rulebook-pages"
>
	<div class="sheet" bind:this={sheet} style:inline-size="{book.zoom * 100}%">
		{#each pdf.pages, at (at)}
			<PdfPage
				{pdf}
				number={at + 1}
				root={box}
				label={t('rulebooks.pageNumber', { page: at + 1 })}
				find={(text) => findWords(text, query)}
			/>
		{/each}
	</div>
</div>

<style>
	.pages {
		flex: 1;
		min-block-size: 0;
		overflow: auto;
		padding-inline: var(--space-2);
		overscroll-behavior: contain;
		scrollbar-gutter: stable;
	}
	.sheet {
		display: grid;
		position: relative;
		gap: var(--space-2);
		margin-inline: auto;
	}
</style>
