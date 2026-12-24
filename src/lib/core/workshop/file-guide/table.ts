/** Info token sets, achievements and connectors. */
import { SHARED_KINDS } from '#lib/core/modes/shared-kinds.ts';
import {
	BUNDLE_KIND,
	MAX_BUNDLE_ITEMS,
	MAX_BUNDLE_NAME,
	type BundleFile,
	type BundleItem
} from '../bundle-file.ts';
import {
	ACHIEVEMENTS_FORMAT,
	ACHIEVEMENTS_KIND,
	MAX_ACHIEVEMENT_ABOUT,
	MAX_ACHIEVEMENT_NAME,
	MAX_ACHIEVEMENTS,
	MAX_GAMES,
	MAX_SET_ABOUT,
	MAX_SET_AUTHOR,
	MAX_SET_NAME
} from '#lib/core/achievements/achievement-set.ts';
import type {
	Achievement,
	AchievementSet,
	Check,
	CheckKind,
	GameFacts
} from '#lib/core/achievements/types.ts';
import {
	MAX_CONNECTOR_BYTES,
	MAX_CONNECTOR_NAME,
	MAX_CONNECTOR_SCRIPTS,
	MAX_CONNECTOR_URL,
	type ConnectorFile
} from '#lib/core/connectors/connector-file.ts';
import {
	MAX_CARD_TEXT,
	MAX_CHOICE_TEXT,
	MAX_CHOICES,
	type SetCard
} from '#lib/core/data/info-token-cards.ts';
import {
	INFO_TOKEN_GROUPS,
	MAX_ASKED_CHARACTERS,
	type InfoTokenAsks
} from '#lib/core/data/info-token-format.ts';
import {
	INFO_TOKEN_SET_FORMAT,
	INFO_TOKEN_SET_KIND,
	MAX_SET_CARDS,
	type InfoTokenSet
} from '#lib/core/data/info-token-sets.ts';
import {
	aboutRow,
	authorRow,
	formatRow,
	GAME_ROW,
	ID_ROW,
	kindRow,
	many,
	nameRow,
	one,
	rows,
	type FileGuide
} from './guide.ts';

export const INFO_TOKENS_GUIDE: FileGuide = {
	about: 'Cards to show a player, listed beside the game’s own.',
	notes: [
		'A set is for one game. Several sets can be in play at once, and their cards join the game’s own under Questions, Actions and Info.',
		'A card holds words and what it asks for. The Storyteller fills that in as the card is shown.'
	],
	limits: [{ name: 'Cards', value: `1 to ${MAX_SET_CARDS}` }],
	objects: [
		one(
			'',
			'The set itself.',
			rows<InfoTokenSet>({
				kind: kindRow(INFO_TOKEN_SET_KIND),
				format: formatRow(INFO_TOKEN_SET_FORMAT),
				id: ID_ROW,
				name: nameRow(MAX_SET_NAME),
				game: GAME_ROW,
				author: authorRow(MAX_SET_AUTHOR),
				about: aboutRow(MAX_SET_ABOUT),
				cards: { type: 'list of cards', about: 'The cards, in the order they are listed.' }
			})
		),
		many(
			'cards',
			'One card.',
			rows<Omit<SetCard, 'source' | 'characterId' | 'nowrap'>>({
				id: { type: 'text', about: 'Its own within the set.' },
				text: { type: 'text', about: `The card’s words, ${MAX_CARD_TEXT} characters at most.` },
				group: {
					type: 'text',
					about: 'The section it is listed in.',
					values: INFO_TOKEN_GROUPS
				},
				font: { type: 'font id', optional: true, about: 'One of the app’s fonts, for its words.' },
				asks: {
					type: 'object',
					optional: true,
					about: 'What the Storyteller fills in before showing it.'
				},
				answerOnly: {
					type: 'true',
					optional: true,
					about: 'Shows only the answer filled in, without the card’s words.'
				},
				characterIds: {
					type: 'list of character ids',
					optional: true,
					about:
						'The characters it belongs to. It is offered only while one of them is in play. Left out, it is always offered.'
				}
			})
		),
		one(
			'cards.asks',
			'What a card asks for: characters, a value or both.',
			rows<InfoTokenAsks>({
				characters: {
					type: `1 to ${MAX_ASKED_CHARACTERS}`,
					optional: true,
					about: 'The most characters to pick.'
				},
				exactly: { type: 'true', optional: true, about: 'Needs that many characters, no fewer.' },
				fewest: {
					type: 'whole number',
					optional: true,
					about: 'The fewest characters to pick, when fewer than the most will do.'
				},
				notInPlay: {
					type: 'true',
					optional: true,
					about: 'The characters are ones not in play, so one in play is never picked.'
				},
				value: {
					type: 'object',
					optional: true,
					about: `What to fill in: { "kind": "text" }, { "kind": "number", "min": 0, "max": 5 }, or { "kind": "choices", "options": […] } with 2 to ${MAX_CHOICES} answers of ${MAX_CHOICE_TEXT} characters at most.`
				}
			})
		)
	],
	example: {
		kind: INFO_TOKEN_SET_KIND,
		format: INFO_TOKEN_SET_FORMAT,
		id: 'table-cards',
		name: 'Table cards',
		game: 'werewolf',
		cards: [
			{ id: 'sure', text: 'Are you sure?', group: 'questions' },
			{
				id: 'pick',
				text: 'Pick one',
				group: 'actions',
				asks: { value: { kind: 'choices', options: ['Red', 'Blue'] } }
			}
		]
	}
};

