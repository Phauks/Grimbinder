/**
 * Drags a panel's name to a new place (PanelMover), with a mouse, a pen or a finger. Nothing
 * scrolls under it, so a finger starts at once rather than after a hold, as `dragReorder` needs.
 * The press that ends a drag is not also a click, which would open the name's menu.
 */
const START = 6; // px-ok: pointer distance, not layout

interface PanelDrag {
	onmove: (x: number, y: number) => void;
	/** Let go; `dropped` is false when the browser took the pointer away. */
	onend: (dropped: boolean) => void;
}

export function dragPanel({ onmove, onend }: PanelDrag) {
	return (node: HTMLElement) => {
		let from: { x: number; y: number; id: number } | undefined;
		let dragging = false;
		const swallowClick = (event: Event) => {
			event.preventDefault();
			event.stopPropagation();
		};
		function down(event: PointerEvent) {
			if (event.button !== 0 || !event.isPrimary) return;
			from = { x: event.clientX, y: event.clientY, id: event.pointerId };
		}
		function move(event: PointerEvent) {
			if (!from || event.pointerId !== from.id) return;
			if (!dragging) {
				if (Math.hypot(event.clientX - from.x, event.clientY - from.y) < START) return;
				dragging = true;
			}
			onmove(event.clientX, event.clientY);
		}
		function end(event: PointerEvent) {
			if (!from || event.pointerId !== from.id) return;
			from = undefined;
			if (!dragging) return;
			dragging = false;
			node.addEventListener('click', swallowClick, { capture: true, once: true });
			setTimeout(() => node.removeEventListener('click', swallowClick, { capture: true }), 0);
			onend(event.type === 'pointerup');
		}
		const stop = (event: Event) => event.preventDefault();
		node.addEventListener('pointerdown', down);
		node.addEventListener('dragstart', stop);
		window.addEventListener('pointermove', move);
		window.addEventListener('pointerup', end);
		window.addEventListener('pointercancel', end);
		return () => {
			node.removeEventListener('pointerdown', down);
			node.removeEventListener('dragstart', stop);
			window.removeEventListener('pointermove', move);
			window.removeEventListener('pointerup', end);
			window.removeEventListener('pointercancel', end);
		};
	};
}
