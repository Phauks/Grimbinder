<script lang="ts">
	import { markedRun, pageText, type Hit } from '#lib/core/rulebooks/page-text.ts';
	import { runStretch } from './run-stretch.ts';
	import type { PageWords } from './messages.ts';
	import type { PdfBox } from './pdf-box.ts';

	/**
	 * One page of an open PDF, as wide as its box. It is drawn when it comes near, and lets go of
	 * its picture once it is far, as a phone has room for only a few. With `label` it is for
	 * reading: its words lie over the picture unseen, to select, to hear read out, and to mark.
	 */
	interface Props {
		pdf: PdfBox;
		number: number;
		/** What it scrolls in. */
		root: HTMLElement | undefined;
		label?: string;
		/** What to mark in it. */
		find?: (text: string) => Hit[];
	}
	let { pdf, number, root, label, find }: Props = $props();

	/** The most dots a picture has; iOS draws nothing in a canvas of more than 16.7 million. */
	const MOST_DOTS = 12_000_000;
	/** A page drawn before waits this long for its box to stop changing size. */
	const SETTLE_MS = 200;

	const size = $derived(pdf.pages[number - 1]);
	let box = $state<HTMLElement>();
	let canvas = $state<HTMLCanvasElement>();
	let width = $state(0);
	let near = $state(false);
	let drawn = $state(false);
	let words = $state.raw<readonly PageWords[]>([]);

	$effect(() => {
		if (!box || !root) return;
		const observer = new IntersectionObserver(
			(entries) => (near = entries.at(-1)!.isIntersecting),
			{
				root,
				rootMargin: '75% 0px'
			}
		);
		observer.observe(box);
		return () => observer.disconnect();
	});

	const dots = $derived(
		Math.round(
			Math.min(width * devicePixelRatio, Math.sqrt((MOST_DOTS * size.width) / size.height))
		)
	);
	let before = false;
	$effect(() => {
		if (!near || !dots || !canvas) return;
		const on = canvas;
		const away = new AbortController();
		const timer = setTimeout(
			async () => {
				const picture = await pdf.draw(number, dots, away.signal);
				if (!picture) return;
				if (away.signal.aborted) return picture.close();
				on.width = picture.width;
				on.height = picture.height;
				on.getContext('bitmaprenderer')?.transferFromImageBitmap(picture);
				drawn = before = true;
			},
			before ? SETTLE_MS : 0
		);
		return () => {
			clearTimeout(timer);
			away.abort();
		};
	});
	$effect(() => {
		if (near || !canvas) return;
		canvas.width = canvas.height = 0;
		drawn = before = false;
	});
	$effect(() => {
		if (!near || label === undefined) return;
		void pdf.words(number).then((read) => (words = read));
	});

	const text = $derived(pageText(words));
	const hits = $derived(find?.(text.text) ?? []);
</script>

<section
	class="page"
	bind:this={box}
	bind:clientWidth={width}
	style:aspect-ratio="{size.width} / {size.height}"
	aria-label={label}
	data-page={number}
	data-drawn={drawn || undefined}
>
	<canvas bind:this={canvas} aria-hidden="true"></canvas>
	{#if label !== undefined && near}
		<div class="words">
			{#each words as run, at (at)}
				<span
					style:left="{run.x * 100}%"
					style:top="{run.y * 100}cqi"
					style:font-size="{run.height * 100}cqi"
					style:transform="rotate({run.turn ?? 0}deg) scaleX({runStretch(run)})"
					>{#each markedRun(run, text.starts[at], hits) as piece, i (i)}{#if piece.hit}<mark
								>{piece.text}</mark
							>{:else}{piece.text}{/if}{/each}</span
				>{#if run.ends}<br />{/if}
			{/each}
		</div>
	{/if}
</section>

<style>
	.page {
		container-type: inline-size;
		position: relative;
		inline-size: 100%;
		overflow: hidden;
		background: white; /* colour-ok: the paper a page is printed on */
	}
	canvas {
		display: block;
		inline-size: 100%;
		block-size: 100%;
	}
	.words {
		position: absolute;
		inset: 0;
		line-height: 1;
		mix-blend-mode: multiply;
		-webkit-user-select: text;
		user-select: text;
	}
	.words span {
		position: absolute;
		color: transparent;
		font-family: var(--font-unseen);
		letter-spacing: 0;
		transform-origin: 0 0;
		white-space: pre;
		cursor: text;
	}
	.words ::selection {
		background: var(--accent-wash);
		color: transparent;
	}
	mark {
		border-radius: var(--radius-sm);
		background: var(--highlighter);
		color: transparent;
	}
</style>
