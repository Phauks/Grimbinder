/**
 * The game's sounds (Trevor, 2026-11-19: "lets identify the full sound flow and what it should
 * do"): the moments of a game play a sound by themselves (Dusk, Dawn, an execution, time up,
 * Back to town, the game's end), and the Storyteller can play any of them at a tap from the
 * pane's Sounds. One list serves both: the four sounds made on the device and the recordings
 * Trevor kept from a listening page (2026-10-26), each public domain or CC0 and credited in
 * About. The recordings live in `static/sounds/board/` and are fetched when first played.
 */

export interface BoardSound {
	/** Also its file name in `BOARD_SOUND_PATH`, with `.mp3`. */
	id: string;
	/** What it is, as its button and the drop-downs show it. */
	name: string;
	/** Where it was recorded, when the source says. */
	place?: string;
	/** Who recorded it, when the source names them. */
	recordist?: string;
	source: 'Internet Archive' | 'SSE Library';
	page: string;
	licence: 'Public domain' | 'CC0';
	/** Plays until stopped, as a heartbeat does. */
	loop?: boolean;
}

const BOARD_SOUND_PATH = '/sounds/board';

const ARCHIVE = 'https://archive.org/details/';

/** A Radio Aporee recording on the Internet Archive, marked public domain by its recordist. */
function aporee(
	id: string,
	name: string,
	place: string,
	item: string,
	recordist: string
): BoardSound {
	return {
		id,
		name,
		place,
		recordist,
		source: 'Internet Archive',
		page: ARCHIVE + item,
		licence: 'Public domain'
	};
}

/** A sound effect from USC's film collection, released as CC0 in the SSE Library. */
function sse(id: string, name: string, collection: string): BoardSound {
	return {
		id,
		name,
		source: 'SSE Library',
		page: `${ARCHIVE}SSE_Library_${collection}`,
		licence: 'CC0'
	};
}

export const BOARD_SOUNDS: readonly BoardSound[] = [
	aporee(
		'village-bell',
		'Village church bell',
		'Bastendorf, Luxembourg',
		'aporee_14369_16722',
		'Frank Schulte'
	),
	aporee(
		'morning-bell',
		'Morning church bell',
		'Stalos, Crete',
		'aporee_44696_50799',
		'alas23/sala'
	),
	aporee(
		'remembrance-bells',
		'Cathedral bells',
		'Worcester Cathedral, England',
		'aporee_52873_60406',
		'David J. Pitt'
	),
	aporee('temple-bell', 'Temple bell', 'Guryongsa, Korea', 'aporee_54764_62624', 'abyssence'),
	aporee(
		'shipyard-gong',
		'Shipyard gong',
		'Dunkirk, France',
		'aporee_63069_72550',
		'Jean-François Cavro'
	),
	sse('hand-bell', 'Hand bell', 'BELLS'),
	sse('ships-bells', "Ship's bells", 'BELLS'),
	sse('train-bell', 'Train bell', 'BELLS'),
	sse('gallows', 'Gallows trap', 'WOOD'),
	sse('horrified-crowd', 'Horrified crowd', 'CROWDS'),
	{ ...sse('heartbeat', 'Heartbeat', 'HUMAN'), loop: true },
	{ ...sse('fast-heartbeat', 'Fast heartbeat', 'HUMAN'), loop: true }
];

/** A sound's URL. */
export function boardSoundUrl(sound: BoardSound): string {
	return `${BOARD_SOUND_PATH}/${sound.id}.mp3`;
}

export function boardSound(id: string): BoardSound | undefined {
	return BOARD_SOUNDS.find((sound) => sound.id === id);
}

/**
 * The sounds made on the device with the Web Audio API (plan U1), so no file is fetched: a
 * bell, a chime, the Westminster Quarters on clock tower bells, and a buzzer.
 */
export const MADE_SOUNDS = ['bell', 'chime', 'clocktower', 'buzzer'] as const;
export type MadeSound = (typeof MADE_SOUNDS)[number];

export function isMadeSound(id: unknown): id is MadeSound {
	return (MADE_SOUNDS as readonly unknown[]).includes(id);
}

/** A sound the game can play: made, one of the app's recordings, or a sound pack's. */
export function isGameSound(id: unknown): id is string {
	return isMadeSound(id) || (typeof id === 'string' && !!boardSound(id)) || isPackSoundId(id);
}

/** How long each made sound rings, in seconds. */
export const MADE_SOUND_SECONDS: Readonly<Record<MadeSound, number>> = {
	bell: 3.4,
	chime: 2.5,
	clocktower: 16.2,
	buzzer: 1.4
};

/** Every sound, made first, as the drop-downs list them. */
export const GAME_SOUNDS: readonly string[] = [
	...MADE_SOUNDS,
	...BOARD_SOUNDS.map((sound) => sound.id)
];