type CheckOf<K extends CheckKind> = Extract<Check, { kind: K }>;
const checkKind = (kind: CheckKind) => ({ type: 'text', about: `"${kind}"` });
const WON = {
	type: 'true',
	optional: true as const,
	about: 'Only when their team won.'
};

/** One object for each check, typed so a new check fails here until it is described. */
const CHECKS: { [K in CheckKind]: FileGuide['objects'][number] } = {
	playedAs: one(
		'achievements.check (playedAs)',
		'The player had this character at any point.',
		rows<CheckOf<'playedAs'>>({
			kind: checkKind('playedAs'),
			character: { type: 'character id', about: 'The character.' }
		})
	),
	playedType: one(
		'achievements.check (playedType)',
		'The player had a character of this type.',
		rows<CheckOf<'playedType'>>({
			kind: checkKind('playedType'),
			type: { type: 'character type id', about: 'The type, as the game’s file names it.' },
			won: WON
		})
	),
	playedTeam: one(
		'achievements.check (playedTeam)',
		'The player was on this team.',
		rows<CheckOf<'playedTeam'>>({
			kind: checkKind('playedTeam'),
			team: { type: 'alignment id', about: 'The team, such as good or evil.' },
			won: WON
		})
	),
	changed: one(
		'achievements.check (changed)',
		'Something about the player changed during the game.',
		rows<CheckOf<'changed'>>({
			kind: checkKind('changed'),
			what: { type: 'text', about: 'What changed.', values: ['character', 'alignment'] }
		})
	),
	inGame: one(
		'achievements.check (inGame)',
		'The player took part in a game where these facts held.',
		rows<CheckOf<'inGame'>>({
			kind: checkKind('inGame'),
			where: { type: 'object', about: 'The facts, below. Every one given must hold.' }
		})
	),
	gamesPlayed: one(
		'achievements.check (gamesPlayed)',
		'The player took part in this many games.',
		rows<CheckOf<'gamesPlayed'>>({
			kind: checkKind('gamesPlayed'),
			count: { type: `1 to ${MAX_GAMES}`, about: 'How many games.' },
			as: {
				type: 'text',
				optional: true,
				about: 'Only games they played, or only games they ran. Left out, both count.',
				values: ['player', 'storyteller']
			},
			where: {
				type: 'object',
				optional: true,
				about: 'Only games where these facts held, below.'
			}
		})
	)
};

