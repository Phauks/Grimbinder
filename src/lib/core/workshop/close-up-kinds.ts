/**
 * What a close-up of a Workshop item says (`close-up.ts` picks it out of the item's file), and
 * which kinds have one: apart from the picker, which reads every kind of game.
 */
import type { TeamTone } from '#lib/core/data/character-type.ts';
import type { PackMusic } from '#lib/core/sound/sound-pack.ts';
import type { SoundMoment } from '#lib/core/sound/soundboard.ts';
import type { WorkshopKind } from './workshop.ts';

/** A picture on a token or a reminder, in the colour of its side. */
export interface CloseUpPicture {
	src: string;
	colour?: string;
	strength?: number;
}

export interface CloseUpReminder {
	label: string;
	picture: CloseUpPicture;
	/** The side of the character that put it down. */
	side?: TeamTone;
}

/** One seat of a game on the board. */
export interface CloseUpSeat {
	/** The character's name; none for an art pack's, which only knows its pictures. */
	name?: string;
	picture: CloseUpPicture;
	reminders: CloseUpReminder[];
}

/** One recording of a sound pack. */
export interface CloseUpSound {
	name: string;
	moment?: SoundMoment;
	music?: PackMusic;
	loop?: true;
	/** How loud each of `WAVE_BARS` even parts of it is, 0 to 100; none for one we can't read. */
	wave?: number[];
}

/** Kinds drawn from their whole file, all of which is seen. */
export const WHOLE_FILE = ['background', 'laurel', 'laurel-motion', 'theme', 'dice-set'] as const;
type WholeKind = (typeof WHOLE_FILE)[number];

export type CloseUp =
	| { show: 'board'; seats: CloseUpSeat[] }
	| { show: 'table' | 'clock' | WholeKind; file: unknown }
	| { show: 'words'; list: string; word: string }
	| { show: 'question'; question: string; answer: string }
	| { show: 'card'; text: string }
	| { show: 'sounds'; sounds: CloseUpSound[] };

/** What the server answers with: none for a kind, or a file, with nothing to see in use. */
export interface WorkshopCloseUp {
	closeUp: CloseUp | null;
}

/** The recordings a pack's picture shows, and the bars each one's wave has. */
export const CLOSE_UP_SOUNDS = 3;
export const WAVE_BARS = 72;

/** The kinds that have one. A collection shows what it holds first (`item-covers.svelte.ts`). */
const DRAWN: ReadonlySet<WorkshopKind> = new Set<WorkshopKind>([
	...WHOLE_FILE,
	'game',
	'character',
	'collection',
	'art-pack',
	'nomination-clock',
	'sound-pack',
	'data-pack',
	'info-tokens'
]);
export const hasCloseUp = (kind: WorkshopKind): boolean => DRAWN.has(kind);
