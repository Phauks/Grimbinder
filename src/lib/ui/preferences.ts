import { isDiceColour } from '#lib/core/dice-sets/dice-set-file.ts';
import { isDiceLook, type DiceLook } from '#lib/core/open-table/dice-looks.ts';
import { parseSoundTags, type SoundTag } from '#lib/core/sound/sound-tags.ts';
import type { FontId, MadeFonts } from '#lib/core/data/fonts.ts';
import { FONT_ROLES, isFontFor, type FontRole } from '#lib/ui/fonts/catalogue.ts';
import {
	ICON_SETS,
	ICON_SLOTS,
	iconSlots,
	isIconChoice,
	isIconSetId,
	withWeight,
	type IconSetId,
	type IconSlot
} from '#lib/ui/icons/catalogue.ts';
import {
	DEFAULT_ASSISTANCE,
	GAME_ASSIST_KEYS,
	parseAssistance,
	type AssistKey,
	type Assistance
} from '#lib/ui/assistance.ts';
import { DEFAULT_CORNER_LINES, parseCornerLines, type CornerLines } from '#lib/ui/corner-lines.ts';
import { DEFAULT_THEME_ID, getTheme, isThemeId } from '#lib/ui/themes/registry.ts';
import {
	DEFAULT_TOKEN_APPEARANCE,
	parseTokenAppearance,
	type TokenAppearance
} from '#lib/ui/token/token-appearance.ts';
import { parseSavedReplies } from '#lib/ui/saved-replies.ts';
import type { Theme } from '#lib/ui/themes/types.ts';
import {
	BOOK_LOOKS,
	isBookLook,
	knownBookColors,
	type BookLook,
	type OwnBookColors
} from '#lib/core/themes/book-looks.ts';
import { DEFAULT_STYLES, knownStyles, type ThemeStyles } from '#lib/core/themes/styles.ts';
import { parseColors, type CustomColors } from '#lib/ui/themes/colors.ts';
import {
	DAY_SECONDS_PER_ALIVE,
	DAY_SECONDS_PER_ALIVE_MAX,
	DAY_SECONDS_PER_ALIVE_MIN,
	timerMinutesOf
} from '#lib/core/rules/day/day-timer.ts';
import { SETUP_LOOKS, type SetupLook } from '#lib/core/rules/game-phase.ts';
import { NO_AMBIENCE, parseAmbience } from '#lib/core/sound/ambience.ts';
import {
	DEFAULT_MOMENT_SOUNDS,
	parseMomentSounds,
	parseSoundOutput,
	type MomentSound,
	type SoundMoment,
	type SoundOutput
} from '#lib/core/sound/soundboard.ts';

/**
 * Per-device look-and-feel preferences (04-architecture.md §9). Separate from game state
 * and never synced to rooms. `null` means "use the theme's default".
 */
