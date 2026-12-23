import { describe, expect, it } from 'vitest';
import { buildTimeline, isTimeline, TIMELINE_FORMAT } from './timeline.ts';

const SECRET = 'Ada is the Imp, I think';

/** A log as the Storyteller's device holds it: notes, written info, and an undone step. */
const log = {
	cursor: 7,
	entries: [
		{
			at: 1,
			command: 'CreateGame',
			events: [
				{ type: 'GameCreated', gameId: 'g', createdAt: 1, script: { name: 'S' }, seatIds: ['a'] }
			]
		},
		{
			at: 2,
			command: 'AddSeat',
			events: [{ type: 'SeatAdded', seatId: 'a', position: 0, playerName: 'Ada' }]
		},
		{
			at: 3,
			command: 'SetSeatNote',
			events: [
				{ type: 'SeatNoteSaved', seatId: 'a', note: { noteId: 'n', text: SECRET, hidden: true } }
			]
		},
		{
			at: 4,
			command: 'SetGameNote',
			events: [{ type: 'GameNoteSet', note: { noteId: 'm', text: SECRET } }]
		},
		{
			at: 5,
			command: 'RecordNightInfo',
			events: [
				{
					type: 'DayEntryAdded',
					entry: {
						kind: 'info',
						entryId: 'e1',
						seatId: 'a',
						characterId: 'washerwoman',
						text: SECRET,
						reminderIds: []
					}
				},
				{ type: 'ReminderNoteSet', reminderId: 'r', note: SECRET }
			]
		},
		{ at: 6, command: 'Dusk', events: [] },
		{
			at: 7,
			command: 'Nominate',
			events: [
				{
					type: 'DayEntryAdded',
					entry: {
						kind: 'nomination',
						entryId: 'e2',
						nominator: 'a',
						nominee: 'a',
						votes: { voters: ['a'], why: SECRET }
					}
				}
			]
		},
		// Undone: past the cursor.
		{ at: 8, command: 'SetDead', events: [{ type: 'DeathSet', seatId: 'a', dead: true }] }
	]
};

describe('a recording’s timeline', () => {
	const timeline = buildTimeline(log.entries.slice(0, log.cursor));

	it('never holds a note, written info or anything undone', () => {
		const text = JSON.stringify(timeline);
		expect(text).not.toContain(SECRET);
		expect(text).not.toContain('Note');
		expect(text).not.toContain('DeathSet');
		expect(text).not.toContain('script');
	});

	it('keeps who sat where, the phases and what happened when', () => {
		expect(timeline).toEqual({
			format: TIMELINE_FORMAT,
			entries: [
				{
					at: 1,
					command: 'CreateGame',
					events: [{ type: 'GameCreated', createdAt: 1, seatIds: ['a'] }]
				},
				{
					at: 2,
					command: 'AddSeat',
					events: [{ type: 'SeatAdded', seatId: 'a', position: 0, playerName: 'Ada' }]
				},
				{
					at: 5,
					command: 'RecordNightInfo',
					events: [
						{
							type: 'DayEntryAdded',
							entry: { kind: 'info', entryId: 'e1', seatId: 'a', characterId: 'washerwoman' }
						}
					]
				},
				{ at: 6, command: 'Dusk', events: [] },
				{
					at: 7,
					command: 'Nominate',
					events: [
						{
							type: 'DayEntryAdded',
							entry: {
								kind: 'nomination',
								entryId: 'e2',
								nominator: 'a',
								nominee: 'a',
								votes: { voters: ['a'] }
							}
						}
					]
				}
			]
		});
	});

	it('is the only shape the server takes', () => {
		expect(isTimeline(timeline)).toBe(true);
		expect(isTimeline({ format: TIMELINE_FORMAT, entries: log.entries })).toBe(false);
		expect(isTimeline({ ...timeline, notes: SECRET })).toBe(false);
		expect(isTimeline({ format: 1, entries: [] })).toBe(false);
		const sneaky = structuredClone(timeline);
		(sneaky.entries[1].events[0] as Record<string, unknown>).text = SECRET;
		expect(isTimeline(sneaky)).toBe(false);
	});
});
