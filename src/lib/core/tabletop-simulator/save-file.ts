/**
 * A Tabletop Simulator table made from one of our games (Trevor, 2026-12-25: export to and
 * import from Tabletop Simulator): a deck with a card for each character, a bag of reminder
 * tokens and notebook tabs for the rules. The format is its save file
 * (https://kb.tabletopsimulator.com/custom-content/save-file-format/), JSON it opens from
 * its `Mods/Workshop` folder. It holds no script: Tabletop Simulator runs nothing of ours, and
 * the people at the table play by hand. Pictures are links it loads itself (PNG or JPG).
 */

export interface TableCharacter {
	name: string;
	ability: string;
	/** Link to its card's picture. */
	face: string;
	/** Its reminder tokens: each one's words and the link to its picture. */
	reminders: readonly { name: string; picture: string }[];
	/** How many of its card are in the deck; left out, one. */
	copies?: number;
}

export interface TableGame {
	name: string;
	/** Link to the picture on the back of every card. */
	back: string;
	characters: readonly TableCharacter[];
	/** Notebook tabs, such as the rules and the night order. */
	notes: readonly { title: string; body: string }[];
}

/** Where the deck and the bag lie on the table: beside its middle, just above it. */
const DECK_AT = { x: -3, z: 0 };
const BAG_AT = { x: 3, z: 0 };
const ABOVE_TABLE = 1.5;

const transform = ({ x, z }: { x: number; z: number }, flipped = false) => ({
	posX: x,
	posY: ABOVE_TABLE,
	posZ: z,
	rotX: 0,
	rotY: 180,
	rotZ: flipped ? 180 : 0,
	scaleX: 1,
	scaleY: 1,
	scaleZ: 1
});

/** Six hex digits, as its object ids are, each different within one table. */
function guids(): () => string {
	let next = 0;
	return () => (++next).toString(16).padStart(6, '0');
}

/** The fields every object on the table has. */
const object = (name: string, guid: string, nickname = '', description = '') => ({
	Name: name,
	GUID: guid,
	Nickname: nickname,
	Description: description,
	ColorDiffuse: { r: 1, g: 1, b: 1 },
	Locked: false,
	Grid: true,
	Snap: true,
	Autoraise: true,
	Sticky: true,
	Tooltip: true
});

/**
 * The cards, each with a picture of its own: a sheet one card wide and one tall. A card's
 * number is its sheet's number times 100, plus its place on the sheet.
 */
function cards(game: TableGame, guid: () => string) {
	const sheets: Record<string, object> = {};
	const ids: number[] = [];
	const list = game.characters.flatMap((character, i) => {
		const sheet = {
			FaceURL: character.face,
			BackURL: game.back,
			NumWidth: 1,
			NumHeight: 1,
			BackIsHidden: true,
			UniqueBack: false
		};
		sheets[i + 1] = sheet;
		return Array.from({ length: character.copies ?? 1 }, () => {
			const id = (i + 1) * 100;
			ids.push(id);
			return {
				...object('Card', guid(), character.name, character.ability),
				Transform: transform(DECK_AT, true),
				// Face down, hovering shows no name or ability.
				HideWhenFaceDown: true,
				Hands: true,
				CardID: id,
				CustomDeck: { [i + 1]: sheet }
			};
		});
	});
	// A deck of one card is that card: Tabletop Simulator has no one-card decks.
	if (list.length < 2) return list;
	return [
		{
			...object('Deck', guid(), game.name),
			Transform: transform(DECK_AT, true),
			HideWhenFaceDown: true,
			Hands: false,
			DeckIDs: ids,
			CustomDeck: sheets,
			ContainedObjects: list
		}
	];
}

/** Every character's reminder tokens, together in one bag. */
function reminderBag(game: TableGame, guid: () => string) {
	const tokens = game.characters.flatMap((character) =>
		character.reminders.map((reminder) => ({
			...object('Custom_Token', guid(), reminder.name, character.name),
			Transform: transform(BAG_AT),
			CustomImage: {
				ImageURL: reminder.picture,
				CustomToken: { Thickness: 0.2, MergeDistancePixels: 15, Stackable: false }
			}
		}))
	);
	if (!tokens.length) return [];
	return [
		{
			...object('Bag', guid(), 'Reminders'),
			Transform: transform(BAG_AT),
			ContainedObjects: tokens
		}
	];
}

/** The save file's contents, ready to be written as JSON. */
export function tableSave(game: TableGame) {
	const guid = guids();
	return {
		SaveName: game.name,
		GameMode: game.name,
		TabStates: Object.fromEntries(
			game.notes.map(({ title, body }, id) => [
				id,
				{ title, body, color: 'Grey', visibleColor: { r: 0.5, g: 0.5, b: 0.5 }, id }
			])
		),
		ObjectStates: [...cards(game, guid), ...reminderBag(game, guid)],
		LuaScript: '',
		LuaScriptState: '',
		XmlUI: ''
	};
}
