/**
 * What each step of a game played a round at a time opens to, as `flow-pages.ts` does for a game
 * on the board (Trevor picked "each step opens its own page", 2026-12-23): what
 * `core/word-games/` and `core/two-rooms/` do with this file at this many players. Each page is
 * a screen of the round, so its cards go to that screen's settings.
 */
import type { AskParts } from '#lib/core/data/ruleset/read-ask.ts';
import type { BluffParts } from '#lib/core/data/ruleset/read-bluff.ts';
import type { PlaceParts } from '#lib/core/data/ruleset/read-place.ts';
import type { QuickParts } from '#lib/core/data/ruleset/read-quick.ts';
import type { TrickParts } from '#lib/core/data/ruleset/read-trick.ts';
import { cardOf, extraCards } from '#lib/core/two-rooms/rules.ts';
import { deck } from '#lib/core/two-rooms/two-rooms.ts';
import { dealtOf, type AskSearch } from '#lib/core/word-games/ask-rules.ts';
import { bluffingRole, honestRole, usualTurns } from '#lib/core/word-games/bluff-rules.ts';
import { insideRole, outsideRole } from '#lib/core/word-games/place-rules.ts';
import { formatClock } from '#lib/features/word-games/clock-text.ts';
import { wordSources } from '#lib/features/word-games/word-sources.svelte.ts';
import { fieldLabel, modeLabel } from '#lib/features/modes/labels.ts';
import { cardName, suitBy } from '#lib/features/trick-games/trick-words.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import type { FlowPage, SubStep } from '../flow-pages.ts';
import {
	clockStep,
	deviceStep,
	NOWHERE,
	overPage,
	seatsStep,
	wordsStep
} from '../table/page-steps.ts';
import type { RoundGame } from './round-games.ts';
import { planShown, playersShown, rowShown, type RoomsShown } from './rooms-screens.ts';
import { roundOf } from './round-screens.ts';

type Row = { label: string; value: string };

const clockOf = (seconds: number) => formatClock(seconds * 1000);
const called = (role: { called?: string; one: string } | undefined) =>
	role?.called || role?.one || '';
const step = (
	id: string,
	path: string,
	icon: IconSlot,
	title: string,
	line?: string,
	rows?: readonly Row[]
): SubStep => ({ id, path, icon, title, ...(line ? { line } : {}), ...(rows ? { rows } : {}) });

const lookStep = () =>
	step('look', NOWHERE, 'show', t('round-pages.look'), t('round-pages.lookLine'));
const nextStep = (line: string) =>
	step('next', NOWHERE, 'countOff', t('round-pages.nextRound'), line);

/** Each screen's cards, by its id, and the ones for setting up. */
type Steps = { setup: SubStep[]; screens: Record<string, SubStep[]>; over?: SubStep[] };

