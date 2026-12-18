/**
 * Drag an item of a list to another place in it (first: the faces beside the board, Trevor
 * 2026-12-17: "allow dragging to rearrange players in sidebar view of videos"). Pointer
 * Events, touch first, as the Library's drag to a folder: on a touchscreen a press held still
 * starts the drag, so a swipe still scrolls; a mouse or pen starts it by moving. The list moves
 * as the finger passes over another item (`onmove`), so the drop is where it already shows.
 * Items are the siblings marked `data-reorder-id`; the one dragged is marked
 * `data-reordering`, and the tap that ends a drag is not also a click.
 */

/** How long a touch must stay still to start a drag, and how far a pointer may wander first. */
const HOLD_MS = 350;
const TOUCH_SLOP = 10; // px-ok: pointer distance, not layout
const MOUSE_START = 6; // px-ok: pointer distance, not layout

/** `list` with `id` moved to where `onto` is (before it moving up, after it moving down). */
export function moveOnto(list: readonly string[], id: string, onto: string): string[] {
	const from = list.indexOf(id);
	const to = list.indexOf(onto);
	if (from === -1 || to === -1 || from === to) return [...list];
	const next = list.filter((item) => item !== id);
	next.splice(to, 0, id);
	return next;
}

export interface ReorderOptions {
	/** This item's id, as its siblings' `data-reorder-id`. */
	id: string;
	/** The finger is over `onto`'s item: move this one there. */
	onmove: (id: string, onto: string) => void;
}

export function dragReorder(options: ReorderOptions) {
	return (node: HTMLElement) => {
		let start: { x: number; y: number; id: number; touch: boolean } | undefined;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let dragging = false;

		const stopScroll = (e: TouchEvent) => {
			if (dragging) e.preventDefault();
		};
		const stopMenu = (e: Event) => {
			if (start?.touch || dragging) e.preventDefault();
		};
		const stopNativeDrag = (e: Event) => e.preventDefault();
		const swallowClick = (e: Event) => {
			e.preventDefault();
			e.stopPropagation();
		};

		function over(x: number, y: number) {
			const found = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-reorder-id]');
			if (!found || found === node || found.parentElement !== node.parentElement) return;
			const onto = found.dataset.reorderId;
			if (onto) options.onmove(options.id, onto);
		}

		function begin() {
			if (!start) return;
			dragging = true;
			try {
				node.setPointerCapture(start.id);
			} catch {
				// The pointer is already gone; the drag ends on the next event.
			}
			node.setAttribute('data-reordering', '');
			document.body.classList.add('reordering');
		}

		function finish() {
			clearTimeout(timer);
			timer = undefined;
			if (dragging) {
				node.addEventListener('click', swallowClick, { capture: true, once: true });
				setTimeout(() => node.removeEventListener('click', swallowClick, { capture: true }), 0);
			}
			node.removeAttribute('data-reordering');
			document.body.classList.remove('reordering');
			dragging = false;
			start = undefined;
		}

		function down(e: PointerEvent) {
			if (e.button !== 0 || !e.isPrimary) return;
			start = { x: e.clientX, y: e.clientY, id: e.pointerId, touch: e.pointerType === 'touch' };
			if (start.touch) timer = setTimeout(begin, HOLD_MS);
		}

		function move(e: PointerEvent) {
			if (!start || e.pointerId !== start.id) return;
			if (dragging) {
				over(e.clientX, e.clientY);
				return;
			}
			const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
			if (start.touch) {
				if (moved > TOUCH_SLOP) finish();
			} else if (moved > MOUSE_START) {
				begin();
			}
		}

		function end(e: PointerEvent) {
			if (start && e.pointerId === start.id) finish();
		}

		node.addEventListener('pointerdown', down);
		window.addEventListener('pointermove', move);
		window.addEventListener('pointerup', end);
		window.addEventListener('pointercancel', end);
		node.addEventListener('contextmenu', stopMenu);
		node.addEventListener('touchmove', stopScroll, { passive: false });
		node.addEventListener('dragstart', stopNativeDrag);
		return () => {
			finish();
			node.removeEventListener('pointerdown', down);
			window.removeEventListener('pointermove', move);
			window.removeEventListener('pointerup', end);
			window.removeEventListener('pointercancel', end);
			node.removeEventListener('contextmenu', stopMenu);
			node.removeEventListener('touchmove', stopScroll);
			node.removeEventListener('dragstart', stopNativeDrag);
		};
	};
}
