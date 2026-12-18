import { ownReminders } from '#lib/core/rules/reminders/own-reminders.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'ownReminders',
	about:
		"`character`'s reminders the app lists and counts: { reminders, remindersGlobal }, its stand-ins left out.",
	game: false,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const found = lookupOf(input).get(character as string);
		if (!found) throw new Error(`no character "${String(character)}"`);
		return ownReminders(found);
	}
};
