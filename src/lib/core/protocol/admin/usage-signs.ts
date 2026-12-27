/**
 * What is worth an admin's look in a month of an account's numbers (plan M217; Trevor, 2026-12-27:
 * "potential abuses in the system"). A sign only shows: nothing happens to anyone by itself. The
 * limits are first guesses, as there was too little use to measure when they were set.
 */
import {
	SIGNS,
	type AccountSign,
	type MonthRecord,
	type Sign,
	type UsageNumbers
} from './usage-protocol.ts';

export const NO_RECORD: MonthRecord = { open: 0, upheld: 0, reporters: 0, takenDown: 0 };

/** A sign shows once there is more than this. */
export const SHOWN_OVER: Record<Sign, number> = {
	// About 30 full games. Cameras go off for everyone at 800 GB (core/sync/voice-limits.ts).
	calls: 100e9,
	limited: 20,
	reported: 2,
	// Its owner may be the victim, not the cause.
	refused: 10,
	'taken-down': 1
};

const AMOUNT: Record<Sign, (numbers: UsageNumbers, record: MonthRecord) => number> = {
	calls: (numbers) => numbers.calls ?? 0,
	limited: (numbers) => numbers.limited ?? 0,
	reported: (_, record) => record.reporters,
	refused: (numbers) => numbers.refused ?? 0,
	'taken-down': (_, record) => record.takenDown
};

/** After "Looks fine": any more reports or items count, and the rest once it has doubled. */
const grown = (sign: Sign, amount: number, cleared: number): boolean =>
	sign === 'reported' || sign === 'taken-down' ? amount > cleared : amount > cleared * 2;

export function signsOf(numbers: UsageNumbers, record: MonthRecord = NO_RECORD): AccountSign[] {
	return SIGNS.flatMap((sign) => {
		const amount = AMOUNT[sign](numbers, record);
		const cleared = numbers[`cleared-${sign}`];
		const shows =
			amount > SHOWN_OVER[sign] && (cleared === undefined || grown(sign, amount, cleared));
		return shows ? [{ sign, amount }] : [];
	});
}
