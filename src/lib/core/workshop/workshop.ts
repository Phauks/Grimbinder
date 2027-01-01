/**
 * The Workshop (Trevor, 2026-12-17: "a 'game store' ... like steam workshop"): games, game
 * modes, special rules, scripts and characters that people publish for anyone to find in Search
 * and download into their Library. Each item has its own page, a version number apart from its
 * last update, a count of downloads and favourites, and the other items it needs, which download
 * with it.
 *
 * What the app sends and gets back, and the checks both sides share. The items themselves live
 * in the shared data Worker (worker/workshop.ts), so production and every preview see one list.
 */
import { readDataPack } from '#lib/core/word-games/data-pack.ts';
import { MAX_SOUND_PACK_CHARS, readSoundPack } from '#lib/core/sound/sound-pack.ts';
import { readAchievementSet } from '#lib/core/achievements/achievement-set.ts';
import { holdsItsPictures, MAX_ART_PACK_CHARS, readArtPack } from '#lib/core/art/art-pack.ts';
import { readBackgroundFile } from '#lib/core/backgrounds/background-file.ts';
import { readLaurelFile } from '#lib/core/frames/laurel-file.ts';
import { readMotionFile } from '#lib/core/frames/motion-file.ts';
import { readThemeFile } from '#lib/core/themes/theme-file.ts';
import { MAX_CLOCK_CHARS, readClockFile } from '#lib/core/nomination-clock/clock-file.ts';
import { readConnectorFile } from '#lib/core/connectors/connector-file.ts';
import { readConverterFile } from '#lib/core/converters/converter-file.ts';
import { readUpdate, type VersionUpdate } from './workshop-version.ts';
import {
	readCreditAccounts,
	type CreditAccount,
	type CreditedAccount,
	type CreditRequest
} from './credited-accounts.ts';
import {
	foldName,
	holdsCredits,
	MAX_CREDITS_CHARS,
	readItemCredits,
	type PartCredits
} from './item-credits.ts';
import { type ItemPictures, MAX_PICTURES_CHARS, readPictures } from './workshop-pictures.ts';
import { tableKindOf } from '#lib/core/data/ruleset/table-kinds.ts';
import { isObject } from '#lib/core/data/validate.ts';
import { MAX_BUNDLE_ITEMS, needsMatchBundle, readBundleFile } from './bundle-file.ts';
import { isItemId } from './item-id.ts';
import {
	type ItemLanguages,
	type ListedLanguages,
	MAX_ITEM_LANGUAGES,
	readItemLanguages,
	withWords
} from './languages/item-languages.ts';
import { plainText } from './plain-text.ts';
import { type AiPart, type AiStatement, readAiParts } from './workshop-ai.ts';
import type { WorkshopIssues } from './workshop-issues.ts';
import {
	readName,
	type WorkshopInvitation,
	type WorkshopPerson,
	type WorkshopRole
} from './workshop-people.ts';
import type { WorkshopReviews } from './workshop-reviews.ts';
import { readAccess, type BetaCode, type WorkshopAccess } from './workshop-share.ts';
import { SHARED_KINDS, type SharedKind } from '#lib/core/modes/shared-file.ts';
import { readInfoTokenSet } from '#lib/core/data/info-token-sets.ts';

/** The Workshop's routes. Item ids go in the path; nothing private goes in a query string. */
export const WORKSHOP_API = '/api/workshop';
export const WORKSHOP_LIST_API = `${WORKSHOP_API}/items`;
export const WORKSHOP_PUBLISH_API = `${WORKSHOP_API}/publish`;
export const WORKSHOP_MINE_API = `${WORKSHOP_API}/mine`;

/**
 * What an item is: the kinds of file people share (`SHARED_KINDS`, which the Library holds and
 * `checkSharedFile` reads). What the Workshop does with each kind is its entry in `KIND_RULES`
 * below; the app's own per-kind registries are in `features/workshop/` (text, Library, page).
 */
export const WORKSHOP_KINDS = SHARED_KINDS;
export type WorkshopKind = SharedKind;