/** Whether a sound plays until stopped. */
export function soundLoops(id: string): boolean {
	return boardSound(id)?.loop === true;
}

/**
 * The moments that play a sound by themselves, by who hears them (Trevor, 2026-12-22, from a
 * sound designer's list of events): the whole room; one player, on their own device; and this
 * device alone, outside a game.
 */
export const MOMENT_GROUPS = {
	everyone: [
		'gameStart',
		'dusk',
		'dawn',
		'playerDies',
		'playerVotes',
		'execution',
		'timerStart',
		'timeUp',
		'townCall',
		'gameEnd',
		'playerJoins',
		'playerLeaves'
	],
	player: ['youVote', 'youDie', 'youWin', 'youLose', 'chatEnter', 'chatLeave'],
	app: ['button', 'friendRequest', 'notification']
} as const;
export type MomentGroup = keyof typeof MOMENT_GROUPS;
export type SoundMoment = (typeof MOMENT_GROUPS)[MomentGroup][number];
/** A moment one player hears, on their own device. */
export type PlayerMoment = (typeof MOMENT_GROUPS)['player'][number];
/** A moment outside a game, heard on this device. */
export type AppMoment = (typeof MOMENT_GROUPS)['app'][number];

/** The groups in the order they are listed. */
export const MOMENT_GROUP_IDS = Object.keys(MOMENT_GROUPS) as MomentGroup[];

export const SOUND_MOMENTS: readonly SoundMoment[] = MOMENT_GROUP_IDS.flatMap(
	(group): readonly SoundMoment[] => MOMENT_GROUPS[group]
);

export function isSoundMoment(value: unknown): value is SoundMoment {
	return (SOUND_MOMENTS as readonly unknown[]).includes(value);
}

/** A moment's sound, or none for a moment kept silent. */
export type MomentSound = string | 'none';

/**
 * What each moment plays on a new device: the game's six on (Trevor, 2026-11-19), and those
 * added for sound packs (2026-12-22) silent until a sound is chosen for them.
 */
export const DEFAULT_MOMENT_SOUNDS: Readonly<Record<SoundMoment, MomentSound>> = {
	gameStart: 'none',
	dusk: 'temple-bell',
	dawn: 'morning-bell',
	playerDies: 'none',
	playerVotes: 'none',
	execution: 'gallows',
	timerStart: 'none',
	timeUp: 'bell',
	townCall: 'clocktower',
	gameEnd: 'remembrance-bells',
	playerJoins: 'none',
	playerLeaves: 'none',
	youVote: 'none',
	youDie: 'none',
	youWin: 'none',
	youLose: 'none',
	chatEnter: 'none',
	chatLeave: 'none',
	button: 'none',
	friendRequest: 'none',
	notification: 'none'
};

/** How a pack's sound is named wherever a sound is chosen: `pack:<pack id>:<sound id>`. */
export const packSoundId = (packId: string, soundId: string): string => `pack:${packId}:${soundId}`;

/** Whether an id names a pack's sound, installed or not. */
export function isPackSoundId(id: unknown): id is string {
	return typeof id === 'string' && /^pack:[a-z0-9][a-z0-9-]*:[a-z0-9][a-z0-9-]*$/.test(id);
}

/** The pack and sound an id names. */
export function parsePackSoundId(id: string): { pack: string; sound: string } | undefined {
	if (!isPackSoundId(id)) return undefined;
	const [, pack, sound] = id.split(':');
	return { pack, sound };
}

/**
 * Each moment's sound as stored; an unknown sound becomes the default. A pack's sound is kept
 * even while its pack isn't on this device (`sound-pack.ts`): playing it then plays the
 * moment's default.
 */
export function parseMomentSounds(raw: unknown): Record<SoundMoment, MomentSound> {
	const stored = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
	const sounds = { ...DEFAULT_MOMENT_SOUNDS };
	for (const moment of SOUND_MOMENTS) {
		const value = stored[moment];
		if (value === 'none' || isGameSound(value)) sounds[moment] = value;
	}
	return sounds;
}

/** Whether any of the app's own moments, outside a game, has a sound. */
export function hasAppSounds(sounds: Readonly<Record<SoundMoment, MomentSound>>): boolean {
	return MOMENT_GROUPS.app.some((moment) => sounds[moment] !== 'none');
}

/**
 * The moments the board's own changes start; time up and Back to town come from the timer, and
 * people joining and leaving (`peopleMoved`) and votes (vote-sounds.ts) from the room.
 */
export type SoundAction = Exclude<
	(typeof MOMENT_GROUPS)['everyone'][number],
	'timeUp' | 'townCall' | 'playerVotes' | 'playerJoins' | 'playerLeaves'
>;