export interface Preferences {
	themeId: string;
	/** Theme colours the user changed one by one; the rest come from the theme. */
	colors: CustomColors;
	/** Button, tab and heading styles the user picked in place of the theme's. */
	styles: Partial<ThemeStyles>;
	/** The look picked for the book and the leather round a game's screen (M241); null, the theme's. */
	bookLook: BookLook | null;
	/** What this person's dice are made of on the open table (M249). */
	diceLook: DiceLook;
	/** One colour for all of them, and one for their numbers; '' leaves each die its own. */
	diceColour: string;
	diceNumbers: string;
	/** This person's own pictures are on six-sided dice (features/dice-sets/dice-sets.svelte.ts). */
	dicePictures: boolean;
	/** The Library's dice set in use in place of all of those, by its id; '' for none. */
	diceSet: string;
	/** The colours changed in each look, kept apart so a press on another look loses none. */
	bookColors: Partial<Record<BookLook, OwnBookColors>>;
	/**
	 * The user's font for each role; a missing role uses the theme's font. A font picked on
	 * purpose is kept even when it is the theme's own, so nothing else can replace it.
	 */
	fonts: Partial<Record<FontRole, FontId>>;
	/**
	 * Whether a script or game shows in the fonts its creator chose (Trevor, 2026-12-22). A font
	 * picked here always wins over those; off, only this device's fonts show.
	 */
	creatorFonts: boolean;
	textScale: TextScale;
	/** Extra room between letters, in em; words get a little more (WCAG 1.4.12's ratio). */
	letterSpacing: number;
	/** Multiplies the height of every line of running text. */
	lineSpacing: number;
	/** Running text in a heavier weight, and names and titles where their font has one. */
	boldText: boolean;
	/** Multiplies the size of interface icons; independent of text size. */
	iconScale: IconScale;
	/** Multiplies the size of character art in badges and lists (Trevor, 2026-10-16), not tokens. */
	characterIconScale: IconScale;
	/** How paragraphs of body text line up: ragged right, or justified to both edges. */
	textAlign: TextAlign;
	/**
	 * Two fingers can zoom a game's screens too. Off by default (Trevor, 2026-10-19: two thumbs
	 * on the board zoomed the app by accident); every other page always zooms (2026-12-23).
	 */
	allowZoom: boolean;
	/** A tap shows a secret card and another hides it, instead of holding a finger on it. */
	tapToSee: boolean;
	/** Toasts stay until closed, for someone who needs longer to read them (WCAG 2.2.1). */
	keepMessages: boolean;
	/** A speaker button on cards reads them aloud (Trevor, 2026-12-23: only once switched on). */
	readAloud: boolean;
	/** How fast it reads: 1 is the voice's own pace. */
	readingSpeed: number;
	/**
	 * Whether anything in the app moves on this device (Trevor, 2026-11-16: one switch for
	 * players, Storytellers and spectators): follow the device's Reduce motion, or always on
	 * or off.
	 */
	animations: Animations;
	/**
	 * When an update goes in (Trevor, 2026-12-26: "players can choose update before or after
	 * open"): 'before' shows the update screen as the app opens; 'after' opens at once, and the
	 * build downloads behind. Chosen on About (he picked it there). Kept per device.
	 */
	updateOrder: UpdateOrder;
	/**
	 * The update screen's "Open when ready" (Trevor, 2026-12-26: "Add option in updater to
	 * auto-open when ready"): off, it waits for "Update now"; on, the app starts on the new
	 * build by itself. He picked off meaning it always waits. Kept per device.
	 */
	openWhenReady: boolean;
	/**
	 * Two versions of a file compared in two columns, not one, where the screen is wide enough
	 * (Trevor, 2026-12-27: "Allow A and B, dependent upon user preference").
	 */
	compareSideBySide: boolean;
	/** Backgrounds draw the shaders people wrote for them (Trevor, 2026-12-25). */
	shaders: boolean;
	iconSet: IconSetId | null;
	iconOverrides: Partial<Record<IconSlot, string>>;
	/** Character token and reminder token sizes, and any token colours the user changed. */
	tokenAppearance: TokenAppearance;
	/** How much the app walks the Storyteller through the game. */
	assistance: Assistance;
	/** Which of Game info's lines the board's corner shows (corner-lines.ts). */
	cornerLines: CornerLines;
	/** What face-down bag tiles show on the draw screen. */
	tileFace: TileFace;
	/**
	 * A player types their name before they can see the token they drew, in the
	 * pass-the-phone draw and when drawing on their own phone (Trevor, 2026-10-16).
	 */
	requireName: boolean;
	/** The drawn token shows only while it's held down (Trevor, 2026-10-20: a setting, off). */
	holdToReveal: boolean;
	/** Bag tile labels come in a random order (Trevor, 2026-10-20). */
	tileOrderRandom: boolean;
	/**
	 * The drawn token spins like a slot machine through the script's characters before it
	 * stops on the player's (Trevor, 2026-10-22: a Bag draw setting, off). Purely visual: the
	 * character was decided when the tile was drawn.
	 */
	slotMachine: boolean;
	/** How loud every app sound plays on this device, 0 (silent) to 1 (plan U1). */
	soundVolume: number;
	/** The day timer counts down to 0:00 or up past its target (Trevor, 2026-10-17). */
	timerMode: TimerMode;
	/**
	 * What happens to reminders that run out at dawn or dusk (`reminderEnds`) and the
	 * Flowergirl's and Town Crier's dawn swap (Trevor, 2026-11-03: a Storyteller setting, off by
	 * default): left for the Storyteller, listed at dawn for them to pick which come off, or
	 * taken off automatically.
	 */
	reminderRemoval: ReminderRemoval;
	/**
	 * Whether the counting reminders move at each new day or night (plan M53, Trevor
	 * 2026-11-04): a character's run of day or night tokens (the Leviathan's, the Riot's, the
	 * Summoner's, the Xaan's) and number tokens set to count up. Off (the default, as for
	 * reminders that run out) leaves the runs but still counts up those number tokens; Ask shows
	 * what would move; Automatically moves them.
	 */
	countingReminders: CountingReminders;
	/**
	 * The device vibrates with its alerts: the day timer running out (Trevor, 2026-10-18) and
	 * a Back to town call (plan U2).
	 */
	timerVibrate: boolean;
	/** Day and night sound plays in the room while a game runs (plan U3). */
	ambienceOn: boolean;
	/** How loud day and night sound plays, under the device's volume (plan U3). */
	ambienceLevel: number;
	/** The recording that plays in the night, by id (plan U3). */
	nightAmbience: string;
	/** The recording that plays in the day, by id (plan U3). */
	dayAmbience: string;
	/**
	 * The sound each moment of a game plays in the room by itself, or none (Trevor,
	 * 2026-11-19): Dusk, Dawn, an execution, time up, Back to town and the game's end.
	 */
	momentSounds: Record<SoundMoment, MomentSound>;
	/**
	 * Which devices in the room play the Storyteller's sounds (plan U10): the Public Town
	 * tablet, the players' phones, or both. Never the Storyteller's own device (Trevor,
	 * 2026-10-30), so without a room nothing plays.
	 */
	soundOutput: SoundOutput;
	/** The speaker every sound plays on, by device id; empty for the device's default (U11). */
	speaker: string;
	/** This device plays the day and night sound when the Storyteller has it on. */
	deviceAmbience: boolean;
	/** Tags of recordings this device doesn't play (Trevor, 2026-12-24). */
	skippedSoundTags: SoundTag[];
	/** The screen stays on while the day timer runs (Trevor, 2026-10-19). */
	timerKeepAwake: boolean;
	/** The day timer's starting seconds per living player (Trevor, 2026-10-19). */
	timerPerPlayer: number;
	/** A fixed starting length in minutes in its place; 0 for the time per living player. */
	timerMinutes: number;
	/**
	 * Players' phones and the Public Town show the day timer's time beside its sun (Trevor,
	 * 2026-12-23: "Time showing should be a storyteller toggle"); off, the sun alone.
	 */
	timerShowTime: boolean;
	/** Calling the town opens the day's nominations on players' devices too (Trevor, 2026-12-24). */
	nominationsWithTown: boolean;
	/** Online, the players may choose someone to run the game while the Storyteller is away (M232). */
	standIn: boolean;
	/** The Storyteller's saved replies (plan M233); null while they are the app's own. */
	savedReplies: string[] | null;
	/** What players' phones show beside Setup (Trevor, 2026-10-28). */
	setupForPlayers: SetupLook;
	/**
	 * Players' Day shows today's nominations and executions (Trevor, 2026-12-18: "some
	 * storytellers don't want this shown"); off, phones are sent neither.
	 */
	dayForPlayers: boolean;
	/**
	 * Taking the grim cover off asks for the game's Storyteller PIN (Trevor, 2026-10-26),
	 * the same PIN as the locked draw's.
	 */
	coverPin: boolean;
	/**
	 * Streamer mode (plan M175, Trevor 2026-12-23): this device's screen is being broadcast, so
	 * join codes, share links, the account's email and what notifications say are covered
	 * (`streamer-mode.ts`). Kept per device, as only the one on the stream needs it.
	 */
	streamerMode: boolean;
	/**
	 * What goes in the middle of a share QR code (Trevor, 2026-10-20, plan R1): the script's
	 * logo (or its name), the Storyteller's own picture, or nothing.
	 */
	qrCentre: QrCentre;
	/**
	 * How the Storyteller's picture sits in the QR's middle (Trevor, 2026-10-23: "allow some
	 * controls to help the user shape how they want their logo to appear"): the whole picture
	 * or filling the square, how far it is zoomed in, and its corners.
	 */
	qrPictureWhole: boolean;
	qrPictureZoom: number;
	qrPictureCorners: QrPictureCorners;
	/**
	 * The shape of the QR code's squares and of its three corner markers (Trevor, 2026-10-23:
	 * "options for circles or dots and the like"). Dark on light whatever the shape.
	 */
	qrModules: QrModules;
	qrFinders: QrFinders;
	/**
	 * Each game's own settings, by its game id (Trevor, 2026-12-18: a Settings tab per game):
	 * what it changed from the values above, which every game starts from.
	 */
	games: Readonly<Record<string, GamePreferences>>;
}