/**
 * The tags an author may pick, for each kind: words about the item itself, never about a table
 * or who plays at it (those are the public games lobby's, Trevor 2026-12-18). A kind with none
 * has no tags yet.
 */
export const WORKSHOP_TAGS = {
	game: ['Hidden roles', 'Word game', 'Party', 'Needs a Storyteller', 'No Storyteller'],
	'game-mode': ['Beginner friendly', 'Chaotic', 'Information heavy', 'Short games'],
	'special-rule': ['Beginner friendly', 'Chaotic', 'Information heavy', 'Short games'],
	script: [
		'Beginner friendly',
		'Teensy',
		'Chaotic',
		'Information heavy',
		'Homebrew characters',
		'No night deaths'
	],
	character: ['Beginner friendly', 'Chaotic', 'Information heavy'],
	collection: [],
	bundle: ['Beginner friendly', 'Big groups', 'Small groups', 'Short games'],
	'art-pack': ['Pixel art', 'Painted', 'Simple'],
	background: ['Moving', 'Still', 'Dark', 'Calm'],
	'sound-pack': [],
	'data-pack': [],
	achievements: [],
	laurel: [],
	'laurel-motion': [],
	'info-tokens': [],
	theme: ['Dark', 'Light', 'Colourful', 'Calm'],
	'nomination-clock': ['Painted', 'Simple', 'Dark', 'Light'],
	connector: [],
	converter: []
} as const satisfies Record<WorkshopKind, readonly string[]>;
export type WorkshopTag = (typeof WORKSHOP_TAGS)[WorkshopKind][number];

/** The tags a kind's items may carry. */
export function tagsOf(kind: WorkshopKind): readonly WorkshopTag[] {
	return WORKSHOP_TAGS[kind];
}

export const MAX_NAME = 60;
export const MAX_ABOUT = 2000;
export const MAX_NOTES = 500;
export const MAX_TAGS = 4;
export const MAX_NEEDS = 20;
/** The most items a `kind` item may need: a collection needs everything it holds. */
export const maxNeeds = (kind: WorkshopKind): number => KIND_RULES[kind].maxNeeds ?? MAX_NEEDS;
/** The largest file one version may hold, in bytes of its JSON (`fileBytes`). */
export const MAX_FILE = 512_000;

/** The largest file a `kind` item's version may hold, in bytes of its JSON. */
export function maxFile(kind: WorkshopKind): number {
	return KIND_RULES[kind].maxBytes ?? MAX_FILE;
}
/** A file's size as `maxFile` counts it: its JSON in UTF-8, without the spaces between. */
export const fileBytes = (file: unknown): number =>
	new TextEncoder().encode(JSON.stringify(file)).length;
/** The largest tests file one version may hold, in characters of JSON. */
export const MAX_TESTS = 256_000;
/**
 * The longest request to publish: the largest file of any kind, its tests, words, languages and
 * pictures.
 */
export const maxPublish = (): number =>
	Math.max(...WORKSHOP_KINDS.map(maxFile)) +
	MAX_TESTS +
	MAX_ITEM_LANGUAGES +
	MAX_ABOUT +
	MAX_NOTES +
	MAX_PICTURES_CHARS +
	MAX_CREDITS_CHARS +
	10_000;
/**
 * The most items one account may have published. 200, not 100, since what leaves the app is
 * published by one account (Trevor, 2026-12-26: "Move all").
 */
export const MAX_ITEMS_PER_AUTHOR = 200;
/** Versions whose files are kept; older ones keep their notes only. */
export const KEPT_FILES = 10;

/** A game's id, as rulesets and game files write it, or a Workshop game's item id. */
const GAME_ID = /^[a-z0-9-]{1,60}$/;

export { isItemId };

/** Players an item suits, when it says. */
export interface WorkshopPlayers {
	min: number;
	max: number;
}