function askSteps(game: AskParts, players: number): Steps {
	const { questions, ending, types, alignments } = game;
	const { answerer, answers } = questions;
	const name = answerer.one;
	const cards = 'game.cards';
	const asks = 'game.questions';
	const roleOf = (id: string) => types.find((role) => role.id === id);
	const dealt = new Map<string, number>(dealtOf(game, players));
	const others = [...dealt.values()].reduce((sum, n) => sum + n, answerer.hasRole ? 0 : 1);
	const know = alignments.filter((team) => team.informed);

	/** Someone is looked for: whether they talk it over, who names them, and what a tie does. */
	const search = ({ seek, by, seconds }: AskSearch, path: string, finder?: true): SubStep[] => {
		const role = called(roleOf(seek));
		const many = by === undefined ? undefined : roleOf(by)?.many;
		return [
			...(many
				? [
						step(
							'shows',
							path,
							'show',
							t('round-pages.showThemselves', { roles: many }),
							seconds
								? t('round-pages.talkFor', { clock: clockOf(seconds) })
								: t('round-pages.talkFreely')
						)
					]
				: []),
			step(
				'names',
				path,
				'vote',
				t('round-pages.vote', { role }),
				finder ? t('round-pages.finderDecides') : t('round-pages.anyTied', { role }),
				[
					{ label: t('game-flow.who'), value: many ?? t('game-flow.everyone') },
					{ label: t('game-flow.how'), value: t('game-flow.together') }
				]
			)
		];
	};
	const { found, missed } = ending;
	const sought = called(roleOf(found.seek));
	return {
		setup: [
			deviceStep(),
			seatsStep(cards, game.setup),
			wordsStep(cards, game.word.list),
			clockStep(asks, t('round-pages.clock'), clockOf(questions.seconds))
		],
		screens: {
			cards: [
				step(
					'answerer',
					asks,
					'players',
					t('round-pages.answers', { name }),
					t(answerer.hasRole ? 'round-pages.answererRole' : 'round-pages.answererNone')
				),
				step(
					'cards',
					cards,
					'deal',
					t('round-pages.cardEach'),
					t('election-designer.page.dealLine'),
					types.map((role) => ({
						label: role.rest ? role.many : role.one,
						value: t('word-designer.holders', {
							count: role.rest ? Math.max(0, players - others) : (dealt.get(role.id) ?? 0)
						})
					}))
				),
				step(
					'sees',
					cards,
					'show',
					t('round-pages.seesWord'),
					undefined,
					[{ one: name, card: 'word' }, ...types].map((role) => ({
						label: role.one,
						value: t(`word-designer.holds.${role.card as 'word' | 'none'}`)
					}))
				),
				...know.map((team) =>
					step(
						`know-${team.id}`,
						cards,
						'alignment',
						t('round-pages.knowEachOther', { team: team.name }),
						t('round-pages.knowLine')
					)
				)
			],
			questions: [
				step(
					'clock',
					asks,
					'timer',
					t('round-pages.clockStarts'),
					t('round-pages.clockRuns', { clock: clockOf(questions.seconds) })
				),
				step('ask', asks, 'players', t('round-pages.anyoneAsks'), t('round-pages.yesNoOnly')),
				answers
					? step(
							'answers',
							asks,
							'asksText',
							t('round-pages.answers', { name }),
							t('round-pages.answersOut'),
							[
								{ label: t('round-designer.ask.yesNo'), value: String(answers.yesNo) },
								{ label: t('round-designer.ask.maybe'), value: String(answers.maybe) },
								{ label: t('round-designer.ask.soClose'), value: String(answers.soClose) }
							]
						)
					: step(
							'answers',
							asks,
							'asksText',
							t('round-pages.answers', { name }),
							t('round-designer.ask.answersAloud')
						),
				{
					id: 'found',
					path: asks,
					title: t('round-pages.isFound'),
					ask: { back: 'ask', loop: 'no' }
				}
			],
			found: [
				...(found.finder
					? [
							step(
								'finder',
								'game.found',
								'nominator',
								t('round-pages.finderVote', { role: sought }),
								t('round-pages.finderLine')
							)
						]
					: []),
				...search(found, 'game.found', found.finder)
			],
			missed: missed
				? search(missed, 'game.missed')
				: [
						step(
							'lost',
							'game.missed',
							'close',
							t('round-designer.ask.everyoneLoses'),
							t('round-pages.noVote')
						)
					]
		},
		over: [nextStep(t('round-pages.nextAnswerer', { name }))]
	};
}