/** The settings a game keeps for itself, besides its help switches (`GAME_ASSIST_KEYS`). */
export const GAME_PREFERENCE_KEYS = [
	'setupForPlayers',
	'dayForPlayers',
	'tileFace',
	'tileOrderRandom',
	'requireName',
	'holdToReveal',
	'slotMachine',
	'reminderRemoval',
	'countingReminders'
] as const satisfies readonly (keyof Preferences)[];
type GamePreferenceKey = (typeof GAME_PREFERENCE_KEYS)[number];

/** What one game changed of its own settings. */
export type GamePreferences = Partial<Pick<Preferences, GamePreferenceKey>> & {
	assistance?: Partial<Assistance>;
};

const isGameKey = (key: string): key is GamePreferenceKey =>
	(GAME_PREFERENCE_KEYS as readonly string[]).includes(key);
const isGameAssist = (key: string): key is AssistKey =>
	(GAME_ASSIST_KEYS as readonly string[]).includes(key);
const isRecord = (value: unknown): value is Record<string, unknown> =>
	!!value && typeof value === 'object' && !Array.isArray(value);

/** One game's saved settings, keeping only the valid ones it set. */
function parseGamePreferences(raw: Record<string, unknown>): GamePreferences {
	const full = parsePreferences(raw);
	const out: Record<string, unknown> = {};
	for (const key of GAME_PREFERENCE_KEYS) if (key in raw) out[key] = full[key];
	if (isRecord(raw.assistance)) {
		const assistance: Partial<Assistance> = {};
		for (const key of GAME_ASSIST_KEYS)
			if (typeof raw.assistance[key] === 'boolean') assistance[key] = full.assistance[key];
		out.assistance = assistance;
	}
	return out as GamePreferences;
}