/** What an author sends to publish a new item, or a new version of one of theirs. */
export interface WorkshopPublish {
	/** The item this is a new version of; left out for a new item. */
	id?: string;
	kind: WorkshopKind;
	name: string;
	about: string;
	/** The game it is for: a ruleset id or a Workshop game's item id. Left out for a game. */
	game?: string;
	players?: WorkshopPlayers;
	tags: WorkshopTag[];
	/** What of it AI made; empty when no AI was used. Every publish says. */
	ai: AiPart[];
	/** What's new in this version. */
	notes: string;
	/** Who it shows to; kept as it is when someone who doesn't manage the item publishes. */
	access: WorkshopAccess;
	/** A new version for beta testers only, until it is released; never a new item. */
	beta?: boolean;
	/** Who needs a new version, which its number says; an item's first is always 1.0. */
	update: VersionUpdate;
	/** Item ids it needs, which download with it. */
	needs: string[];
	/** The item itself, as the Library would save it to a file. */
	file: unknown;
	/**
	 * Its own tests, a tests file (M100, src/lib/core/item-tests/format.ts), kept beside
	 * the file and never part of it. Left out when the author has none.
	 */
	tests?: unknown;
	/** Its logo and pictures; left out, a new version keeps the item's own. */
	pictures?: ItemPictures;
	/**
	 * Who made it and its parts, kept beside the item as its pictures are and never in its file;
	 * left out, a new version keeps the item's own.
	 */
	credits?: PartCredits[];
	/**
	 * The language it is written in and its words in others, kept beside the file as its tests
	 * are. Left out, the item doesn't say.
	 */
	languages?: ItemLanguages;
}

/** What Publish sends: the item and the checksum of what it carries (`workshopChecksum`). */
export interface WorkshopPublishRequest extends WorkshopPublish {
	checksum: string;
	/**
	 * The version of the item this one takes the place of: the one the author started from, or a
	 * newer one they were told of. 0 when their device doesn't know, which other people's versions
	 * alone stop. Left out, as an API key may, nothing is checked.
	 */
	over?: number;
	/** Whose account each credited name is; left out, they stay as they were. */
	accounts?: CreditAccount[];
	/** A new item goes up as this team, which the account is on; as the account when left out. */
	as?: string;
}

/** One item, as Search lists it. */
export interface WorkshopItem {
	id: string;
	kind: WorkshopKind;
	name: string;
	about: string;
	game?: string;
	players?: WorkshopPlayers;
	tags: WorkshopTag[];
	/** Whether AI was used to make it; left out for one published before Publish asked. */
	ai?: AiStatement;
	/** The languages it is in; left out for one whose author never said. */
	languages?: ListedLanguages;
	/** The author's username when they last published. */
	author: string;
	/** The newest version for everyone, which `versionLabel` writes out (workshop-version.ts). */
	version: number;
	/** Milliseconds since the epoch. */
	published: number;
	updated: number;
	downloads: number;
	favourites: number;
	/** What it gained in the last week, for Trending; only in Search's list, when it gained any. */
	lately?: { downloads: number; favourites: number };
	access: WorkshopAccess;
	needs: string[];
	/** The hash of its logo, loaded at `picturePath`. */
	logo?: string;
	/** Its other pictures' hashes; not in Search's list, and left out when it never had any said. */
	pictures?: string[];
	/** Who made it and its parts; not in Search's list, and left out when it never had any said. */
	credits?: PartCredits[];
	/** A character's type, as the engine names it (`townsfolk`), for Search's Type filter. */
	type?: string;
	/**
	 * How many characters a Character Collection holds, a collection items, an art pack pictures, a set achievements or cards, or
	 * a sound pack sounds.
	 */
	count?: number;
	/** A game the app always runs, so it has no Storyteller. */
	byApp?: true;
	/** When an admin picked it for the top of Discover; left out while it isn't picked. */
	picked?: number;
}

/** What Search filters a kind by beyond its game and tags, read from the newest file. */
export type WorkshopFacets = Pick<WorkshopItem, 'type' | 'count' | 'byApp'>;

/** One version's number, date and notes. */
export interface WorkshopVersion {
	version: number;
	at: number;
	notes: string;
	/** Its file is still kept, so it can be downloaded. */
	kept: boolean;
	/** Published to beta testers, and not released to everyone; only they see it. */
	beta?: true;
	/** Who published it: the owner or someone who works on the item. Unset on older versions. */
	by?: string;
	/** The checksum of its file and tests (`workshopChecksum`), while they are kept. */
	checksum?: string;
}