export const ACHIEVEMENTS_GUIDE: FileGuide = {
	about: 'A set of achievements for one game, shown on a player’s profile.',
	notes: [
		'Each achievement picks one of the app’s own checks. A check reads which characters and teams a player had, whether they won, and facts about the whole game, never what a player did during it.',
		'Achievements unlock nothing else.',
		'Keep an achievement’s id when you change its name, so people who earned it keep it.'
	],
	limits: [{ name: 'Achievements', value: `1 to ${MAX_ACHIEVEMENTS}` }],
	objects: [
		one(
			'',
			'The set itself.',
			rows<AchievementSet & { kind: string; format: number }>({
				kind: kindRow(ACHIEVEMENTS_KIND),
				format: formatRow(ACHIEVEMENTS_FORMAT),
				id: ID_ROW,
				name: nameRow(MAX_SET_NAME),
				author: authorRow(MAX_SET_AUTHOR),
				about: aboutRow(MAX_SET_ABOUT),
				game: GAME_ROW,
				achievements: { type: 'list of achievements', about: 'The achievements.' }
			})
		),
		many(
			'achievements',
			'One achievement.',
			rows<Achievement>({
				id: { type: 'id', about: 'Its own within the set.' },
				name: nameRow(MAX_ACHIEVEMENT_NAME),
				about: {
					type: 'text',
					optional: true,
					about: `Your own line about it, ${MAX_ACHIEVEMENT_ABOUT} characters at most. The app writes how it is earned from the check.`
				},
				character: {
					type: 'character id',
					optional: true,
					about: 'A character of the game, drawn in its medallion.'
				},
				hidden: {
					type: 'true or false',
					optional: true,
					about:
						'Keeps its name, picture and how it is earned secret until it is earned. Anyone can choose to reveal it sooner.'
				},
				check: { type: 'object', about: 'What earns it: one of the checks below.' }
			})
		),
		...Object.values(CHECKS),
		one(
			'where',
			'Facts about a whole game, for inGame and gamesPlayed.',
			rows<GameFacts>({
				ruleCharacter: {
					type: 'character id',
					optional: true,
					about: 'This rule character was in play at the end.'
				},
				characterInPlay: {
					type: 'character id',
					optional: true,
					about: 'A player had this character at the first dawn or at the end.'
				},
				endReason: {
					type: 'text',
					optional: true,
					about: 'How the game ended, such as demon-dead or character:saint.'
				},
				finalThree: {
					type: 'true',
					optional: true,
					about: 'Exactly three players were alive at some point.'
				},
				minPlayers: {
					type: 'whole number',
					optional: true,
					about: 'At least this many players, not counting Travellers.'
				},
				minDays: {
					type: 'whole number',
					optional: true,
					about: 'The game reached this day. 0 is the first night.'
				}
			})
		)
	],
	example: {
		kind: ACHIEVEMENTS_KIND,
		format: ACHIEVEMENTS_FORMAT,
		id: 'milestones',
		name: 'Milestones',
		game: 'werewolf',
		achievements: [
			{ id: 'regular', name: 'Regular', check: { kind: 'gamesPlayed', count: 10 } },
			{
				id: 'second-sight',
				name: 'Second sight',
				character: 'seer',
				check: { kind: 'playedAs', character: 'seer' }
			}
		]
	}
};

export const CONNECTOR_GUIDE: FileGuide = {
	about: 'A link to another site’s list of scripts, which Search then lists too.',
	notes: [
		'The link must answer with JSON: a list, or an object whose scripts field is one. Each entry is a script’s own JSON, or an object holding it under script beside a name, an author and a page.',
		'Our server asks the site, so the site never learns who is searching. It can’t ask our own site, a bare number address, or anything but https on the usual port.',
		'Every script the list brings back is checked before Search lists it.'
	],
	limits: [
		{ name: 'Scripts read', value: `${MAX_CONNECTOR_SCRIPTS} at most` },
		{ name: 'List size', value: `${MAX_CONNECTOR_BYTES / 1_000_000} MB at most` }
	],
	objects: [
		one(
			'',
			'The connector itself.',
			rows<ConnectorFile>({
				id: { type: 'text', about: 'Its own among your connectors.' },
				name: nameRow(MAX_CONNECTOR_NAME),
				reads: { type: 'text', about: 'What the list holds. Always "scripts" for now.' },
				url: {
					type: 'https link',
					about: `The list’s address, ${MAX_CONNECTOR_URL} characters at most.`
				}
			})
		)
	],
	example: {
		id: 'connector-example-org',
		name: 'Example scripts',
		reads: 'scripts',
		url: 'https://example.org/scripts.json'
	}
};

export const BUNDLE_GUIDE: FileGuide = {
	about: 'Workshop items kept together under one name, which download together.',
	notes: [
		'A collection holds only the ids of items already in the Workshop, so publish those first. People who subscribe also get what a later version adds.',
		'A collection never holds another collection. For a set of characters, write a Character Collection.'
	],
	limits: [{ name: 'Items', value: `0 to ${MAX_BUNDLE_ITEMS}` }],
	objects: [
		one(
			'',
			'The collection itself.',
			rows<BundleFile & { kind?: string }>({
				kind: {
					type: 'text',
					optional: true,
					about: `"${BUNDLE_KIND}". Import needs it to know the file; Publish doesn’t.`
				},
				id: { type: 'text', about: 'Its own among your collections.' },
				name: nameRow(MAX_BUNDLE_NAME),
				items: { type: 'list of items', about: 'What it holds, each item once.' }
			})
		),
		many(
			'items',
			'One Workshop item.',
			rows<BundleItem>({
				id: {
					type: 'item id',
					about: 'The ten letters and digits at the end of the item’s address.'
				},
				kind: {
					type: 'text',
					about: 'What the item is.',
					values: SHARED_KINDS.filter((kind) => kind !== BUNDLE_KIND)
				},
				name: nameRow(MAX_BUNDLE_NAME)
			})
		)
	],
	example: {
		kind: BUNDLE_KIND,
		id: 'game-night',
		name: 'Game night',
		items: [{ id: 'a1b2c3d4e5', kind: 'script', name: 'First hunt' }]
	}
};