/** A game id as saved: short, so a hand-edited record can't grow without limit. */
const MAX_GAME_ID = 64;

function parseGames(raw: unknown): Preferences['games'] {
	if (!isRecord(raw)) return {};
	const games: Record<string, GamePreferences> = {};
	for (const [id, value] of Object.entries(raw))
		if (id.length <= MAX_GAME_ID && isRecord(value)) games[id] = parseGamePreferences(value);
	return games;
}

/** The preferences as one game sees them: its own settings over the rest. */
export function preferencesFor(prefs: Preferences, gameId: string): Preferences {
	const own = prefs.games[gameId];
	if (!own) return prefs;
	const { assistance, ...rest } = own;
	return { ...prefs, ...rest, assistance: { ...prefs.assistance, ...assistance } };
}

/** A change made while `gameId` is the game: its settings go to that game alone. */
export function withChange(
	prefs: Preferences,
	gameId: string,
	change: Partial<Preferences>
): Preferences {
	const own: Record<string, unknown> = { ...prefs.games[gameId] };
	const shared: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(change)) {
		if (key === 'assistance' && isRecord(value)) {
			const mine = { ...(own.assistance as object | undefined) } as Record<string, unknown>;
			const all = { ...prefs.assistance } as Record<string, unknown>;
			for (const [k, v] of Object.entries(value)) (isGameAssist(k) ? mine : all)[k] = v;
			own.assistance = mine;
			shared.assistance = all;
		} else if (isGameKey(key)) own[key] = value;
		else shared[key] = value;
	}
	return parsePreferences({ ...prefs, ...shared, games: { ...prefs.games, [gameId]: own } });
}

/** One game's settings back to the app's defaults; the other games' stay. */
export function withGameReset(prefs: Preferences, gameId: string): Preferences {
	const own: Record<string, unknown> = {};
	for (const key of GAME_PREFERENCE_KEYS) own[key] = DEFAULT_PREFERENCES[key];
	own.assistance = Object.fromEntries(GAME_ASSIST_KEYS.map((k) => [k, DEFAULT_ASSISTANCE[k]]));
	return parsePreferences({ ...prefs, games: { ...prefs.games, [gameId]: own } });
}

export const QR_CENTRES = ['script', 'picture', 'none'] as const;
export type QrCentre = (typeof QR_CENTRES)[number];
export const QR_PICTURE_CORNERS = ['square', 'rounded', 'circle'] as const;
export type QrPictureCorners = (typeof QR_PICTURE_CORNERS)[number];
/** The picture's zoom, from the whole square to twice as close. */
export const QR_PICTURE_ZOOM: ScaleRange = { min: 1, max: 2, step: 0.05 };
export const QR_MODULES = ['square', 'rounded', 'dot'] as const;
export type QrModules = (typeof QR_MODULES)[number];
export const QR_FINDERS = ['square', 'rounded', 'circle'] as const;
export type QrFinders = (typeof QR_FINDERS)[number];

const TIMER_MODES = ['down', 'up'] as const;
export type TimerMode = (typeof TIMER_MODES)[number];