/** `GET /api/workshop/items/<id>`: an item's page. */
export interface WorkshopPage {
	item: WorkshopItem;
	/** Newest first. */
	versions: WorkshopVersion[];
	/** What it needs, as far as each is still published. */
	needs: WorkshopItem[];
	/** The signed-in account has it among their favourites. */
	favourite: boolean;
	/** What the signed-in account is to it; left out for anyone who doesn't work on it. */
	role?: WorkshopRole;
	/** Its collaborators; whoever may invite also sees those who haven't accepted, and everyone else added. */
	people: WorkshopPerson[];
	/** The accounts of people it credits who accepted; whoever works on it also sees those asked. */
	credited: CreditedAccount[];
	/** The signed-in account is one of them. */
	creditsYou?: true;
	/** The reader gets its beta versions: they work on it, were added as a tester or have its code. */
	tester: boolean;
	/** It has a beta code, so whoever was given one can enter it here. */
	takesCode?: true;
	/**
	 * Whoever works on it can edit its draft with the others who do (core/drafts/): there are
	 * some, and it is a kind that several people can edit at once.
	 */
	together?: true;
	/** Its beta code, for whoever manages it. */
	betaCode?: BetaCode;
	reviews: WorkshopReviews;
	issues: WorkshopIssues;
	/** An admin hid it after a report: only who works on it and admins see its page, and nobody can download it. */
	hidden: boolean;
}

/** `GET /api/workshop/items`: every listed item, most downloaded first. */
export interface WorkshopList {
	items: WorkshopItem[];
}

/**
 * `POST /api/workshop/items/<id>/download`: the newest version's file, counted as a download;
 * `GET /api/workshop/items/<id>/file`: the same, uncounted, for a script's details in Search.
 */
export interface WorkshopDownload {
	id: string;
	version: number;
	file: unknown;
	/** The version's tests file, when its author published one. */
	tests?: unknown;
	/** Its words in other languages, when its author added any. */
	languages?: ItemLanguages;
	/** Who made it and its parts, which the app writes into the characters and sounds. */
	credits?: PartCredits[];
	/** Only some people may get it: a private item, or a beta version. */
	limited?: true;
	/**
	 * The checksum of `file`, `tests` and `languages` (`workshopChecksum`), taken when the version was
	 * published; the app checks it before anything reaches the Library.
	 */
	checksum: string;
}

/** `GET /api/workshop/mine`: what the signed-in account published, works on and favourited. */
/** `POST /api/workshop/items/<id>/favourite` answer. */
export interface FavouriteResult {
	favourite: boolean;
	/** How many people have it as a favourite now. */
	favourites: number;
}

export interface WorkshopMine {
	published: WorkshopItem[];
	/** Other accounts' items it works on, as a collaborator or on their team. */
	shared: WorkshopItem[];
	/** Other accounts' items it was added to, to download or test. */
	given: WorkshopItem[];
	favourites: string[];
	/** The teams it is on, by username, which it may publish as. */
	teams: string[];
	invitations: (WorkshopInvitation | CreditRequest)[];
	/** The newest beta version waiting for its release, by the id of an item it works on. */
	betas: Record<string, number>;
	/** Who accepted working on each published item, by item id: whom it can be handed over to. */
	collaborators: Record<string, string[]>;
	/** The accounts on the credits of each item it works on, asked ones too, by item id. */
	credited: Record<string, CreditedAccount[]>;
}

export type WorkshopPublishResult =
	| { ok: true; id: string; version: number }
	| {
			ok: false;
			reason:
				| 'not-found'
				| 'not-yours'
				| 'kind-changed'
				/** As many items as an account may have. */
				| 'full'
				/** No space left for its file. */
				| 'no-room'
				| 'needs-missing'
				| 'needs-private'
				/** A picture the Workshop couldn't read, or no longer has. */
				| 'picture'
				/** It credits someone whose name was taken off it. */
				| 'taken-off';
	  }
	/** Version `newest`, which `by` published, came after the one the author started from. */
	| { ok: false; reason: 'newer'; newest: number; by: string }
	/** `who` isn't a username it can credit: nobody's, or someone who can't be asked. */
	| { ok: false; reason: 'who'; who: string };

