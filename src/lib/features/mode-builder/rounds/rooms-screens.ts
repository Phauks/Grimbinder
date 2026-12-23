/**
 * A game of two rooms on the Game designer (`round-screens.ts` has the other games played a
 * round at a time): its rounds, each with how many go over, then the end, where who is in the
 * same room decides it. The cards have a section of their own.
 */
import { tableShown } from '#lib/core/modes/table-edit.ts';
import type { RoomsParts } from '#lib/core/data/ruleset/read-rooms.ts';
import { rowFor } from '#lib/core/two-rooms/edit.ts';
import { cardOf, planFrom, type RoundPlan } from '#lib/core/two-rooms/rules.ts';
import { formatClock } from '#lib/features/word-games/clock-text.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { Round, RoundScreen } from './round-screens.ts';

/** A game of two rooms, with the choice of rounds and the table size it is shown at. */
export interface RoomsShown {
	game: RoomsParts;
	/** Which of `rooms.plans`. */
	plan: number;
	/** The number of players picked; none yet, a usual table's. */
	chosen?: number;
}

/** The part of the flowchart every round is, as the tests' steps name it (`rooms-forms.ts`). */
const ROUNDS = 'round';

export const planShown = ({ game, plan }: RoomsShown): RoundPlan | undefined =>
	game.rooms.plans[plan] ?? game.rooms.plans[0];

/** The table size shown: one that may play this many rounds. */
export function playersShown(shown: RoomsShown): number {
	const plan = planShown(shown);
	const usual = tableShown(shown.game, shown.chosen);
	return plan ? Math.min(shown.game.setup.max, Math.max(usual, planFrom(shown.game, plan))) : usual;
}

/** The row of the plan the table shown plays by. */
export function rowShown(shown: RoomsShown): number {
	const plan = planShown(shown);
	return plan ? rowFor(plan, playersShown(shown)) : 0;
}

/** What is about one round, or for the first, about the rounds as a whole. */
const holdsRound = (i: number): RegExp =>
	i === 0
		? /^game\.rooms(?!\.(meet|colourFrom))(?!\.plans\[\d+\]\.(seconds|hostages\[\d+\]\.each)\[[1-9])/
		: new RegExp(`^game\\.rooms\\.plans\\[\\d+\\]\\.(seconds|hostages\\[\\d+\\]\\.each)\\[${i}\\]`);

export function roomsRound(shown: RoomsShown): Round {
	const { game } = shown;
	const plan = planShown(shown);
	const row = plan?.hostages[rowShown(shown)];
	const { seek, hide } = game.rooms.meet;
	const [seeker, hider] = [seek, hide].map((id) => cardOf(game, id));
	const names = { seek: seeker?.one ?? '', hide: hider?.one ?? '' };
	const teamOf = (card: typeof seeker) => game.alignments.find(({ id }) => id === card?.alignment);
	const rounds = (plan?.seconds ?? []).map((seconds, i): RoundScreen => {
		const clock = formatClock(seconds * 1000);
		const count = row?.each[i] ?? 0;
		return {
			id: `${ROUNDS}-${i}`,
			icon: 'timer',
			title: t('two-rooms.roundLength', { number: i + 1 }),
			small: t('rooms-designer.eachWay', { count }),
			line: t('rooms-designer.roundLine', { clock, count }),
			clock,
			rooms: { over: count },
			also: [ROUNDS],
			holds: holdsRound(i)
		};
	});
	const win = (card: typeof seeker, line: string) => {
		const team = teamOf(card);
		return team ? [{ id: `team-${team.id}`, name: team.name, line }] : [];
	};
	return {
		deal: {
			id: 'types',
			icon: 'deal',
			title: t('modes.designer.deal'),
			small: '',
			line: t('rooms-designer.dealLine'),
			holds: /^game\.types/
		},
		screens: [
			...rounds,
			{
				id: 'end',
				icon: 'alignment',
				title: t('rooms-designer.end'),
				small: t('rooms-designer.sameWins', { team: teamOf(seeker)?.name ?? '' }),
				line: t('rooms-designer.endLine'),
				rooms: { meet: [seek, hide] },
				holds: /^game\.rooms\.(meet|colourFrom)/
			}
		],
		winPart: 'end',
		wins: [
			...win(seeker, t('rooms-designer.winSame', names)),
			...win(hider, t('rooms-designer.winApart'))
		]
	};
}
