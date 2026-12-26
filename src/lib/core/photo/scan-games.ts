/**
 * Which game a scanned sheet is a script for (Trevor, 2026-12-26, picked "Build it, app finds
 * the game"): each game's cast is held against the names read, on the device's games first and,
 * when none of those fits, on the Workshop's. Nothing read off the sheet is sent anywhere.
 */
import type { Character } from '#lib/core/data/index.ts';
import { namedCharacters, readScriptLines, type PhotoLine } from './script-photo.ts';

/** How well one game's cast fits the names on a sheet. */
export interface ScanFit {
	/** Its characters named on the sheet; a close reading counts half. */
	score: number;
	/** How many of them, however well read. */
	names: number;
	/** The lines that look like they list a character, matched or not. */
	rows: number;
}

export function scanFit(lines: readonly PhotoLine[], characters: readonly Character[]): ScanFit {
	const named = [...namedCharacters(lines, characters).values()];
	const reading = readScriptLines(lines, characters);
	return {
		score: named.reduce((sum, kind) => sum + (kind === 'matched' ? 1 : 0.5), 0),
		names: named.length,
		rows: reading.found.length + reading.unmatched.length
	};
}

/** A cast known only by name, as the Workshop lists a game's. */
export function namedCast(names: readonly string[]): Character[] {
	return names.map(
		(name, i) =>
			({
				id: `${i}`,
				name,
				type: 'townsfolk',
				ability: '',
				reminders: [],
				remindersGlobal: [],
				setup: false,
				special: []
			}) as unknown as Character
	);
}

/** One game and how it fits. */
export interface ScanCandidate {
	id: string;
	fit: ScanFit;
}

export type ScanChoice =
	/** A game on this device. */
	| { kind: 'device'; id: string }
	/** None on this device fits well: the Workshop's games are wanted. */
	| { kind: 'ask' }
	/** A Workshop game this device doesn't have. */
	| { kind: 'workshop'; id: string }
	/** No game anywhere fits, so the person chooses. */
	| { kind: 'none' };

/** Fewer names than this say too little on their own. */
const FEW = 5;

const best = (games: readonly ScanCandidate[]) =>
	games.reduce<ScanCandidate | undefined>(
		(top, game) => (!top || game.fit.score > top.fit.score ? game : top),
		undefined
	);

/**
 * The game for a sheet. `device` lists this device's games, the usual one first, which wins a
 * tie; `workshop` the Workshop's others, left out until they have been looked up.
 */
export function chooseScanGame(
	device: readonly ScanCandidate[],
	workshop?: readonly ScanCandidate[]
): ScanChoice {
	const here = best(device);
	const { score, rows } = here?.fit ?? { score: 0, rows: 0 };
	const share = score / Math.max(1, rows);
	// Nothing read that could be a character: nothing to tell games apart by.
	if (here && rows === 0) return { kind: 'device', id: here.id };
	if (here && score >= FEW && share >= 0.5) return { kind: 'device', id: here.id };
	if (!workshop) return { kind: 'ask' };
	const there = best(workshop);
	if (there && there.fit.score >= FEW && there.fit.score >= 2 * score) {
		return { kind: 'workshop', id: there.id };
	}
	// A sheet mostly of custom characters, or a part of one, still belongs to its game.
	if (here && (score >= FEW || (score > 0 && share >= 0.5))) return { kind: 'device', id: here.id };
	return { kind: 'none' };
}