export const REMINDER_REMOVALS = ['off', 'ask', 'auto'] as const;
export type ReminderRemoval = (typeof REMINDER_REMOVALS)[number];
export const COUNTING_REMINDERS = ['off', 'ask', 'auto'] as const;
export type CountingReminders = (typeof COUNTING_REMINDERS)[number];

/**
 * Numbers or letters (Trevor, 2026-10-16). The random symbols this replaced read back as
 * the default, numbers.
 */
export const TILE_FACES = [
	'numbers',
	'letters',
	'roman',
	'kanji',
	'runes',
	'symbols',
	'colours',
	'emoji',
	'random',
	'none'
] as const;
export type TileFace = (typeof TILE_FACES)[number];

/** A size as a fraction of normal (1 = 100%), chosen on a slider (Trevor, 2026-10-16). */
export interface ScaleRange {
	min: number;
	max: number;
	step: number;
}

/** Text size: 75% to 150% in 5% steps; 150% is the largest the layouts are tested at. */
export const TEXT_SCALE: ScaleRange = { min: 0.75, max: 1.5, step: 0.05 };
/**
 * Letter and line spacing go up to WCAG 1.4.12's values: 0.12em between letters, and lines
 * 1.5 times the text's size or more (w3.org/WAI/WCAG22/Understanding/text-spacing).
 */
export const LETTER_SPACING: ScaleRange = { min: 0, max: 0.12, step: 0.02 };
export const LINE_SPACING: ScaleRange = { min: 1, max: 1.5, step: 0.1 };
/** How fast Read aloud reads. */
export const READING_SPEED: ScaleRange = { min: 0.5, max: 2, step: 0.25 };
/** Icon size, same range as text. */
export const ICON_SCALE: ScaleRange = { min: 0.75, max: 1.5, step: 0.05 };
/** Sound volume: silent to full in 5% steps (plan U1). */
export const SOUND_VOLUME: ScaleRange = { min: 0, max: 1, step: 0.05 };
/** Day and night sound's level, under the device's volume (plan U3). */
export const AMBIENCE_LEVEL: ScaleRange = { min: 0.05, max: 1, step: 0.05 };

export type TextScale = number;
export type IconScale = number;

/** A stored size snapped to its slider: the nearest step, inside the range. */
export function parseScale(input: unknown, range: ScaleRange, fallback = 1): number {
	if (typeof input !== 'number' || !Number.isFinite(input)) return fallback;
	const clamped = Math.min(range.max, Math.max(range.min, input));
	const steps = Math.round((clamped - range.min) / range.step);
	return Math.round((range.min + steps * range.step) * 1000) / 1000;
}

export const ANIMATIONS = ['device', 'on', 'off'] as const;
export type Animations = (typeof ANIMATIONS)[number];

/** Whether a new build goes in before the app opens, on the update screen, or after. */
export const UPDATE_ORDERS = ['before', 'after'] as const;
export type UpdateOrder = (typeof UPDATE_ORDERS)[number];

export const TEXT_ALIGNS = ['left', 'justify'] as const;
export type TextAlign = (typeof TEXT_ALIGNS)[number];

export const DEFAULT_PREFERENCES: Preferences = {
	themeId: DEFAULT_THEME_ID,
	colors: {},
	styles: {},
	bookLook: null,
	diceLook: 'plain',
	diceColour: '',
	diceNumbers: '',
	dicePictures: false,
	diceSet: '',
	bookColors: {},
	fonts: {},
	creatorFonts: true,
	textScale: 1,
	letterSpacing: 0,
	lineSpacing: 1,
	boldText: false,
	iconScale: 1,
	characterIconScale: 1,
	textAlign: 'left',
	allowZoom: false,
	tapToSee: false,
	keepMessages: false,
	readAloud: false,
	readingSpeed: 1,
	animations: 'device',
	updateOrder: 'before',
	openWhenReady: false,
	compareSideBySide: true,
	shaders: true,
	iconSet: null,
	iconOverrides: {},
	tokenAppearance: DEFAULT_TOKEN_APPEARANCE,
	assistance: DEFAULT_ASSISTANCE,
	cornerLines: DEFAULT_CORNER_LINES,
	tileFace: 'numbers',
	requireName: false,
	holdToReveal: false,
	slotMachine: false,
	tileOrderRandom: false,
	soundVolume: 1,
	timerMode: 'down',
	reminderRemoval: 'off',
	countingReminders: 'off',
	timerVibrate: true,
	ambienceOn: false,
	ambienceLevel: 0.6,
	nightAmbience: NO_AMBIENCE,
	dayAmbience: NO_AMBIENCE,
	momentSounds: { ...DEFAULT_MOMENT_SOUNDS },
	soundOutput: 'all',
	speaker: '',
	deviceAmbience: true,
	skippedSoundTags: [],
	timerKeepAwake: true,
	timerPerPlayer: DAY_SECONDS_PER_ALIVE,
	timerMinutes: 0,
	timerShowTime: false,
	nominationsWithTown: false,
	standIn: true,
	savedReplies: null,
	setupForPlayers: 'candles',
	dayForPlayers: true,
	coverPin: false,
	streamerMode: false,
	qrCentre: 'script',
	qrPictureWhole: false,
	qrPictureZoom: 1,
	qrPictureCorners: 'rounded',
	qrModules: 'square',
	qrFinders: 'square',
	games: {}
};

