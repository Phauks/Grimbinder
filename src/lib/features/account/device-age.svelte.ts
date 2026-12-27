/**
 * The age someone said they are at least, kept in this browser alone, for parts of the app that
 * need no account (core/ages.ts): a call, or being recorded. Only the age asked and the day, never
 * a birthday. An account keeps its own answer.
 */
import { readParsed, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:age-said:v1';

interface Said {
	atLeast: number;
	at: number;
}

function parse(raw: unknown): Said | undefined {
	const { atLeast, at } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	return typeof atLeast === 'number' && typeof at === 'number' ? { atLeast, at } : undefined;
}

let said = $state.raw<Said | undefined>(readParsed(KEY, parse));

export const deviceAge = {
	/** Whether someone on this device said they are `age` or over. */
	atLeast(age: number): boolean {
		return said !== undefined && said.atLeast >= age;
	},
	/** The age they said; undefined while they haven't. */
	get said(): number | undefined {
		return said?.atLeast;
	},
	/** When they said it; undefined while they haven't. */
	get at(): number | undefined {
		return said?.at;
	},
	/** They say so now. */
	say(age: number): void {
		if (deviceAge.atLeast(age)) return;
		said = { atLeast: age, at: Date.now() };
		// Private browsing or full storage: it lasts until the page closes.
		writeStored(KEY, said);
	},
	/** Their answer taken back: whatever needs an age asks again. */
	forget(): void {
		said = undefined;
		writeStored(KEY, undefined);
	}
};
