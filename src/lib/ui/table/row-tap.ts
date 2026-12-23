/**
 * A tap in the space between a row's cells does what its first link or button does (Trevor,
 * 2026-10-16: the whole row is the tap target), so the gaps are no dead strips. Only a cell
 * that is all control (`flush`) counts, and that control stays the row's focus stop.
 */
export function rowTap(body: Element): () => void {
	const tap = (event: Event) => {
		const { target } = event;
		if (!(target instanceof Element) || target.closest('a, button, input, label, select')) return;
		const control = target.closest('tr')?.querySelector<HTMLElement>('.flush > :is(a, button)');
		if (!control || control.matches(':disabled')) return;
		const { ctrlKey, metaKey, shiftKey, detail } = event as MouseEvent;
		control.dispatchEvent(
			new MouseEvent('click', {
				bubbles: true,
				cancelable: true,
				ctrlKey,
				metaKey,
				shiftKey,
				detail
			})
		);
	};
	body.addEventListener('click', tap);
	return () => body.removeEventListener('click', tap);
}