function oneOf<T extends string>(values: readonly T[], input: unknown, fallback: T): T {
	return (values as readonly unknown[]).includes(input) ? (input as T) : fallback;
}

/** Each look's own colours, a look without any left out. */
function parseBookColors(raw: unknown): Preferences['bookColors'] {
	const input = isRecord(raw) ? raw : {};
	const looks: Preferences['bookColors'] = {};
	for (const look of BOOK_LOOKS) {
		const colors = knownBookColors(input[look]);
		if (Object.keys(colors).length) looks[look] = colors;
	}
	return looks;
}

/** Builds valid preferences from anything (hand edits, garbage). */
export function parsePreferences(raw: unknown): Preferences {
	const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const overrides = (
		input.iconOverrides && typeof input.iconOverrides === 'object' ? input.iconOverrides : {}
	) as Record<string, unknown>;
	const iconOverrides: Preferences['iconOverrides'] = {};
	for (const slot of iconSlots) {
		const id = overrides[slot];
		if (isIconChoice(slot, id)) iconOverrides[slot] = id;
	}
	const iconScale = parseScale(input.iconScale, ICON_SCALE, DEFAULT_PREFERENCES.iconScale);
	return {
		themeId: isThemeId(input.themeId) ? input.themeId : DEFAULT_PREFERENCES.themeId,
		colors: parseColors(input.colors),
		styles: knownStyles(input.styles),
		bookLook: isBookLook(input.bookLook) ? input.bookLook : null,
		diceLook: isDiceLook(input.diceLook) ? input.diceLook : DEFAULT_PREFERENCES.diceLook,
		diceColour: isDiceColour(input.diceColour) ? input.diceColour : '',
		diceNumbers: isDiceColour(input.diceNumbers) ? input.diceNumbers : '',
		dicePictures: input.dicePictures === true,
		diceSet: typeof input.diceSet === 'string' ? input.diceSet : '',
		bookColors: parseBookColors(input.bookColors),
		fonts: parseFonts(input),
		creatorFonts: input.creatorFonts !== false,
		tapToSee: input.tapToSee === true,
		keepMessages: input.keepMessages === true,
		readAloud: input.readAloud === true,
		readingSpeed: parseScale(input.readingSpeed, READING_SPEED, DEFAULT_PREFERENCES.readingSpeed),
		textScale: parseScale(input.textScale, TEXT_SCALE, DEFAULT_PREFERENCES.textScale),
		letterSpacing: parseScale(
			input.letterSpacing,
			LETTER_SPACING,
			DEFAULT_PREFERENCES.letterSpacing
		),
		lineSpacing: parseScale(input.lineSpacing, LINE_SPACING, DEFAULT_PREFERENCES.lineSpacing),
		boldText: input.boldText === true,
		iconScale,
		characterIconScale: parseScale(
			input.characterIconScale,
			ICON_SCALE,
			DEFAULT_PREFERENCES.characterIconScale
		),
		textAlign: (TEXT_ALIGNS as readonly unknown[]).includes(input.textAlign)
			? (input.textAlign as TextAlign)
			: DEFAULT_PREFERENCES.textAlign,
		allowZoom:
			typeof input.allowZoom === 'boolean' ? input.allowZoom : DEFAULT_PREFERENCES.allowZoom,
		animations: (ANIMATIONS as readonly unknown[]).includes(input.animations)
			? (input.animations as Animations)
			: DEFAULT_PREFERENCES.animations,
		updateOrder: (UPDATE_ORDERS as readonly unknown[]).includes(input.updateOrder)
			? (input.updateOrder as UpdateOrder)
			: DEFAULT_PREFERENCES.updateOrder,
		openWhenReady: input.openWhenReady === true,
		compareSideBySide: input.compareSideBySide !== false,
		shaders: typeof input.shaders === 'boolean' ? input.shaders : DEFAULT_PREFERENCES.shaders,
		iconSet: isIconSetId(input.iconSet) ? input.iconSet : null,
		iconOverrides,
		tokenAppearance: parseTokenAppearance(input.tokenAppearance),
		assistance: parseAssistance(input.assistance),
		cornerLines: parseCornerLines(input.cornerLines),
		tileFace: (TILE_FACES as readonly unknown[]).includes(input.tileFace)
			? (input.tileFace as TileFace)
			: DEFAULT_PREFERENCES.tileFace,
		requireName:
			typeof input.requireName === 'boolean' ? input.requireName : DEFAULT_PREFERENCES.requireName,
		holdToReveal:
			typeof input.holdToReveal === 'boolean'
				? input.holdToReveal
				: DEFAULT_PREFERENCES.holdToReveal,
		slotMachine:
			typeof input.slotMachine === 'boolean' ? input.slotMachine : DEFAULT_PREFERENCES.slotMachine,
		tileOrderRandom:
			typeof input.tileOrderRandom === 'boolean'
				? input.tileOrderRandom
				: DEFAULT_PREFERENCES.tileOrderRandom,
		qrCentre: (QR_CENTRES as readonly unknown[]).includes(input.qrCentre)
			? (input.qrCentre as QrCentre)
			: DEFAULT_PREFERENCES.qrCentre,
		qrPictureWhole:
			typeof input.qrPictureWhole === 'boolean'
				? input.qrPictureWhole
				: DEFAULT_PREFERENCES.qrPictureWhole,
		qrPictureZoom: parseScale(input.qrPictureZoom, QR_PICTURE_ZOOM),
		qrPictureCorners: oneOf(QR_PICTURE_CORNERS, input.qrPictureCorners, 'rounded'),
		qrModules: oneOf(QR_MODULES, input.qrModules, 'square'),
		qrFinders: oneOf(QR_FINDERS, input.qrFinders, 'square'),
		games: parseGames(input.games),
		soundVolume: parseScale(input.soundVolume, SOUND_VOLUME, DEFAULT_PREFERENCES.soundVolume),
		ambienceOn: input.ambienceOn === true,
		ambienceLevel: parseScale(
			input.ambienceLevel,
			AMBIENCE_LEVEL,
			DEFAULT_PREFERENCES.ambienceLevel
		),
		nightAmbience: parseAmbience(input.nightAmbience),
		dayAmbience: parseAmbience(input.dayAmbience),
		momentSounds: parseMomentSounds(input.momentSounds),
		soundOutput: parseSoundOutput(input.soundOutput) ?? DEFAULT_PREFERENCES.soundOutput,
		speaker: typeof input.speaker === 'string' && input.speaker.length <= 256 ? input.speaker : '',
		deviceAmbience: input.deviceAmbience !== false,
		skippedSoundTags: parseSoundTags(input.skippedSoundTags),
		timerMode: (TIMER_MODES as readonly unknown[]).includes(input.timerMode)
			? (input.timerMode as TimerMode)
			: DEFAULT_PREFERENCES.timerMode,
		reminderRemoval: (REMINDER_REMOVALS as readonly unknown[]).includes(input.reminderRemoval)
			? (input.reminderRemoval as ReminderRemoval)
			: DEFAULT_PREFERENCES.reminderRemoval,
		countingReminders: (COUNTING_REMINDERS as readonly unknown[]).includes(input.countingReminders)
			? (input.countingReminders as CountingReminders)
			: DEFAULT_PREFERENCES.countingReminders,
		timerVibrate:
			typeof input.timerVibrate === 'boolean'
				? input.timerVibrate
				: DEFAULT_PREFERENCES.timerVibrate,
		timerKeepAwake:
			typeof input.timerKeepAwake === 'boolean'
				? input.timerKeepAwake
				: DEFAULT_PREFERENCES.timerKeepAwake,
		setupForPlayers: oneOf(SETUP_LOOKS, input.setupForPlayers, 'candles'),
		dayForPlayers: input.dayForPlayers !== false,
		coverPin: input.coverPin === true,
		streamerMode: input.streamerMode === true,
		timerPerPlayer:
			Number.isInteger(input.timerPerPlayer) &&
			(input.timerPerPlayer as number) >= DAY_SECONDS_PER_ALIVE_MIN &&
			(input.timerPerPlayer as number) <= DAY_SECONDS_PER_ALIVE_MAX
				? (input.timerPerPlayer as number)
				: DEFAULT_PREFERENCES.timerPerPlayer,
		timerMinutes: timerMinutesOf(input.timerMinutes),
		timerShowTime: input.timerShowTime === true,
		nominationsWithTown: input.nominationsWithTown === true,
		standIn: input.standIn !== false,
		savedReplies: parseSavedReplies(input.savedReplies)
	};
}

