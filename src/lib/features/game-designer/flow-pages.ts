import type { Character, GameData } from '#lib/core/data/index.ts';
import { rulesOfCharacter } from '#lib/core/data/rules-of.ts';
import { LATE_PLAYERS } from '#lib/core/data/ruleset/parts/latePlayers.ts';
import { votesToBlock } from '#lib/core/data/ruleset/ports.ts';
import { withoutNumber } from '#lib/core/data/ruleset/round-names.ts';
import type { GameParts, Ruleset } from '#lib/core/data/ruleset/types.ts';
import { nightOrder, teamInfoOf, type NightStep } from '#lib/core/rules/night/night-order.ts';
import { MARKER_ICONS, stepName } from '#lib/features/grimoire/night/night-steps.ts';
import { fieldLabel, modeLabel } from '#lib/features/modes/labels.ts';
import { teamWins } from '#lib/features/modes/win-words.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

/**
 * What each step of How it plays opens to (Trevor picked A, 2026-12-23: "each step opens its own
 * page"; he asked for "specifics for executions, nominations, what happens at night", and for what
 * the Storyteller does before the deal). Every line comes from the game's parts and what it holds;
 * nothing a game doesn't use is listed. `FlowPages.svelte` draws them, for any kind of game.
 */

/** One thing that happens in a step. */
export interface SubStep {
	id: string;
	/** The editor section it is set in (`game.day`, `scripts`). */
	path: string;
	icon?: IconSlot;
	/** The character it is about, shown in place of an icon. */
	character?: Character;
	title: string;
	line?: string;
	/** Storyteller night text, drawn with its tokens, for that night. */
	night?: { text: string; which: 'first' | 'other' };
	rows?: readonly { label: string; value: string }[];
	/** The game's characters it concerns. */
	faces?: { label?: string; cast: readonly Character[] };
	/** A question: one answer goes back up to the step `back`, the other goes on. */
	ask?: { back: string; loop: 'yes' | 'no' };
}

/** One step of the game, opened. */
export interface FlowPage {
	/** The chart's step it opens from. */
	id: string;
	icon: IconSlot;
	title: string;
	/** `steps` follow each other; `list` are all true at once; `order` is a night's order. */
	layout: 'steps' | 'list' | 'order';
	steps: readonly SubStep[];
	/** In place of `steps`: the first night's and every later night's. */
	nights?: readonly { id: 'first' | 'other'; label: string; steps: readonly SubStep[] }[];
}

/** What the game being written plays with, besides its parts. */
export interface PlayedWith {
	/** The game's characters. */
	cast: readonly Character[];
	/** Its scripts' names. */
	scripts: readonly string[];
	/** The names of its modes and rules. */
	rules: readonly string[];
	/** The game a mode or rule is for, whose scripts it plays with. */
	game?: string;
	/** How characters reach players (`setup.assignment`), when a mode changes it. */
	assignment?: string;
	/** How many bluffs are picked, when a mode sets its own number. */
	bluffs?: number;
}

const lower = (word: string) => word.toLocaleLowerCase();

/** The words every page uses. */
function wordsOf(parts: Partial<GameParts>) {
	return {
		host: parts.terms?.host ?? t('modes.designer.aHost'),
		role: lower(parts.terms?.role ?? t('modes.designer.aRole')),
		elimination: parts.terms?.elimination ?? t('modes.designer.anElimination')
	};
}

/** Whether the game treats late players as it treats nobody else: a game that says nothing doesn't. */
const treatedApart = (late: GameParts['latePlayers']): boolean =>
	Object.entries(LATE_PLAYERS.fallback ?? {}).some(
		([field, usual]) => late[field as keyof typeof late] !== usual
	);

/** How the game treats players who arrive late, each setting as the editor words it. */
function lateStep(late: GameParts['latePlayers']): SubStep {
	const label = (field: string) => fieldLabel('latePlayers', field);
	const choice = (field: 'join' | 'character' | 'team' | 'removed') => ({
		label: label(field),
		value: modeLabel('value', late[field])
	});
	const yesNo = (field: 'known' | 'counted') => ({
		label: label(field),
		value: t(late[field] ? 'modes.yes' : 'modes.no')
	});
	return {
		id: 'late-players',
		path: 'game.latePlayers',
		icon: 'latePlayer',
		title: modeLabel('part', 'latePlayers'),
		// Nobody joins late, so nothing else about them matters.
		rows:
			late.join === 'never'
				? [choice('join')]
				: [
						choice('join'),
						choice('character'),
						choice('team'),
						yesNo('known'),
						choice('removed'),
						yesNo('counted')
					]
	};
}