function placeSteps(game: PlaceParts, players: number): Steps {
	const { questions, accusations, points, places } = game;
	const role = called(outsideRole(game));
	const inside = insideRole(game);
	const withRoles = places.some((place) => place.roles?.length);
	const worth = (label: string, count: number): Row => ({ label, value: String(count) });
	return {
		setup: [
			deviceStep(),
			seatsStep('game.cards', game.setup),
			clockStep('game.questions', t('round-pages.clock'), clockOf(questions.seconds))
		],
		screens: {
			cards: [
				step(
					'place',
					'game.places',
					'random',
					t('round-pages.placeDrawn'),
					t('round-designer.place.count', { count: places.length })
				),
				step(
					'cards',
					'game.cards',
					'deal',
					t('round-pages.cardEach'),
					t('election-designer.page.dealLine'),
					[
						{
							label: inside?.many ?? '',
							value: t('word-designer.holders', { count: Math.max(0, players - 1) })
						},
						{
							label: outsideRole(game)?.one ?? '',
							value: t('word-designer.holders', { count: 1 })
						}
					]
				),
				step('sees', 'game.places', 'show', t('round-pages.look'), t('round-pages.lookLine'), [
					{
						label: inside?.many ?? '',
						value: t(withRoles ? 'round-pages.placeAndRole' : 'round-pages.placeAlone')
					},
					{ label: outsideRole(game)?.one ?? '', value: t('round-pages.placeHidden') }
				])
			],
			questions: [
				step(
					'clock',
					'game.questions',
					'timer',
					t('round-pages.clockStarts'),
					t('round-pages.clockRuns', { clock: clockOf(questions.seconds) })
				),
				step(
					'ask',
					'game.questions',
					'players',
					t('round-pages.askOne'),
					t(questions.straightBack ? 'round-pages.askAnyone' : 'round-pages.askNotBack')
				),
				step(
					'answer',
					NOWHERE,
					'asksText',
					t('round-pages.theyAnswer'),
					t('round-designer.place.questionsLine')
				),
				{
					id: 'stopped',
					path: 'game.accuse',
					title: t('round-pages.clockStopped'),
					ask: { back: 'ask', loop: 'no' }
				}
			],
			accuse: [
				step(
					'accuse',
					'game.accuse',
					'nominator',
					t('round-pages.accuses'),
					t('round-pages.accusesLine'),
					[
						{
							label: t('game-flow.each'),
							value: t('round-designer.place.accuseSmall', { count: accusations.each })
						}
					]
				),
				step(
					'vote',
					'game.accuse',
					'vote',
					t('election-designer.page.everyone'),
					t('round-designer.place.accuseLine')
				),
				step(
					'guess',
					NOWHERE,
					'glossary',
					t('round-pages.namesPlace', { role }),
					t('round-pages.namesPlaceLine')
				),
				step(
					'last',
					'game.accuse',
					'timer',
					t('round-designer.ask.timeUp'),
					t(accusations.last ? 'round-pages.lastAccuse' : 'round-pages.lastNone', { role })
				)
			],
			points: [
				step('points', 'game.points', 'achievement', t('round-pages.points'), undefined, [
					worth(t('round-designer.place.caught'), points.caught),
					worth(t('round-designer.place.accuser'), points.accuser),
					worth(t('round-designer.place.escaped'), points.escaped),
					worth(t('round-designer.place.named'), points.named),
					worth(t('round-designer.place.framed'), points.framed)
				]),
				nextStep(t('round-pages.nextPlace'))
			]
		}
	};
}

function quickSteps(game: QuickParts): Steps {
	const { seconds } = game.turns;
	const turn = 'game.turn';
	return {
		setup: [
			deviceStep(),
			seatsStep(turn, game.setup),
			wordsStep(turn, game.words.list),
			clockStep(turn, t('round-pages.turnClock'), clockOf(seconds))
		],
		screens: {
			turn: [
				step(
					'guesser',
					NOWHERE,
					'players',
					t('round-pages.oneGuesses'),
					t('round-pages.oneGuessesLine')
				),
				step('word', turn, 'show', t('round-pages.wordShows'), t('round-pages.wordShowsLine')),
				step('mark', turn, 'check', t('round-pages.gotOrPassed'), t('round-pages.gotOrPassedLine')),
				{
					id: 'time',
					path: turn,
					title: t('round-pages.isTimeUp'),
					ask: { back: 'word', loop: 'no' }
				}
			],
			review: [
				step(
					'check',
					NOWHERE,
					'selectedOnly',
					t('round-pages.goOver'),
					t('round-pages.goOverLine')
				),
				step('point', NOWHERE, 'achievement', t('round-designer.quick.reviewLine')),
				step(
					'next',
					NOWHERE,
					'countOff',
					t('round-pages.nextGuesser'),
					t('round-pages.everyoneOnce')
				)
			]
		}
	};
}