/** The version of an item someone gets: its newest beta when they follow it and may, else Latest. */
export function newestFor(page: WorkshopPage, beta: boolean): number {
	const { item, tester, versions } = page;
	return beta && tester ? Math.max(item.version, versions[0]?.version ?? 0) : item.version;
}

/** An item's own page in the app. */
export function workshopItemHref(id: string): string {
	return `/workshop/${id}`;
}

/** What a path below an item does: `hide` is for admins (Trevor, 2026-12-18: reports and takedowns). */
export type WorkshopAction =
	| 'download'
	| 'file'
	| 'connector'
	/** A script a collection links to, where only our server can ask its site. */
	| 'linked'
	/** What its picture shows of it in use (`close-up.ts`). */
	| 'close-up'
	| 'favourite'
	| 'review'
	| 'remove-review'
	| 'people'
	| 'share'
	| 'release'
	| 'code'
	| 'ai'
	/** An admin takes someone's name off its credits. */
	| 'uncredit'
	| 'remove'
	| 'hide'
	/** An admin puts it at the top of Discover (Trevor, 2026-12-26). */
	| 'pick'
	/** A creator's numbers, for who works on the item. */
	| 'numbers';

/** Actions that read one version's file, the newest or a kept older one. */
const VERSIONED: readonly WorkshopAction[] = [
	'download',
	'file',
	'connector',
	'linked',
	'close-up'
];

/** A path below an item: what it does and, for a download or a look, which version. */
export interface ItemTarget {
	id: string;
	action?: WorkshopAction;
	/** One kept version's file rather than the newest (version locking, Trevor 2026-12-18). */
	version?: number;
}

/** The path of one item, or of one of its actions; a version only goes with an action that reads a file. */
export function itemPath(id: string, action?: WorkshopAction, version?: number): string {
	const at = version !== undefined && action !== undefined && VERSIONED.includes(action);
	return `${WORKSHOP_LIST_API}/${id}${at ? `/versions/${version}` : ''}${action ? `/${action}` : ''}`;
}

/** The item id, action and version a path names, for the Worker; undefined for any other path. */
export function parseItemPath(path: string): ItemTarget | undefined {
	const match =
		/^\/api\/workshop\/items\/([a-z0-9]{10})(?:\/versions\/([1-9]\d{0,9})\/(download|file|connector|linked|close-up)|(?:\/(download|file|connector|linked|close-up|favourite|review|remove-review|people|share|release|code|ai|uncredit|remove|hide|pick|numbers))?)$/.exec(
			path
		);
	if (!match) return undefined;
	if (match[2]) {
		return { id: match[1], action: match[3] as WorkshopAction, version: Number(match[2]) };
	}
	const action = match[4] as WorkshopAction | undefined;
	return action ? { id: match[1], action } : { id: match[1] };
}

function readPlayers(value: unknown): WorkshopPlayers | undefined | false {
	if (value === undefined) return undefined;
	if (!isObject(value)) return false;
	const { min, max } = value;
	const whole = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1;
	if (!whole(min) || !whole(max) || min > max || max > 99) return false;
	return { min, max };
}

/** What the Workshop knows of one kind of item. */
interface KindRules {
	/** Whether a file has this kind's shape: the first check, before `checkSharedFile`. */
	fits(file: unknown): boolean;
	/** What Search filters an item of this kind by, read from its file. */
	facets?(file: Record<string, unknown>): WorkshopFacets;
	/**
	 * It fits any game, so it may name a game or none: a background fits any board, a sound pack
	 * any game's moments, a laurel any seat, a theme the whole app and a nomination clock any board.
	 */
	anyGame?: true;
	/** The largest file a version may hold, when not `MAX_FILE`. */
	maxBytes?: number;
	/** The most items one may need, when not `MAX_NEEDS`. */
	maxNeeds?: number;
	/** Whether the items a version needs suit its file; any do when left out. */
	needsFit?(needs: readonly string[], file: unknown): boolean;
}