/** The numbers the game keeps for each player, and what everyone starts with. */
const statsStep = (stats: GameParts['playerStats']): SubStep => ({
	id: 'player-stats',
	path: 'game.playerStats',
	icon: 'favourite',
	title: modeLabel('part', 'playerStats'),
	rows: stats.map(({ icon, name, start }) => ({
		label: `${icon} ${name}`,
		value: t('modes.stats.startsAt', { count: start })
	}))
});

/** What its players choose in secret, and who wins each. */
const choicesStep = (choices: GameParts['secretChoices']): SubStep => ({
	id: 'secret-choices',
	path: 'game.secretChoices',
	icon: 'vote',
	title: modeLabel('part', 'secretChoices'),
	rows: choices.map(({ name, wins }) => ({
		label: name,
		value: t(`modes.value.secretChoices.wins.${wins}`)
	}))
});

function setUpSteps(parts: Partial<GameParts>, players: number, held: PlayedWith): SubStep[] {
	const { host, role } = wordsOf(parts);
	const { setup, types = [], alignments = [] } = parts;
	const min = setup?.min ?? 1;
	const max = setup?.max ?? min;
	const joins = types.filter((type) => type.role === 'joins');
	const beside = types.filter((type) => type.role === 'rule');
	const changers = held.cast.filter((c) => c.setup);
	const names = (list: typeof types) => list.map((type) => type.many).join(', ');
	// Bluffs go to the player the other team must kill.
	const leader = alignments
		.flatMap((team) => team.win)
		.flatMap((win) => ('eliminatedTag' in win ? [win.eliminatedTag] : []))[0];
	const bluffs = held.bluffs ?? parts.night?.bluffs ?? 0;
	const leaderName = types.find((type) => type.id === leader)?.one;
	return [
		{
			id: 'rules',
			path: 'modesAndRules',
			icon: 'fabled',
			title: t('game-flow.modes'),
			line: held.rules.join(', ') || t('common.none')
		},
		{
			id: 'script',
			path: 'scripts',
			icon: 'script',
			title: t('game-flow.script'),
			line:
				held.scripts.join(', ') ||
				(held.game
					? t('game-flow.scriptAny', { game: held.game })
					: t('game-flow.scriptAll', { role }))
		},
		{
			id: 'seats',
			path: 'game.setup',
			icon: 'players',
			title: t('game-flow.seats'),
			rows: [
				{
					label: t('game-flow.players'),
					value: min === max ? String(min) : t('game-flow.playersRange', { min, max })
				},
				...(joins.length ? [{ label: t('game-flow.past', { max }), value: names(joins) }] : [])
			]
		},
		...(parts.latePlayers && treatedApart(parts.latePlayers) ? [lateStep(parts.latePlayers)] : []),
		...(parts.playerStats?.length ? [statsStep(parts.playerStats)] : []),
		{
			id: 'characters',
			path: 'game.setup',
			icon: 'selectedOnly',
			title: t('game-flow.characters', { role }),
			rows: [
				{
					label: t('game-flow.howMany'),
					value: setup?.counts
						? t('game-flow.byType', { count: players })
						: t('game-flow.hostDecides', { host })
				},
				...(beside.length ? [{ label: t('game-flow.beside'), value: names(beside) }] : [])
			],
			...(changers.length ? { faces: { label: t('game-flow.changesSetup'), cast: changers } } : {})
		},
		...(bluffs && leaderName
			? [
					{
						id: 'bluffs',
						path: 'game.night',
						icon: 'demon' as const,
						title: t('game-flow.bluffs'),
						line: t('game-flow.bluffsLine', { count: bluffs, type: leaderName })
					}
				]
			: [])
	];
}

function dealSteps(parts: Partial<GameParts>, held: PlayedWith): SubStep[] {
	const { host, role } = wordsOf(parts);
	const prepared = held.cast.filter((c) => rulesOfCharacter(c)?.setupPrep?.reminders?.length);
	const own = held.assignment === 'draft' || held.assignment === 'choose-own';
	return [
		...(own
			? [
					{
						id: 'draw',
						path: 'setup.assignment',
						icon: 'deal' as const,
						title: t('game-flow.draw'),
						line:
							held.assignment === 'draft' ? t('game-flow.drafted') : t('game-flow.chosen', { role })
					}
				]
			: [
					{
						id: 'bag',
						path: 'game.setup',
						icon: 'bag' as const,
						title: t('game-flow.bag'),
						line: t('game-flow.bagLine')
					},
					{
						id: 'draw',
						path: 'game.setup',
						icon: 'deal' as const,
						title: t('game-flow.draw'),
						line: t('game-flow.drawLine', { role })
					},
					{
						id: 'check',
						path: 'game.setup',
						icon: 'swap' as const,
						title: t('game-flow.check'),
						line: t('game-flow.checkLine', { host })
					}
				]),
		...(prepared.length
			? [
					{
						id: 'reminders',
						path: 'characters',
						icon: 'reminder' as const,
						title: t('game-flow.reminders'),
						faces: { cast: prepared }
					}
				]
			: [])
	];
}

