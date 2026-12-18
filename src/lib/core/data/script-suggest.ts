/** "Did you mean" for a script's unknown character ids. */
import type { GameData } from './game-data.ts';
import type { Character } from './types.ts';

/** Edit distance, for "did you mean" suggestions on unknown ids. */
function distance(a: string, b: string): number {
	const row = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		let prev = row[0];
		row[0] = i;
		for (let j = 1; j <= b.length; j++) {
			const tmp = row[j];
			row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
			prev = tmp;
		}
	}
	return row[b.length];
}

/** The official character an unknown id most likely meant, if one is close enough. */
export function suggest(id: string, data: GameData): Character | undefined {
	let best: Character | undefined;
	let bestScore = Infinity;
	for (const c of data.characters) {
		const score = distance(id, c.id);
		if (score < bestScore) {
			bestScore = score;
			best = c;
		}
	}
	return bestScore <= Math.max(2, Math.floor(id.length / 4)) ? best : undefined;
}
