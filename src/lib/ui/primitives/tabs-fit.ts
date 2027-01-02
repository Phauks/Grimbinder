/**
 * How many tabs, in order, fit on one row `room` wide. When they don't all fit, the row
 * also keeps room for the ⋯ button (`more` wide) that holds the rest. Always at least one.
 */
export function fitTabs(
	widths: readonly number[],
	room: number,
	gap: number,
	more: number
): number {
	const total = (count: number) =>
		widths.slice(0, count).reduce((sum, width) => sum + width, 0) + gap * Math.max(0, count - 1);
	if (total(widths.length) <= room) return widths.length;
	let count = widths.length - 1;
	while (count > 1 && total(count) + gap + more > room) count--;
	return Math.max(1, count);
}

/** The smallest a row's words go to fit equal tabs, as a part of their own size. */
const SMALLEST = 0.7;

/**
 * Equal tabs: the `shares` a row `room` wide is cut into, `most` if the widest name fits one, and
 * the `scale` its words take for it. Fewer shares than tabs keep room for the ⋯ button.
 */
export function fitEvenTabs(
	widths: readonly number[],
	room: number,
	gap: number,
	more: number,
	most: number
): { shares: number; scale: number } {
	const widest = Math.max(1, ...widths);
	const scaleAt = (shares: number) => {
		const row = shares < widths.length ? room - gap - more : room;
		return Math.min(1, (row - gap * (shares - 1)) / shares / widest);
	};
	let shares = Math.max(most, widths.length);
	while (shares > 1 && scaleAt(shares) < SMALLEST) shares--;
	return { shares, scale: Math.max(SMALLEST, scaleAt(shares)) };
}