function trickSteps(game: TrickParts): Steps {
	const { deck, pass, lead, play, points, twists, powers } = game;
	const deal = 'game.deal';
	const tricks = 'game.play';
	const suits = (ids: readonly string[]) =>
		intl.list(ids.map((id) => suitBy(game, id)?.many ?? id));
	return {
		setup: [
			deviceStep(),
			seatsStep(deal, game.setup),
			...(powers.cards.length
				? [
						step(
							'powers',
							'game.powers',
							'specialRule',
							t('trick-designer.keepPower'),
							t('trick-designer.keepPowerLine')
						)
					]
				: [])
		],
		screens: {
			deal: [
				...(twists.length
					? [
							step(
								'twist',
								'game.twists',
								'script',
								t('trick-designer.turnCard'),
								t('trick-designer.turnCardLine')
							)
						]
					: []),
				step(
					'hand',
					'game.deck',
					'deal',
					t('trick-designer.dealLine'),
					deck.deal === undefined
						? t('trick-designer.dealAll')
						: t('trick-designer.dealSome', { count: deck.deal })
				),
				...(pass.some((sends) => sends.length)
					? [step('pass', deal, 'forward', t('trick-designer.pass'), t('trick-designer.passLine'))]
					: []),
				...(play.aside
					? [
							step(
								'aside',
								tricks,
								'forward',
								fieldLabel('play', 'aside'),
								play.aside.count === undefined
									? t('trick-designer.half')
									: t('trick-designer.dealSome', { count: play.aside.count })
							)
						]
					: []),
				...(play.show ? [step('show', tricks, 'vote', fieldLabel('play', 'show'))] : [])
			],
			play: [
				...(play.pot
					? [
							step(
								'pot',
								tricks,
								'deal',
								fieldLabel('play', 'pot'),
								t('trick-designer.dealSome', { count: play.pot })
							)
						]
					: []),
				step('leads', deal, 'players', t('trick-designer.leads'), modeLabel('value', lead.by)),
				step('follow', tricks, 'vote', t('trick-designer.follow'), t('trick-designer.followLine'), [
					...(play.closed?.length
						? [{ label: fieldLabel('play', 'closed'), value: suits(play.closed) }]
						: [])
				]),
				step(
					'takes',
					tricks,
					'achievement',
					t('trick-designer.takes'),
					modeLabel('value', play.wins ?? 'highest'),
					play.trump === undefined
						? undefined
						: [{ label: fieldLabel('play', 'trump'), value: suits([play.trump]) }]
				),
				...(play.trade ? [step('trade', tricks, 'forward', fieldLabel('play', 'trade'))] : []),
				{
					id: 'again',
					path: tricks,
					title: t('trick-designer.again'),
					ask: { back: play.pot ? 'pot' : 'leads', loop: 'yes' }
				}
			],
			points: [
				step('count', 'game.points', 'achievement', t('trick-designer.count'), undefined, [
					...Object.entries(points.suits ?? {}).map(([id, n]) => ({
						label: suits([id]),
						value: String(n)
					})),
					...Object.entries(points.cards ?? {}).map(([card, n]) => ({
						label: cardName(game, card),
						value: String(n)
					})),
					...(points.trick === undefined
						? []
						: [{ label: fieldLabel('points', 'trick'), value: String(points.trick) }])
				]),
				step('next', NOWHERE, 'countOff', t('trick-designer.next'))
			]
		}
	};
}

