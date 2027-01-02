/** History's line for players who moved between the towns of a game (plan M246). */
import type { HistoryPart } from './history.ts';

const text = (words: string): HistoryPart => ({ kind: 'text', text: words });

/** "Ana, Ben and Cat". */
export const listed = (parts: readonly HistoryPart[]): HistoryPart[] =>
	parts.flatMap((part, i) => [
		...(i === 0 ? [] : [text(i === parts.length - 1 ? ' and ' : ', ')]),
		part
	]);

/** "Ana went to another town, Ben and Cat came from another town". */
export const movedTowns = (
	went: readonly HistoryPart[],
	came: readonly HistoryPart[]
): HistoryPart[] => [
	...listed(went),
	...(went.length ? [text(` went to another town${came.length ? ', ' : ''}`)] : []),
	...listed(came),
	...(came.length ? [text(' came from another town')] : [])
];
