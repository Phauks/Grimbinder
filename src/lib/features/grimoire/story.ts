/**
 * A finished game told as a story, for the players it was shared with (Share grim; Trevor,
 * 2026-12-23): each night and day with what came of it, from the same lines as the
 * Storyteller's History. Setup, corrections and housekeeping stay in the board's own strip.
 */
import type { GameEvent, GameLog } from '#lib/core/engine/index.ts';
import type { CharacterLookup, DayEntry, DayLog, Game } from '#lib/core/model/index.ts';
import type { GamePhase } from '#lib/core/rules/game-phase.ts';
import { nominationLog } from '#lib/core/rules/day/nomination-log.ts';
import type { StageStarts } from '#lib/features/board/device-notes.ts';
import { historyItems, historyStage, type HistoryItem } from './history.ts';

export interface StoryStage {
	phase: GamePhase;
	/** A day's nominations and votes, drawn as the Storyteller's Votes has them. */
	day?: DayLog;
	/** Everything else, in the order it happened. */
	lines: HistoryItem[];
}

/** What changes the game for someone; the rest is how the Storyteller kept the board. */
const TOLD = new Set<GameEvent['type']>([
	'CharacterAssigned',
	'AlignmentSet',
	'DeathSet',
	'ReminderAdded',
	'RuleAdded',
	'DayEntryAdded'
]);

/** Drawn with the day's nominations. */
const NOMINATED = new Set<DayEntry['kind']>(['nomination', 'storyteller-nomination']);

/** Whether the log holds the game step by step: Share grim can send only how it ended. */
export const hasStory = (log: GameLog): boolean => log.entries.length > 1;

/** The game's nights and days, newest first. */
export function gameStory(
	game: Game,
	log: GameLog,
	characters: CharacterLookup,
	starts: StageStarts
): StoryStage[] {
	const days = [...game.pastDays, game.today];
	const kept = new Set(days.flatMap((day) => day.entries.map((e) => e.entryId)));
	const executed = days.map(
		(day) =>
			new Set(nominationLog(day).flatMap((n) => (n.result === 'executed' ? [n.nominee] : [])))
	);
	const isTold = (item: HistoryItem) => {
		const events = log.entries.slice(item.from, item.cursor).flatMap((e) => e.events);
		for (const event of events) {
			if (event.type !== 'DayEntryAdded') continue;
			const { entry } = event;
			// The day's nominations say these themselves; an entry taken back never happened.
			if (NOMINATED.has(entry.kind) || !kept.has(entry.entryId)) return false;
			if (entry.kind === 'execution' && executed[item.days]?.has(entry.seatId)) return false;
		}
		return events.some((e) => TOLD.has(e.type));
	};
	const stages: StoryStage[] = days.flatMap((day, number) =>
		number > 0 ? [{ phase: { kind: 'day', number }, day, lines: [] }] : []
	);
	const place = (item: HistoryItem): StoryStage | undefined => {
		const phase = historyStage(item, starts);
		// With no word of when the first night began, its lines can't be told from setting up.
		if (phase.kind === 'setup' && starts.game !== undefined) return undefined;
		const at = (p: GamePhase) => JSON.stringify(p);
		const known = stages.find((s) => at(s.phase) === at(phase));
		if (known) return known;
		const stage: StoryStage = { phase, lines: [] };
		// A night comes before the day of its number, the setup before them all.
		const before = phase.kind === 'setup' ? 1 : phase.number;
		const i = stages.findIndex((s) => s.phase.kind === 'day' && s.phase.number >= before);
		stages.splice(i < 0 ? stages.length : i, 0, stage);
		return stage;
	};
	for (const item of historyItems(log.entries, log.cursor, characters).reverse())
		if (!item.undone && isTold(item)) place(item)?.lines.push(item);
	return stages.reverse();
}