/** One night of the game being written, with all its characters in play; none until it has teams. */
export function gameNight(
	parts: Partial<GameParts>,
	which: 'first' | 'other',
	players: number,
	{ cast, bluffs }: Pick<PlayedWith, 'cast' | 'bluffs'>,
	data: GameData | undefined
): NightStep[] {
	if (!data || !parts.types || !parts.alignments) return [];
	return nightOrder({
		night: which,
		sheet: data.nightSheet,
		official: data.byId,
		inPlay: cast,
		gameCharacters: cast,
		players,
		...teamInfoOf({ name: '', ...parts } as Ruleset, bluffs)
	}).steps;
}

/** Who wakes on one night, in order; in a game with no characters yet, that they do. */
function nightSteps(
	parts: Partial<GameParts>,
	which: 'first' | 'other',
	players: number,
	held: PlayedWith,
	data: GameData | undefined
): SubStep[] {
	const steps = gameNight(parts, which, players, held, data);
	if (!steps.length) return [];
	const { host } = wordsOf(parts);
	const order = steps.map((step): SubStep => ({
		id: step.id,
		path: step.character ? 'characters' : 'game.night',
		...(step.character
			? { character: step.character }
			: { icon: MARKER_ICONS[step.id] ?? 'players' }),
		title: stepName(step),
		...(step.reminder ? { night: { text: step.reminder, which } } : {})
	}));
	if (held.cast.length) return order;
	const wake: SubStep = {
		id: 'wake',
		path: 'game.night',
		icon: 'show',
		title: t('game-flow.wake'),
		line:
			parts.host && parts.host.by !== 'person'
				? t('modes.designer.nightNarrated', { host })
				: t('modes.designer.nightHost', { host })
	};
	const dawn = order.findIndex((step) => step.id === 'dawn');
	return dawn < 0 ? [...order, wake] : [...order.slice(0, dawn), wake, ...order.slice(dawn)];
}

function daySteps(parts: Partial<GameParts>, players: number): SubStep[] {
	const { host, role, elimination } = wordsOf(parts);
	const { day, death, nominations = {}, communication } = parts;
	const limit = (count: number | undefined) =>
		count === undefined ? t('game-flow.noLimit') : t('game-flow.aDay', { count });
	const counted = day && day.kind !== 'none' ? day : undefined;
	const needed = counted && votesToBlock({ day: counted } as Ruleset, players);
	return [
		{
			id: 'talk',
			path: 'game.communication',
			icon: 'messages',
			title: t('game-flow.talk'),
			rows: [
				{
					label: t('game-flow.who'),
					value: death?.speak ? t('game-flow.deadToo') : t('game-flow.living')
				},
				...(communication
					? [
							{
								label: t('game-flow.private'),
								value: t(`game-flow.private.${communication.day.private}`)
							}
						]
					: [])
			]
		},
		...(parts.secretChoices?.length ? [choicesStep(parts.secretChoices)] : []),
		// A game with no counted vote and no limits says nothing of nominations.
		...(counted || Object.keys(nominations).length
			? [
					{
						id: 'nominations',
						path: 'game.nominations',
						icon: 'nominator' as const,
						title: t('game-flow.nominations'),
						rows: [
							{
								label: t('game-flow.nominators'),
								value: nominations.livingOnly ? t('game-flow.living') : t('game-flow.everyone')
							},
							{ label: t('game-flow.each'), value: limit(nominations.perDay) },
							{
								label: t('game-flow.nominated'),
								value: nominations.nominatedOnce ? t('game-flow.onceADay') : t('game-flow.noLimit')
							},
							{
								label: t('game-flow.onPhones'),
								value:
									nominations.by === 'players'
										? t('game-flow.byPlayers')
										: t('game-flow.byHost', { host })
							}
						]
					}
				]
			: []),
		{
			id: 'vote',
			path: 'game.day',
			icon: 'vote',
			title: t('game-flow.vote'),
			...(counted && needed !== undefined
				? {
						rows: [
							{
								label: t('game-flow.how'),
								value:
									counted.votes === 'sequence' ? t('game-flow.sequence') : t('game-flow.together')
							},
							{
								label: t('game-flow.theDead'),
								value: death?.vote === 'once' ? t('game-flow.oneVote') : t('game-flow.noVote')
							},
							{
								label: t('game-flow.needed', { count: players }),
								value: t('game-flow.votes', { count: needed })
							}
						]
					}
				: { line: t('game-flow.voteByHand', { host }) })
		},
		...(counted?.kind === 'block'
			? [
					{
						id: 'block',
						path: 'game.day',
						icon: 'nominated' as const,
						title: t('game-flow.block'),
						line: t('game-flow.blockLine')
					},
					{
						id: 'another',
						path: 'game.nominations',
						title: t('game-flow.another'),
						ask: { back: 'nominations', loop: 'yes' as const }
					}
				]
			: []),
		...(counted?.kind === 'majority'
			? [
					{
						id: 'enough',
						path: 'game.day',
						title: t('game-flow.enough'),
						ask: { back: 'nominations', loop: 'no' as const }
					}
				]
			: []),
		{
			id: 'elimination',
			path: 'game.nominations',
			icon: 'dead',
			title: elimination,
			rows: [
				{
					label: t('game-flow.perDay'),
					value:
						nominations.executionsPerDay === undefined
							? t('game-flow.noLimit')
							: String(nominations.executionsPerDay)
				},
				{
					label: t('game-flow.shown'),
					value:
						death?.reveal === 'character'
							? t('game-flow.shownRole', { role })
							: t('game-flow.shownNothing')
				}
			]
		}
	];
}

