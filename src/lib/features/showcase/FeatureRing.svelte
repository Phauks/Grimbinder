<script lang="ts">
	/**
	 * The gold ring round the feature being shown (plan M169, Trevor 2026-12-23, picked A),
	 * drawn over the app's frame by the page around it, so the app itself carries none of it.
	 * It follows the feature as the app in the frame moves, scrolls to it as it opens, and is gone
	 * while the feature is off that screen or under a dialog there.
	 */
	interface Props {
		frame: HTMLIFrameElement | undefined;
		/** The feature in the frame's page, as a selector; no ring without one. */
		spot: string | undefined;
		/** The feature shown, so the next one with the same spot is scrolled to again. */
		feature: string;
	}
	let { frame, spot, feature }: Props = $props();

	/** CSS pixels, over the frame: how far the ring stands off, and its tightest corner. */
	const GAP = 4;
	const CORNER = 8;
	/** Milliseconds a new screen is kept on the feature, while it fills in and finds its scroll. */
	const SETTLE = 1000;

	let ring = $state<HTMLElement>();
	let shown = $state(false);

	/** Scrolls what holds `el` in the frame, and nothing outside it, until it is in view. */
	function bringIntoView(el: Element, view: Window): void {
		for (let box = el.parentElement; box; box = box.parentElement) {
			const root = box === box.ownerDocument.scrollingElement;
			if (!root && !/auto|scroll/.test(view.getComputedStyle(box).overflowY)) continue;
			const top = root ? 0 : box.getBoundingClientRect().top;
			const at = el.getBoundingClientRect();
			const low = at.bottom - (top + box.clientHeight);
			// To the middle, clear of a header or a row of buttons pinned over either end.
			if (at.top < top || low > 0)
				box.scrollTop += at.top - top - Math.max((box.clientHeight - at.height) / 2, GAP);
		}
	}

	/** The first match drawn on the frame's screen. */
	const find = (page: Document, selector: string) =>
		[...page.querySelectorAll(selector)].find((el) => {
			const { width, height } = el.getBoundingClientRect();
			return width > 0 && height > 0;
		});

	/** Whether something else, such as a dialog, is drawn over the middle of what shows of it. */
	function covered(el: Element, page: Document, x: number, y: number): boolean {
		const top = page.elementFromPoint(x, y);
		return !top || !(el.contains(top) || top.contains(el));
	}

	$effect(() => {
		const from = frame;
		const selector = spot;
		const mark = ring;
		if (!from || !selector || !mark) return;
		void feature;
		let reached: Element | undefined;
		let settles = 0;
		let next = 0;
		const place = () => {
			next = requestAnimationFrame(place);
			const view = from.contentWindow;
			const page = from.contentDocument;
			const el = page && find(page, selector);
			if (!view || !page || !el) {
				shown = false;
				return;
			}
			if (el !== reached) {
				reached = el;
				settles = performance.now() + SETTLE;
			}
			if (performance.now() < settles) bringIntoView(el, view);
			const at = el.getBoundingClientRect();
			const left = Math.max(at.left, 0);
			const top = Math.max(at.top, 0);
			const right = Math.min(at.right, view.innerWidth);
			const bottom = Math.min(at.bottom, view.innerHeight);
			if (
				right - left < 1 ||
				bottom - top < 1 ||
				covered(el, page, (left + right) / 2, (top + bottom) / 2)
			) {
				shown = false;
				return;
			}
			const outer = from.getBoundingClientRect();
			const origin = (mark.offsetParent ?? mark).getBoundingClientRect();
			const scale = outer.width / view.innerWidth;
			const style = view.getComputedStyle(el);
			const own = parseFloat(style.borderTopLeftRadius) || 0;
			const round = style.borderTopLeftRadius.endsWith('%') ? at.height / 2 : own;
			mark.style.left = `${outer.left - origin.left + left * scale - GAP}px`;
			mark.style.top = `${outer.top - origin.top + top * scale - GAP}px`;
			mark.style.width = `${(right - left) * scale + 2 * GAP}px`;
			mark.style.height = `${(bottom - top) * scale + 2 * GAP}px`;
			mark.style.borderRadius = `${Math.max(round * scale + GAP, CORNER)}px`;
			shown = true;
		};
		place();
		return () => {
			cancelAnimationFrame(next);
			shown = false;
		};
	});
</script>

<span
	class="ring"
	class:shown
	aria-hidden="true"
	data-testid="feature-ring"
	data-shown={shown ? '' : undefined}
	bind:this={ring}
></span>

<style>
	.ring {
		position: absolute;
		visibility: hidden;
		box-sizing: border-box;
		border: 3px solid var(--accent);
		box-shadow:
			0 0 0 3px rgb(0 0 0 / 0.55),
			0 0 18px 6px color-mix(in srgb, var(--accent) 55%, transparent);
		pointer-events: none;
	}
	.ring.shown {
		visibility: visible;
	}
</style>
