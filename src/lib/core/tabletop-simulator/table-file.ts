/**
 * Reads a Tabletop Simulator table (Trevor, 2026-12-25: a mod's cards and pictures become a
 * draft game). Its save file says where pieces lie and what they look like, never which team a
 * card is on, who wakes when or how anyone wins
 * (https://kb.tabletopsimulator.com/custom-content/save-file-format/), so this gives the flat
 * pictures, each once, in the decks and bags they came from, with a guess at what each one is.
 * The person sorts the rest. Its scripts are never run or kept here; `scripted` only says that
 * it has some.
 */

/** What a picture is brought in as. */
export type PictureUse = 'character' | 'reminder' | 'out';

/** A picture on the table: a whole image, or one square of a sheet of cards. */
export interface TablePicture {
	/** The link and the square, so the same picture always has the same key. */
	key: string;
	url: string;
	/** Which square of the sheet it is, counted along each row from 0. */
	square?: { columns: number; rows: number; at: number };
	name: string;
	words: string;
	/** How many pieces on the table show it. */
	copies: number;
	use: PictureUse;
	/** The side a character is on; the file never says, so everyone starts good. */
	side: 'good' | 'evil';
	/** The key of the character whose reminder it is, when the names say. */
	of?: string;
}

export interface TableGroup {
	/** The deck's or the bag's own name, empty when it has none. */
	name: string;
	kind: 'deck' | 'bag' | 'loose' | 'backs';
	pictures: TablePicture[];
}

export interface TableFile {
	name: string;
	groups: TableGroup[];
	/** Its notebook tabs, where makers write their rules. */
	notes: { title: string; body: string }[];
	/** Pieces with no flat picture to bring in: 3D models, dice, blocks. */
	leftOut: number;
	/** Pieces whose picture is only on its maker's own computer. */
	unreachable: number;
	scripted: boolean;
}

/** Pieces read from one table. The largest mod read while building this has about 8,000. */
export const MAX_PIECES = 50_000;
/** Bags inside bags; nothing sensible is deeper. */
const MAX_DEPTH = 32;

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
const objects = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isObject) : []);
const whole = (value: unknown, otherwise: number): number =>
	typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : otherwise;

/** Its words without the colour and style marks it allows in them, such as [b] or [ff0000]. */
function text(value: unknown): string {
	if (typeof value !== 'string') return '';
	return value.replace(/\[(?:\/?(?:b|i|u|s|sub|sup)|[0-9a-f]{6}|-)\]/gi, '').trim();
}

/** The host Steam moved its pictures from still stands in older tables; it no longer answers. */
const OLD_HOST = 'cloud-3.steamusercontent.com';
const NEW_HOST = 'steamusercontent-a.akamaihd.net';

/** The https link of a picture, or nothing for one a browser can't open. */
export function pictureLink(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	// Tabletop Simulator marks a link it must fetch anew with this.
	const link = value.replace(/\{verifycache\}/gi, '').trim();
	if (!URL.canParse(link)) return undefined;
	const url = new URL(link);
	if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
	if (url.username || url.password) return undefined;
	if (url.hostname === OLD_HOST) url.hostname = NEW_HOST;
	url.protocol = 'https:';
	return url.href;
}

const CARDS = new Set(['Card', 'CardCustom']);
const DECKS = new Set(['Deck', 'DeckCustom']);
/** Flat pieces with a picture of their own, and what each one most likely is. */
const FLAT = new Map<string, PictureUse>([
	['Custom_Token', 'reminder'],
	['Custom_Tile', 'reminder'],
	['Custom_Token_Stack', 'reminder'],
	['Custom_Tile_Stack', 'reminder'],
	['Custom_Board', 'out'],
	['Figurine_Custom', 'out']
]);

/** Whether this JSON is a Tabletop Simulator table: nothing of ours has these fields. */
export function isTableFile(json: unknown): boolean {
	return isObject(json) && Array.isArray(json.ObjectStates) && typeof json.SaveName === 'string';
}

class Reader {
	readonly groups: TableGroup[] = [];
	private readonly byKey = new Map<string, TablePicture>();
	private readonly loose: TableGroup = { name: '', kind: 'loose', pictures: [] };
	private readonly backs: TableGroup = { name: '', kind: 'backs', pictures: [] };
	private pieces = 0;
	leftOut = 0;
	unreachable = 0;
	scripted = false;

	read(pieces: readonly Json[]) {
		for (const piece of pieces) this.piece(piece, this.loose, {}, 0);
		for (const group of [this.loose, this.backs])
			if (group.pictures.length) this.groups.push(group);
		this.matchReminders();
	}

	/** Whose each reminder is, where its words or its name start with a character's name. */
	private matchReminders() {
		const all = [...this.byKey.values()];
		// The longest name first, so "Fortune Teller" is never taken for a "Fortune".
		const characters = all
			.filter((p) => p.use === 'character' && p.name)
			.map((p) => ({ key: p.key, name: p.name.toLowerCase() }))
			.sort((a, b) => b.name.length - a.name.length);
		for (const picture of all) {
			if (picture.use !== 'reminder') continue;
			const said = [picture.words.toLowerCase(), picture.name.toLowerCase()];
			const whose = characters.find(({ name }) =>
				said.some((words) => words === name || words.startsWith(`${name} `))
			);
			if (whose) picture.of = whose.key;
		}
	}

