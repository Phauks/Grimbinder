import { describe, expect, it } from 'vitest';
import { createGame, dispatch, systemContext, type GameSession } from '#lib/core/engine/index.ts';
import { editionScript, type Script } from '#lib/core/data/index.ts';
import { DEMO_EDITION, DEMO_SEATS, demoGameSteps } from '#lib/core/demo/demo-game.ts';
import { characterLookup } from '#lib/core/model/characters.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import type { StageStarts } from '#lib/features/board/device-notes.ts';
import type { HistoryItem } from './history.ts';
import { gameStory, hasStory, type StoryStage } from './story.ts';

const data = committedGameData();
const loaded = editionScript(DEMO_EDITION, data)!;
const script: Script = {
	meta: loaded.meta,
	entries: loaded.characters.map((c) => ({ kind: 'official', id: c.id }))
};
const characters = characterLookup(data, script);

/** The finished demo game, a step a second, with when each night began. */
function played(): { session: GameSession; starts: StageStarts } {
	let now = 0;
	const ctx = { ...systemContext(characters), now: () => now };
	const created = createGame({ type: 'CreateGame', script, playerCount: DEMO_SEATS.length }, ctx);
	if (!created.ok) throw new Error(created.error.message);
	let { session } = created;
	const { seating } = session.game;
	const starts: StageStarts = { nights: {} };
	demoGameSteps(seating, 'over').forEach((step, i) => {
		now = i + 1;
		const command = typeof step === 'function' ? step(session.game) : step;
		// The first night opens with the Poisoner's reminder.
		if (command.type === 'AddReminder' && command.reminder.label === 'Poisoned')
			starts.game ??= now;
		if (command.type === 'Dusk') starts.nights[session.game.pastDays.length + 1] = now;
		const result = dispatch(session, command, ctx);
		if (!result.ok) throw new Error(result.error.message);
		session = result.session;
	});
	return { session, starts };
}

const words = (line: HistoryItem) =>
	line.parts
		.map((p) =>
			p.kind === 'text'
				? p.text
				: p.kind === 'seat'
					? p.name
					: p.kind === 'character'
						? p.characterId
						: `[${p.label}]`
		)
		.join('');
const title = ({ phase }: StoryStage) =>
	phase.kind === 'setup' ? 'setup' : `${phase.kind} ${phase.number}`;

describe('gameStory', () => {
	it('tells each night and day, newest first, with what happened in it', () => {
		const { session, starts } = played();
		const stages = gameStory(session.game, session.log, characters, starts);
		expect(stages.map(title)).toEqual(['day 3', 'night 3', 'day 2', 'night 2', 'day 1', 'night 1']);
		const lines = Object.fromEntries(stages.map((s) => [title(s), s.lines.map(words)]));
		expect(lines['night 1']).toHaveLength(4);
		expect(lines['night 2']).toEqual([
			expect.stringMatching(/^\[Poisoned\] moved from Eve to Cat$|^\[Poisoned\] on Cat$/),
			expect.stringMatching(/^Ben died/)
		]);
		expect(lines['day 3']).toEqual([
			expect.stringContaining('used their ability on Gus'),
			expect.stringMatching(/^Gus died/)
		]);
	});

	it('leaves the nominations and the executions they led to to the day itself', () => {
		const { session, starts } = played();
		const day = gameStory(session.game, session.log, characters, starts).find(
			(s) => title(s) === 'day 2'
		)!;
		expect(day.lines.map(words).join()).not.toMatch(/nominated|executed/);
		expect(day.day?.entries.some((e) => e.kind === 'nomination')).toBe(true);
	});

	it('has no story when only how the game ended was shared', () => {
		const { session } = played();
		const [first] = session.log.entries;
		expect(hasStory(session.log)).toBe(true);
		expect(hasStory({ entries: [first], cursor: 1 })).toBe(false);
	});
});
