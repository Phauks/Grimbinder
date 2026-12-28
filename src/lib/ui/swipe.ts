import type { Attachment } from 'svelte/attachments';

/** How far a finger travels sideways before it counts as a swipe, in screen pixels. */
const DISTANCE = 40;

/**
 * A finger or pen swiped sideways across an element: 1 goes on (to the left), -1 goes back. A
 * mouse has arrows. The element's own style needs `touch-action: pan-y`, so the page still
 * scrolls under an up or down drag.
 */
export function swipe(onSwipe: (by: -1 | 1) => void): Attachment<HTMLElement> {
	return (node) => {
		let start: { id: number; x: number; y: number } | undefined;
		let swiped = false;
		const down = (e: PointerEvent) => {
			swiped = false;
			start =
				e.pointerType === 'mouse' ? undefined : { id: e.pointerId, x: e.clientX, y: e.clientY };
		};
		const up = (e: PointerEvent) => {
			if (start?.id !== e.pointerId) return;
			const across = e.clientX - start.x;
			const along = e.clientY - start.y;
			start = undefined;
			if (Math.abs(across) < DISTANCE || Math.abs(across) < Math.abs(along)) return;
			swiped = true;
			onSwipe(across < 0 ? 1 : -1);
		};
		const cancel = () => (start = undefined);
		/** The click some browsers send after a swipe opens nothing. */
		const click = (e: MouseEvent) => {
			if (!swiped) return;
			swiped = false;
			e.preventDefault();
			e.stopPropagation();
		};
		node.addEventListener('pointerdown', down);
		node.addEventListener('pointerup', up);
		node.addEventListener('pointercancel', cancel);
		node.addEventListener('click', click, true);
		return () => {
			node.removeEventListener('pointerdown', down);
			node.removeEventListener('pointerup', up);
			node.removeEventListener('pointercancel', cancel);
			node.removeEventListener('click', click, true);
		};
	};
}