	private piece(piece: Json, group: TableGroup, sheets: Json, depth: number) {
		if (++this.pieces > MAX_PIECES || depth > MAX_DEPTH) return;
		if (text(piece.LuaScript)) this.scripted = true;
		const kind = String(piece.Name ?? '');
		if (DECKS.has(kind)) return this.deck(piece, group, depth);
		if (CARDS.has(kind)) return this.card(piece, group, sheets);
		const use = FLAT.get(kind);
		const inside = objects(piece.ContainedObjects);
		if (use) {
			const image = isObject(piece.CustomImage) ? piece.CustomImage : {};
			this.add(group, use, image.ImageURL, undefined, piece);
		} else if (!inside.length) this.leftOut++;
		if (inside.length)
			this.within({ name: text(piece.Nickname), kind: 'bag' }, group, (bag) => {
				for (const each of inside) this.piece(each, bag, {}, depth + 1);
			});
	}

	private deck(deck: Json, around: TableGroup, depth: number) {
		const sheets = isObject(deck.CustomDeck) ? deck.CustomDeck : {};
		const cards = objects(deck.ContainedObjects);
		this.within({ name: text(deck.Nickname), kind: 'deck' }, around, (group) => {
			for (const card of cards) this.piece(card, group, sheets, depth + 1);
			// Older tables list only the numbers of a deck's cards.
			if (!cards.length && Array.isArray(deck.DeckIDs))
				for (const id of deck.DeckIDs.slice(0, MAX_PIECES))
					this.card({ CardID: id }, group, sheets);
		});
	}

	/** Fills a new group, which takes the name of the bag round it when it has none. */
	private within(
		of: Pick<TableGroup, 'name' | 'kind'>,
		around: TableGroup,
		fill: (group: TableGroup) => void
	) {
		const group: TableGroup = { ...of, name: of.name || around.name, pictures: [] };
		// Its place is held first, so a bag comes before the decks inside it.
		this.groups.push(group);
		fill(group);
		if (!group.pictures.length) this.groups.splice(this.groups.indexOf(group), 1);
	}

	/**
	 * A card's number is its sheet's number times 100 plus its square. Many cards leave out the
	 * sheet and rely on their deck's.
	 */
	private card(card: Json, group: TableGroup, sheets: Json) {
		const id = card.CardID;
		const number = typeof id === 'number' && id >= 0 ? Math.floor(id / 100) : -1;
		const own = isObject(card.CustomDeck) ? card.CustomDeck : {};
		const sheet = own[number] ?? sheets[number];
		// A card from the pack of playing cards every table has: no picture of its own.
		if (!isObject(sheet)) return void this.leftOut++;
		const columns = whole(sheet.NumWidth, 10);
		const rows = whole(sheet.NumHeight, 7);
		const at = (id as number) % 100;
		const square = columns * rows > 1 ? { columns, rows, at } : undefined;
		if (at >= columns * rows) return void this.leftOut++;
		this.add(group, 'character', sheet.FaceURL, square, card);
		// With a back for each card, the backs are a second sheet: not one picture to offer.
		if (sheet.UniqueBack !== true && pictureLink(sheet.BackURL))
			this.add(this.backs, 'out', sheet.BackURL, undefined, {});
	}

	private add(
		group: TableGroup,
		use: PictureUse,
		link: unknown,
		square: TablePicture['square'],
		piece: Json
	) {
		const url = pictureLink(link);
		if (!url) return void this.unreachable++;
		const key = square ? `${url} ${square.columns}x${square.rows} ${square.at}` : url;
		const name = text(piece.Nickname);
		const words = text(piece.Description);
		const known = this.byKey.get(key);
		if (known) {
			known.copies++;
			// Makers often name one copy of a card and not the others.
			known.name ||= name;
			known.words ||= words;
			return;
		}
		const picture: TablePicture = { key, url, square, name, words, copies: 1, use, side: 'good' };
		if (!square) delete picture.square;
		this.byKey.set(key, picture);
		group.pictures.push(picture);
	}
}

function notesOf(json: Json): TableFile['notes'] {
	const tabs = isObject(json.TabStates) ? Object.values(json.TabStates).filter(isObject) : [];
	return [
		{ title: '', body: text(json.Note) },
		...tabs.map((tab) => ({ title: text(tab.title), body: text(tab.body) }))
		// A note with no words in it is an arrow or a line drawn on the table.
	].filter((note) => /[\p{L}\p{N}]/u.test(note.body));
}

/** The table in this JSON, or nothing when it isn't one (`isTableFile`). */
export function readTableFile(json: unknown): TableFile | undefined {
	if (!isTableFile(json)) return undefined;
	const table = json as Json;
	const reader = new Reader();
	reader.scripted = Boolean(text(table.LuaScript));
	reader.read(objects(table.ObjectStates));
	return {
		// "None" is what Tabletop Simulator calls a table nobody named.
		name:
			[text(table.SaveName), text(table.GameMode)].find((name) => name && name !== 'None') ?? '',
		groups: reader.groups,
		notes: notesOf(table),
		leftOut: reader.leftOut,
		unreachable: reader.unreachable,
		scripted: reader.scripted
	};
}