/** An object with a string `id`: what a game, mode, rule or character file is at least. */
const hasId = (file: unknown): file is Record<string, unknown> =>
	isObject(file) && typeof file.id === 'string';

const listed = (list: unknown): WorkshopFacets =>
	Array.isArray(list) ? { count: list.length } : {};

/** Whether the app always runs a game with these parts: it says so, or has a screen of its own. */
const runByApp = (parts: unknown): boolean =>
	tableKindOf(parts) !== undefined ||
	(isObject(parts) && isObject(parts.host) && parts.host.by === 'app');

/** A character type id as files write it. */
const TYPE_ID = /^[a-z][a-z-]{0,29}$/;

/**
 * Each kind's rules, one entry per kind: a new kind is one entry here (and one in each of the
 * app's registries), never another branch in the functions that read them.
 */
const KIND_RULES: Readonly<Record<WorkshopKind, KindRules>> = {
	// A game file sets the game's parts.
	game: {
		fits: (file) => hasId(file) && isObject(file.game),
		facets: ({ game }) => (runByApp(game) ? { byApp: true } : {})
	},
	// A game mode or special rule names the games it fits; a mode may also set parts of its game.
	'game-mode': {
		fits: (file) => hasId(file) && (file.game === undefined || Array.isArray(file.games))
	},
	'special-rule': { fits: (file) => hasId(file) && file.game === undefined },
	script: { fits: (file) => Array.isArray(file) && file.length > 0 },
	character: {
		fits: hasId,
		facets: (file) =>
			typeof file.team === 'string' && TYPE_ID.test(file.team) ? { type: file.team } : {}
	},
	// A collection lists official characters by id and its own characters whole.
	collection: {
		fits: (file) =>
			hasId(file) &&
			Array.isArray(file.characters) &&
			file.characters.every(
				(c) => (typeof c === 'string' && c !== '') || (isObject(c) && typeof c.id === 'string')
			),
		facets: (file) => listed(file.characters)
	},
	bundle: {
		// One published holds something; an empty one stays in the Library.
		fits: (file) => {
			const read = readBundleFile(file);
			return read.ok && read.file.items.length + (read.file.scripts?.length ?? 0) > 0;
		},
		facets: (file) =>
			listed([file.items, file.scripts].flatMap((list) => (Array.isArray(list) ? list : []))),
		anyGame: true,
		maxNeeds: MAX_BUNDLE_ITEMS,
		needsFit: needsMatchBundle
	},
	'art-pack': {
		// A Workshop pack holds its pictures, so its checksum covers them (security review W2).
		fits: (file) => {
			const read = readArtPack(file);
			return read.ok && holdsItsPictures(read.pack);
		},
		facets: (file) => (isObject(file.pictures) ? { count: Object.keys(file.pictures).length } : {}),
		maxBytes: MAX_ART_PACK_CHARS
	},
	background: { fits: (file) => readBackgroundFile(file).ok, anyGame: true },
	'sound-pack': {
		fits: (file) => readSoundPack(file).ok,
		facets: (file) => listed(file.sounds),
		maxBytes: MAX_SOUND_PACK_CHARS,
		anyGame: true
	},
	'data-pack': {
		fits: (file) => readDataPack(file).ok,
		// Its words and questions together.
		facets: (file) => {
			const read = readDataPack(file);
			if (!read.ok) return {};
			const { words = [], questions = [] } = read.pack;
			const count =
				words.reduce((sum, list) => sum + list.words.length, 0) +
				questions.reduce((sum, kind) => sum + kind.questions.length, 0);
			return { count };
		},
		anyGame: true
	},
	achievements: {
		fits: (file) => readAchievementSet(file).ok,
		facets: (file) => listed(file.achievements)
	},
	laurel: { fits: (file) => readLaurelFile(file).ok, anyGame: true },
	'laurel-motion': { fits: (file) => readMotionFile(file).ok, anyGame: true },
	'info-tokens': {
		fits: (file) => readInfoTokenSet(file).ok,
		facets: (file) => listed(file.cards)
	},
	theme: { fits: (file) => readThemeFile(file).ok, anyGame: true },
	'nomination-clock': {
		fits: (file) => readClockFile(file).ok,
		maxBytes: MAX_CLOCK_CHARS,
		anyGame: true
	},
	connector: { fits: (file) => readConnectorFile(file).ok },
	converter: {
		fits: (file) => readConverterFile(file).ok,
		facets: (file) => (isObject(file.pairs) ? { count: Object.keys(file.pairs).length } : {}),
		anyGame: true
	}
};