/** What the board knows of the game, for telling which actions were just taken. */
export interface ActionState {
	/** Setup, a night or a day. */
	phase: 'setup' | 'night' | 'day';
	/** How many executions the game has had, today and before. */
	executions: number;
	ended: boolean;
	/** The seats the town sees as dead. */
	dead: readonly string[];
	/** The day timer runs. */
	timerRunning: boolean;
	/** The day timer hasn't been started since it was last set. */
	timerFresh: boolean;
}

/** Whether `after` holds something `before` doesn't. */
const gained = (before: readonly string[], after: readonly string[]): boolean =>
	after.some((id) => !before.includes(id));

/**
 * The actions that moved the board from one state to the next, in the order their sounds play.
 * Undoing one is not an action, so fewer executions, a player alive again or a game reopened
 * play nothing. The game's end is heard alone.
 *
 * A death at night is heard when the day begins, after Dawn, so a sound never tells the table
 * that someone just died in the night: until then `heardDead` still leaves the player out. An
 * executed player's death is the execution's own sound.
 */
export function actionsTaken(before: ActionState, after: ActionState): SoundAction[] {
	if (after.ended) return before.ended ? [] : ['gameEnd'];
	if (before.ended) return [];
	const actions: SoundAction[] = [];
	// Most executions end the day as they are recorded, so Dusk can come with one.
	const executed = after.executions > before.executions;
	if (executed) actions.push('execution');
	if (after.phase !== before.phase) {
		if (after.phase === 'night') actions.push(before.phase === 'setup' ? 'gameStart' : 'dusk');
		else if (after.phase === 'day' && before.phase === 'night') actions.push('dawn');
	}
	if (after.phase === 'day' && !executed && gained(before.dead, after.dead))
		actions.push('playerDies');
	if (after.timerRunning && !before.timerRunning && before.timerFresh) actions.push('timerStart');
	return actions;
}

/** Whether someone joined or left the room, from the people in it before and after. */
export function peopleMoved(
	before: readonly string[],
	after: readonly string[]
): 'playerJoins' | 'playerLeaves' | undefined {
	if (gained(before, after)) return 'playerJoins';
	return gained(after, before) ? 'playerLeaves' : undefined;
}

/**
 * `after` to compare the next change with: a player who died this night isn't heard yet, but one
 * whose execution ended the day is.
 */
export function heardState(before: ActionState | undefined, after: ActionState): ActionState {
	if (!before || after.phase !== 'night' || after.ended) return after;
	if (after.executions > before.executions) return after;
	return { ...after, dead: after.dead.filter((id) => before.dead.includes(id)) };
}

/**
 * Seconds a sound may hold up the one that follows it, such as a death after Dawn: a longer
 * recording is cut off, so the second sound still belongs to its moment.
 */
export const FOLLOW_AFTER_SECONDS = 5;

/**
 * Which devices in the room play the Storyteller's sounds (plan U10). Never the Storyteller's
 * own device (Trevor, 2026-10-30: a sound from there gives away where the Storyteller sits):
 * the Public Town tablet, the players' phones, or both.
 */
export const SOUND_OUTPUTS = ['all', 'phones', 'town'] as const;
export type SoundOutput = (typeof SOUND_OUTPUTS)[number];

/** Who hears the Storyteller's sounds: a Public Town tablet or a player's phone. */
export type SoundListener = 'town' | 'phones';

/** Whether a listener plays the Storyteller's sounds, as Play on chooses. */
export function hearsSound(output: SoundOutput, listener: SoundListener): boolean {
	return output === 'all' || output === listener;
}

/**
 * Whether a listener plays the day or night recording. Every phone playing the same recording
 * a moment apart from the others smears it into an echo across the table (audio audit,
 * 2026-11-12), so it plays on the Town Square when Play on includes it, and on phones when
 * Play on is phones alone. Players who are `apart`, as online, hear neither the Town Square
 * nor each other's devices, so theirs play it whenever Play on includes them.
 */
export function hearsAmbience(
	output: SoundOutput,
	listener: SoundListener,
	apart = false
): boolean {
	const together = listener === 'phones' && output === 'all' && !apart;
	return !together && hearsSound(output, listener);
}

/**
 * A saved or sent Play on. Builds before 2026-10-30 also offered "This device" (now the
 * default, everywhere) and "This device and Town Square" (now Town Square alone).
 */
export function parseSoundOutput(value: unknown): SoundOutput | undefined {
	if (value === 'both') return 'town';
	return (SOUND_OUTPUTS as readonly unknown[]).includes(value) ? (value as SoundOutput) : undefined;
}

/**
 * A player's answer to whether their phone plays the Storyteller's sounds (Trevor, 2026-11-14:
 * players opt in or out, "it could be seen as somewhat invasive"); undefined until they answer.
 */
export type StorytellerSoundsAnswer = 'on' | 'off';

/** A stored answer; anything else is no answer yet. */
export function parseStorytellerSounds(raw: unknown): StorytellerSoundsAnswer | undefined {
	return raw === 'on' || raw === 'off' ? raw : undefined;
}
