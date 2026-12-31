/** What dragging or nudging a panel's edge changes: a column's width, or a shared one's split. */
export interface Edge {
	/** Which way the edge is dragged. */
	along: 'x' | 'y';
	/** The size now and its limits, in the edge's own unit. */
	size: () => { now: number; least: number; most: number };
	/** That unit in px, negative where dragging right or down makes it smaller. */
	unit: () => number;
	/** One press of an arrow key. */
	step: number;
	/** The size asked for; without one, the usual size. */
	set: (size: number | undefined) => void;
	/** Let go: what was set is to be remembered. */
	done: () => void;
}

/**
 * An edge between a game's panels that can be dragged, or moved with the arrow keys while it has
 * the focus; pressing it twice puts back the usual size (plan M225).
 */
export function resizePanel(edge: () => Edge) {
	return (node: HTMLElement) => {
		let from: { id: number; at: number; size: number; unit: number } | undefined;
		const at = (event: PointerEvent) => (edge().along === 'x' ? event.clientX : event.clientY);
		const listen = new AbortController();
		const on = <K extends keyof HTMLElementEventMap>(
			type: K,
			heard: (event: HTMLElementEventMap[K]) => void
		) => node.addEventListener(type, heard, { signal: listen.signal });

		on('pointerdown', (event) => {
			if (event.button !== 0 || !event.isPrimary) return;
			event.preventDefault();
			node.setPointerCapture(event.pointerId);
			node.dataset.held = '';
			from = { id: event.pointerId, at: at(event), size: edge().size().now, unit: edge().unit() };
		});
		on('pointermove', (event) => {
			if (event.pointerId !== from?.id || at(event) === from.at) return;
			edge().set(from.size + (at(event) - from.at) / from.unit);
		});
		const end = (event: PointerEvent) => {
			if (event.pointerId !== from?.id) return;
			from = undefined;
			delete node.dataset.held;
			edge().done();
		};
		on('pointerup', end);
		on('pointercancel', end);
		on('dblclick', () => {
			edge().set(undefined);
			edge().done();
		});
		on('keydown', (event) => {
			const { along, unit, size, step, set, done } = edge();
			const way = (along === 'x' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']).indexOf(
				event.key
			);
			if (way < 0) return;
			event.preventDefault();
			set(size().now + (way ? step : -step) * Math.sign(unit()));
			done();
		});
		return () => listen.abort();
	};
}