/** Whether an item of `kind` fits any game, so it may name a game or none. */
export const fitsAnyGame = (kind: WorkshopKind): boolean => KIND_RULES[kind].anyGame === true;

/** Whether `file` has the shape of a `kind` file: a script is a list, the rest are objects. */
export function fitsKind(kind: WorkshopKind, file: unknown): boolean {
	return KIND_RULES[kind].fits(file);
}

/** What Search filters `file` by: a character's type, a collection's or art pack's size. */
export function itemFacets(kind: WorkshopKind, file: unknown): WorkshopFacets {
	const facets = KIND_RULES[kind].facets;
	return facets && isObject(file) ? facets(file) : {};
}

/**
 * The publish request in `body`, checked; undefined when any part is missing or wrong. The
 * file's contents are read by the app's own checks too: the app before publishing and before
 * the Library, the Worker before it stores it (`worker/workshop-check.ts`). Here only its shape
 * and size.
 */
export function readPublish(body: unknown): WorkshopPublishRequest | undefined {
	if (!isObject(body)) return undefined;
	const kind = WORKSHOP_KINDS.find((k) => k === body.kind);
	const name = plainText(body.name, MAX_NAME);
	const about = plainText(body.about, MAX_ABOUT);
	const notes = plainText(body.notes, MAX_NOTES);
	if (!kind || !name || about === undefined || notes === undefined) return undefined;
	if (body.id !== undefined && !isItemId(body.id)) return undefined;
	const ai = readAiParts(body.ai);
	const access = readAccess(body.access);
	const update = readUpdate(body.update);
	if (!ai || !access || !update || (body.beta !== undefined && typeof body.beta !== 'boolean'))
		return undefined;
	// A beta is a version of something people already have.
	if (body.beta === true && body.id === undefined) return undefined;

	// A game names none; a kind that fits any game may name one or none.
	const game = body.game;
	const gameValid = typeof game === 'string' && GAME_ID.test(game);
	if (
		kind === 'game'
			? game !== undefined
			: fitsAnyGame(kind)
				? game !== undefined && !gameValid
				: !gameValid
	) {
		return undefined;
	}
	const players = readPlayers(body.players);
	if (players === false) return undefined;

	const tags = body.tags;
	if (!Array.isArray(tags) || tags.length > MAX_TAGS || new Set(tags).size !== tags.length) {
		return undefined;
	}
	if (!kind || !tags.every((tag) => (tagsOf(kind) as readonly unknown[]).includes(tag))) {
		return undefined;
	}

	const needs = body.needs;
	if (!Array.isArray(needs) || needs.length > maxNeeds(kind) || !needs.every(isItemId)) {
		return undefined;
	}
	if (new Set(needs).size !== needs.length || (body.id !== undefined && needs.includes(body.id))) {
		return undefined;
	}

	if (!fitsKind(kind, body.file) || fileBytes(body.file) > maxFile(kind)) {
		return undefined;
	}
	if (KIND_RULES[kind].needsFit?.(needs, body.file) === false) return undefined;
	if (body.tests !== undefined && !fitsTests(body.tests)) return undefined;
	const pictures = body.pictures === undefined ? undefined : readPictures(body.pictures);
	if (body.pictures !== undefined && !pictures) return undefined;
	const credits = body.credits === undefined ? undefined : readItemCredits(body.credits);
	if ((body.credits !== undefined && !credits) || holdsCredits(body.file)) return undefined;
	const accounts = body.accounts === undefined ? undefined : readCreditAccounts(body.accounts);
	// An account is only ever one of the people credited.
	const named = new Set(credits?.flatMap(({ people }) => people.map((p) => foldName(p.name))));
	if (body.accounts !== undefined && !accounts?.every((a) => named.has(foldName(a.name)))) {
		return undefined;
	}
	const languages = body.languages === undefined ? undefined : readItemLanguages(body.languages);
	if (body.languages !== undefined && !languages) return undefined;
	if (typeof body.checksum !== 'string' || !CHECKSUM.test(body.checksum)) return undefined;
	const as = readName(body.as);
	// Only a new item chooses whose it is; a new version stays its owner's.
	if (body.as !== undefined && (!as || body.id !== undefined)) return undefined;
	const over = body.over;
	if (
		over !== undefined &&
		(!Number.isSafeInteger(over) || (over as number) < 0 || body.id === undefined)
	)
		return undefined;

	return {
		...(body.id === undefined ? {} : { id: body.id as string }),
		kind,
		name,
		about,
		...(typeof game === 'string' ? { game } : {}),
		...(players ? { players } : {}),
		tags: tags as WorkshopTag[],
		ai,
		notes,
		access,
		...(body.beta === true ? { beta: true } : {}),
		update,
		needs: needs as string[],
		file: body.file,
		...(body.tests === undefined ? {} : { tests: body.tests }),
		...(pictures ? { pictures } : {}),
		...(credits ? { credits } : {}),
		...(accounts ? { accounts } : {}),
		...(languages ? { languages } : {}),
		checksum: body.checksum,
		...(over === undefined ? {} : { over: over as number }),
		...(as ? { as } : {})
	};
}