function deathSteps(parts: Partial<GameParts>): SubStep[] {
	const { role } = wordsOf(parts);
	const { death } = parts;
	return [
		{
			id: 'seen',
			path: 'game.death',
			icon: 'show',
			title: t('game-flow.seen'),
			line:
				death?.reveal === 'character'
					? t('game-flow.shownRole', { role })
					: t('game-flow.onlyDeath')
		},
		{
			id: 'talking',
			path: 'game.death',
			icon: 'messages',
			title: t('game-flow.talking'),
			line: death?.speak ? t('game-flow.mayTalk') : t('game-flow.silent')
		},
		{
			id: 'voting',
			path: 'game.death',
			icon: 'ghostVote',
			title: t('game-flow.voting'),
			line: death?.vote === 'once' ? t('game-flow.lastVote') : t('game-flow.noVote')
		}
	];
}

/** How each team wins, then the characters whose own rules can end the game or hold it open. */
function overSteps(parts: Partial<GameParts>, cast: readonly Character[]): SubStep[] {
	const { alignments = [], types = [] } = parts;
	const enders = cast.filter((c) => rulesOfCharacter(c)?.gameEnd);
	return [
		...alignments.map((team) => ({
			id: team.id,
			path: 'game.alignments',
			icon: 'alignment' as const,
			title: team.name,
			line: teamWins({ types, alignments }, team)
		})),
		...(enders.length
			? [
					{
						id: 'enders',
						path: 'characters',
						icon: 'players' as const,
						title: t('game-flow.enders'),
						faces: { cast: enders }
					}
				]
			: [])
	];
}

/** Every step of a game played on the board, opened, in the order it is played. */
export function flowPages(
	parts: Partial<GameParts>,
	players: number,
	held: PlayedWith,
	data: GameData | undefined
): FlowPage[] {
	const headings = parts.rounds?.nightOrder;
	return [
		{
			id: 'setup',
			icon: 'bag',
			title: t('game-flow.setUp'),
			layout: 'steps',
			steps: setUpSteps(parts, players, held)
		},
		{
			id: 'deal',
			icon: 'deal',
			title: t('modes.designer.deal'),
			layout: 'steps',
			steps: dealSteps(parts, held)
		},
		...(parts.rounds?.phases ?? []).map((phase): FlowPage => {
			const title = withoutNumber(phase.name);
			if (phase.runs === 'day')
				return {
					id: 'day',
					icon: 'day',
					title,
					layout: 'steps',
					steps: daySteps(parts, players)
				};
			return {
				id: 'night',
				icon: 'night',
				title,
				layout: 'order',
				steps: [],
				nights: (['first', 'other'] as const).map((which) => ({
					id: which,
					label: headings?.[which] ?? '',
					steps: nightSteps(parts, which, players, held, data)
				}))
			};
		}),
		{
			id: 'death',
			icon: 'dead',
			title: t('modes.designer.death'),
			layout: 'list',
			steps: deathSteps(parts)
		},
		{
			id: 'over',
			icon: 'alignment',
			title: t('modes.designer.over'),
			layout: 'list',
			steps: overSteps(parts, held.cast)
		}
	];
}