/** Per-role fonts the user picked. */
function parseFonts(input: Record<string, unknown>): Preferences['fonts'] {
	const fonts: Preferences['fonts'] = {};
	const saved = (input.fonts && typeof input.fonts === 'object' ? input.fonts : {}) as Record<
		string,
		unknown
	>;
	for (const role of FONT_ROLES) {
		const font = saved[role];
		if (isFontFor(role, font)) fonts[role] = font;
	}
	return fonts;
}

/** Whether a creator's font shows for this role: the user lets them, and picked none of their own. */
export const showsMadeFont = (prefs: Preferences, role: FontRole): boolean =>
	prefs.creatorFonts && prefs.fonts[role] === undefined;

/**
 * The font for every role: the user's choice, else the one the creator of what is on screen
 * chose (`made`, while the user lets them), else the theme's.
 */
export function resolveFonts(
	prefs: Preferences,
	theme: Theme,
	made: MadeFonts = {}
): Record<FontRole, FontId> {
	const creator: Partial<Record<FontRole, FontId>> = made;
	return Object.fromEntries(
		FONT_ROLES.map((role) => [
			role,
			(showsMadeFont(prefs, role) ? creator[role] : prefs.fonts[role]) ?? theme.fonts[role]
		])
	) as Record<FontRole, FontId>;
}