function bluffSteps(game: BluffParts, players: number): Steps {
	const { answers, turns, points } = game;
	const { one: guesser } = answers.guesser;
	const kind = wordSources.questionKinds.find(({ id }) => id === answers.kind);
	const [honest, bluffing] = [honestRole(game), bluffingRole(game)];
	const worth = (label: string, count: number): Row => ({ label, value: String(count) });
	return {
		setup: [
			deviceStep(),
			seatsStep('game.answers', game.setup),
			step('kind', 'game.answers', 'glossary', t('round-pages.questions'), undefined, [
				{ label: t('round-pages.startsWith'), value: kind?.name ?? t('round-pages.everyKind') }
			]),
			step('turns', 'game.guess', 'countOff', t('round-pages.turnsEach'), undefined, [
				{ label: t('round-pages.startsWith'), value: String(usualTurns(game, players)) },
				{ label: t('round-pages.most'), value: String(turns.most) }
			])
		],
		screens: {
			answers: [
				step(
					'question',
					'game.answers',
					'glossary',
					t('round-pages.question'),
					t('round-pages.questionLine')
				),
				step(
					'write',
					'game.answers',
					'asksText',
					t('round-pages.everyoneAnswers', { name: guesser }),
					t('round-pages.lookLine'),
					[
						{ label: honest?.one ?? '', value: t('round-designer.bluff.realAnswer') },
						{ label: bluffing?.many ?? '', value: t('round-pages.madeUp') }
					]
				),
				step('list', NOWHERE, 'random', t('round-pages.listed'), t('round-pages.listedLine'))
			],
			guess: [
				step(
					'pick',
					'game.guess',
					'nominator',
					t('round-pages.picksFake', { name: guesser }),
					t('round-pages.picksFakeLine')
				),
				{
					id: 'again',
					path: 'game.guess',
					title: t('round-pages.goOn'),
					ask: { back: 'pick', loop: 'yes' }
				},
				step('ends', NOWHERE, 'close', t('round-pages.turnEnds'), t('round-pages.turnEndsLine'))
			],
			points: [
				step('points', 'game.points', 'achievement', t('round-pages.points'), undefined, [
					worth(t('round-designer.bluff.caught'), points.caught),
					worth(t('round-designer.bluff.all'), points.all),
					worth(t('round-designer.bluff.away'), points.away),
					worth(t('round-designer.bluff.honest'), points.honest)
				]),
				step(
					'next',
					'game.guess',
					'countOff',
					t('round-pages.nextGuesser'),
					t('round-pages.newQuestion')
				)
			]
		}
	};
}