/**
 * Whether `tests` is shaped like a tests file and small enough to keep: an object whose `tests`
 * is a list of objects. What each test says is the app's to check when it runs them.
 */
export function fitsTests(tests: unknown): boolean {
	if (!isObject(tests) || !Array.isArray(tests.tests) || !tests.tests.every(isObject)) return false;
	return JSON.stringify(tests).length <= MAX_TESTS;
}

/**
 * Every item `id` needs, and everything those need, once each and never `id` itself, in the
 * order they should download (what is needed comes before what needs it). `needsOf` gives an
 * item's own needs, or undefined when it is no longer published; those are left out.
 */
export function allNeeds(id: string, needsOf: (id: string) => string[] | undefined): string[] {
	const order: string[] = [];
	const seen = new Set<string>([id]);
	const visit = (from: string) => {
		for (const need of needsOf(from) ?? []) {
			if (seen.has(need)) continue;
			seen.add(need);
			if (needsOf(need) === undefined) continue;
			visit(need);
			order.push(need);
		}
	};
	visit(id);
	return order;
}

/** A checksum's shape: the hash's name, then its 64 hex digits. */
const CHECKSUM = /^sha256-[0-9a-f]{64}$/;

/**
 * `value` as JSON with every object's keys in order, so the same data always gives the same
 * text, whichever order a sender wrote its keys in.
 */
export function canonicalJson(value: unknown): string {
	if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
	if (isObject(value)) {
		const keys = Object.keys(value)
			.filter((key) => value[key] !== undefined)
			.sort();
		return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
	}
	return JSON.stringify(value) ?? 'null';
}

/**
 * The checksum of one version (Trevor, 2026-12-18: "all downloads should have a checksum"):
 * SHA-256 of its file, tests and translations as canonical JSON. Publish sends it, the Workshop checks and
 * keeps it, and the app checks a download against it before anything reaches the Library.
 */
export async function workshopChecksum(
	file: unknown,
	tests?: unknown,
	languages?: ItemLanguages
): Promise<string> {
	// A part with nothing in it isn't in the sum, and `canonicalJson` leaves those out.
	const text = canonicalJson({ file, tests, languages: withWords(languages) });
	const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	return `sha256-${[...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}