/** The saloon lettering: names drawn as logos, and the draw's chips (Trevor, 2026-12-31). */
const LETTERING_FONT: FontId = 'rye';
/** The letters that font has: Western European ones, and the marks a name may hold. */
const LETTERING_LETTERS = /^[ -~\u00a0-\u00ffŒœ‘’“”\u2013\u2014…]*$/;

/**
 * The font of a script's name drawn as its logo, and of the numbers on the draw's chips: the
 * headings' font when the user, the creator of what is on screen or the theme chose one, or when
 * the words have letters the saloon lettering lacks; else the saloon lettering.
 */
export function resolveLetteringFont(
	words: string,
	prefs: Preferences,
	theme: Theme,
	made?: MadeFonts
): FontId {
	const lettered = LETTERING_LETTERS.test(words.normalize('NFC'));
	return headingUnlessChosen(lettered ? LETTERING_FONT : undefined, prefs, theme, made);
}

/** Page and section titles are in the capitals of the logo's small line (Trevor, 2026-12-31). */
export const TITLE_FONT: FontId = 'josefin-sans';

/** The font of page and section titles: the sign's capitals until someone chose another. */
export function resolveTitleFont(prefs: Preferences, theme: Theme, made?: MadeFonts): FontId {
	return headingUnlessChosen(TITLE_FONT, prefs, theme, made);
}

/** The headings' font, with `standard` in place of the app's own where nobody chose one. */
function headingUnlessChosen(
	standard: FontId | undefined,
	prefs: Preferences,
	theme: Theme,
	made?: MadeFonts
): FontId {
	const own = theme.fonts.heading === getTheme(DEFAULT_THEME_ID).fonts.heading;
	const heading = (own && standard) || theme.fonts.heading;
	return resolveFonts(prefs, { ...theme, fonts: { ...theme.fonts, heading } }, made).heading;
}

/** Each part's style: the user's own pick, else the theme's, else the app's default. */
export function resolveStyles(prefs: Preferences, theme: Theme): ThemeStyles {
	return { ...DEFAULT_STYLES, ...theme.styles, ...prefs.styles };
}

export function resolveIconSet(prefs: Preferences, theme: Theme): IconSetId {
	return prefs.iconSet ?? theme.iconSet;
}

/** The base id for a slot before a weight is applied: override -> theme -> catalogue. */
export function resolveIconBase(slot: IconSlot, prefs: Preferences, theme: Theme): string {
	return prefs.iconOverrides[slot] ?? theme.icons[slot] ?? ICON_SLOTS[slot].choices[0];
}

/** The full Iconify id to draw for a slot, e.g. `dead` -> `ph:skull-fill`. */
export function resolveIcon(slot: IconSlot, prefs: Preferences, theme: Theme): string {
	const set = ICON_SETS.find((s) => s.id === resolveIconSet(prefs, theme)) ?? ICON_SETS[0];
	return withWeight(resolveIconBase(slot, prefs, theme), set.weight);
}
