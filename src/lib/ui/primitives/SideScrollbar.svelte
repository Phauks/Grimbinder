<script lang="ts">
	import {
		dragged,
		furthest,
		keyed,
		pressed,
		thumb,
		type SideScroll
	} from '#lib/ui/side-scroll.ts';
	import { usingMouse } from '#lib/ui/using-mouse.svelte.ts';

	/**
	 * A scroll bar for a row that scrolls sideways, shown only while a mouse is in use (Trevor,
	 * 2026-12-23: "If no touch, should add scrollbars on items that need left right nav"): a
	 * finger swipes the row, but a mouse had nothing to pull. Drawn here rather than by the
	 * browser, whose own bar takes room from the row on Windows and hides itself on a Mac. It
	 * lies over its place, so nothing moves as it comes and goes: put it beside the row, in the
	 * same positioned box, with `--bar-bottom` for how far its foot sits from the box's.
	 */
	interface Props {
		/** The row it scrolls. */
		row: HTMLElement | undefined;
		/** The row's own name, read out. */
		label: string;
	}

	let { row, label }: Props = $props();

	const uid = $props.id();
	/** The row's scroll as last measured, and where the row sits in the box they share. */
	let now = $state<SideScroll>({ at: 0, room: 0, all: 0 });
	let left = $state(0);
	const end = $derived(furthest(now));
	const place = $derived(thumb(now));
	const shown = $derived(usingMouse() && end > 0);

	$effect(() => {
		const box = row;
		if (!box) return;
		if (!box.id) box.id = `side-scroll-${uid}`;
		const measure = () => {
			now = { at: box.scrollLeft, room: box.clientWidth, all: box.scrollWidth };
			left = box.offsetLeft;
		};
		const resized = new ResizeObserver(measure);
		const watch = () => {
			resized.disconnect();
			resized.observe(box);
			for (const child of box.children) resized.observe(child);
			measure();
		};
		const changed = new MutationObserver(watch);
		changed.observe(box, { childList: true });
		box.addEventListener('scroll', measure, { passive: true });
		watch();
		return () => {
			resized.disconnect();
			changed.disconnect();
			box.removeEventListener('scroll', measure);
		};
	});

	function go(to: number) {
		if (row) row.scrollLeft = to;
	}

	let bar = $state<HTMLElement>();
	const share = (x: number) => {
		const box = bar?.getBoundingClientRect();
		return box?.width ? (x - box.left) / box.width : 0;
	};
	/** While the thumb is pulled: where on the bar it was taken, and the row's scroll then. */
	let held = $state<{ from: number; row: SideScroll }>();

	function onpointerdown(event: PointerEvent) {
		if (event.button !== 0) return;
		const at = share(event.clientX);
		if (at < place.start || at > place.start + place.width) return go(pressed(now, at));
		held = { from: at, row: now };
		bar?.setPointerCapture(event.pointerId);
	}
	function onpointermove(event: PointerEvent) {
		if (held) go(dragged(held.row, share(event.clientX) - held.from));
	}
	const release = () => (held = undefined);

	function onkeydown(event: KeyboardEvent) {
		if (event.altKey || event.ctrlKey || event.metaKey) return;
		const to = keyed(now, event.key);
		if (to === undefined) return;
		event.preventDefault();
		go(to);
	}
</script>

{#if shown && row}
	<!-- A press leaves the keyboard's focus where it is, as a browser's own bar does: a name
	     being typed over its suggestions is not saved half-typed. -->
	<div
		class="bar"
		class:held
		bind:this={bar}
		role="scrollbar"
		tabindex="0"
		aria-label={label}
		aria-controls={row.id}
		aria-orientation="horizontal"
		aria-valuemin={0}
		aria-valuemax={100}
		aria-valuenow={Math.round((now.at / end) * 100)}
		data-testid="side-scrollbar"
		style:left="{left}px"
		style:width="calc({now.room}px - 2 * var(--space-2))"
		{onpointerdown}
		{onpointermove}
		onpointerup={release}
		onpointercancel={release}
		onlostpointercapture={release}
		onmousedown={(event) => event.preventDefault()}
		{onkeydown}
	>
		<span class="thumb" style:left="{place.start * 100}%" style:width="{place.width * 100}%"></span>
	</div>
{/if}

<style>
	/* Taller than what it draws, so the thumb is easy to catch. */
	.bar {
		position: absolute;
		bottom: var(--bar-bottom, 0);
		z-index: var(--z-above-2);
		height: calc(0.75 * var(--u));
		/* Clear of the box's rounded corners. */
		margin-inline: var(--space-2);
		border-radius: var(--radius-full);
		outline-offset: 0;
		touch-action: none;
	}
	.bar::before,
	.thumb {
		content: '';
		position: absolute;
		top: 50%;
		height: calc(0.3 * var(--u));
		border-radius: var(--radius-full);
		translate: 0 -50%;
	}
	.bar::before {
		inset-inline: 0;
		background: var(--border);
	}
	.thumb {
		background: var(--on-surface-muted);
	}
	.bar:hover .thumb,
	.bar.held .thumb {
		height: calc(0.45 * var(--u));
		background: var(--on-surface);
	}
</style>