function roomsSteps(shown: RoomsShown): Steps {
	const { game } = shown;
	const { types, alignments } = game;
	const { meet, plans, colourFrom } = game.rooms;
	const cards = 'game.types';
	const players = playersShown(shown);
	const plan = planShown(shown);
	const each = plan?.hostages[rowShown(shown)]?.each ?? [];
	const dealt = deck(game, players, []);
	const added = extraCards(game);
	const predicts = types.filter((card) => card.wins && 'predicts' in card.wins);
	const teamOf = (id: string) =>
		alignments.find((team) => team.id === cardOf(game, id)?.alignment)?.name ?? '';
	const round = (i: number, seconds: number): SubStep[] => {
		const path = `game.round-${i}`;
		return [
			step(
				'talk',
				path,
				'timer',
				t('round-pages.roomTalks'),
				t('round-pages.clockRuns', { clock: clockOf(seconds) }),
				[
					{
						label: t('round-pages.mayShow'),
						value: t(
							colourFrom !== undefined && players >= colourFrom
								? 'round-pages.cardOrColour'
								: 'round-pages.wholeCard'
						)
					}
				]
			),
			step(
				'leader',
				NOWHERE,
				'nominator',
				t('round-pages.leader'),
				t(i ? 'round-pages.leaderChanges' : 'round-pages.leaderFirst')
			),
			step(
				'hostages',
				path,
				'selectedOnly',
				t('round-pages.hostages'),
				t('round-pages.hostagesLine', { count: each[i] ?? 0 })
			),
			step('swap', NOWHERE, 'swap', t('round-pages.swap'), t('round-pages.swapLine'))
		];
	};
	return {
		setup: [
			deviceStep(),
			seatsStep(cards, game.setup),
			step('plan', 'game.round-0', 'countOff', t('round-pages.howLong'), undefined, [
				{
					label: t('round-pages.lengths'),
					value: plans.map((p) => String(p.seconds.length)).join(', ')
				}
			]),
			...(added.length
				? [
						step(
							'added',
							cards,
							'add',
							t('round-pages.addCards'),
							added.map((card) => card.one).join(', ')
						)
					]
				: [])
		],
		screens: {
			types: [
				step(
					'cards',
					cards,
					'deal',
					t('round-pages.cardEach'),
					t('election-designer.page.dealLine'),
					types.flatMap((card) => {
						const count = dealt.filter((id) => id === card.id).length;
						return count ? [{ label: card.one, value: String(count) }] : [];
					})
				),
				step('rooms', NOWHERE, 'players', t('round-pages.twoRooms'), t('round-pages.twoRoomsLine')),
				lookStep()
			],
			...Object.fromEntries(
				(plan?.seconds ?? []).map((seconds, i) => [`round-${i}`, round(i, seconds)])
			),
			end: [
				...predicts.map((card) =>
					step(
						`says-${card.id}`,
						cards,
						'asksText',
						t('round-pages.predicts', { role: card.one }),
						t('round-pages.predictsLine')
					)
				),
				step('show', NOWHERE, 'show', t('rooms-designer.endLine')),
				step(
					'same',
					'game.end',
					'alignment',
					t('round-pages.sameRoom', {
						seek: cardOf(game, meet.seek)?.one ?? '',
						hide: cardOf(game, meet.hide)?.one ?? ''
					}),
					undefined,
					[
						{
							label: t('round-pages.together'),
							value: t('round-pages.wins', { team: teamOf(meet.seek) })
						},
						{
							label: t('round-pages.apart'),
							value: t('round-pages.wins', { team: teamOf(meet.hide) })
						}
					]
				)
			]
		},
		over: types.flatMap((card) => {
			const { wins } = card;
			if (!wins) return [];
			const line =
				'predicts' in wins
					? t('rooms-designer.wins.predicts')
					: 'with' in wins
						? t('round-pages.endsWith', { role: cardOf(game, wins.with)?.one ?? '' })
						: t('round-pages.endsAway', { role: cardOf(game, wins.away)?.one ?? '' });
			return [step(`own-${card.id}`, cards, 'tag', card.one, line)];
		})
	};
}

function stepsOf(round: RoundGame, players: number): Steps {
	switch (round.kind) {
		case 'ask':
			return askSteps(round.game, players);
		case 'place':
			return placeSteps(round.game, players);
		case 'quick':
			return quickSteps(round.game);
		case 'bluff':
			return bluffSteps(round.game, players);
		case 'trick':
			return trickSteps(round.game);
		case 'rooms':
			return roomsSteps(round);
	}
}

/** Every step of a game played a round at a time, opened, in the order it is played. */
export function roundPages(round: RoundGame, players: number): FlowPage[] {
	const { deal, screens, winPart, wins } = roundOf(round);
	const { setup, screens: steps, over } = stepsOf(round, players);
	return [
		{ id: 'setup', icon: 'bag', title: t('game-flow.setUp'), layout: 'steps', steps: setup },
		...[...(deal ? [deal] : []), ...screens].map(({ id, icon, title }): FlowPage => ({
			id,
			icon,
			title,
			layout: 'steps',
			steps: steps[id] ?? []
		})),
		overPage(`game.${winPart}`, wins, over)
	];
}
