<script lang="ts">
	import { teamTone } from '#lib/core/data/character-type.ts';
	import type { CountRule } from '#lib/core/data/ruleset/deal-counts.ts';
	import { tableShown } from '#lib/core/modes/table-edit.ts';
	import { dealtOf } from '#lib/core/word-games/ask-rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import FlowChart, { type FlowLine, type FlowStep } from '../FlowChart.svelte';
	import FlowOpened from '../FlowOpened.svelte';
	import { ruleWords } from '../dealing/rule-words.ts';
	import type { FlowTeam } from '../dealing/TeamCounts.svelte';
	import { deck } from '#lib/core/two-rooms/two-rooms.ts';
	import { setUpStep } from '../table/page-steps.ts';
	import type { RoundGame } from './round-games.ts';
	import { roundPages } from './round-pages.ts';
	import { playersShown } from './rooms-screens.ts';
	import { roundOf, type RoundScreen } from './round-screens.ts';

	/**
	 * How a game played a round at a time goes, on the Game designer's flowchart: its sides and
	 * roles, then each screen of the round, and who wins it. Tapping a step opens its own
	 * page (`round-pages.ts`), whose details pick the screen they are set on.
	 */
	interface Props {
		round: RoundGame;
		/** The screen picked, for the step it is. */
		screen: string | undefined;
		current?: string;
		/** The number of players it is shown at, a usual table's until one is picked. */
		chosen?: number;
		onPlayers: (players: number) => void;
		/** Goes to an editor section, or a screen of the round (`game.questions`). */
		onPick: (path: string) => void;
		/** The editor's sections. */
		places: ReadonlySet<string>;
		/** The step whose page is open; none, the chart. */
		open?: string;
		tested?: ReadonlySet<string>;
		failed?: ReadonlySet<string>;
		lines?: readonly FlowLine[];
	}
	let {
		round,
		screen,
		current,
		chosen,
		onPlayers,
		onPick,
		places,
		open = $bindable(),
		tested,
		failed,
		lines
	}: Props = $props();

	const { game } = $derived(round);
	const { deal, screens, winPart, wins } = $derived(roundOf(round));
	const players = $derived(round.kind === 'rooms' ? playersShown(round) : tableShown(game, chosen));

	type Role = { id: string; one: string; many: string; rest?: true };
	/** The rule each role is dealt by: the setup's own, or one of each beside everyone else. */
	const ruleOf = ({ id, rest }: Role): CountRule | undefined =>
		game.setup.counts?.[id] ??
		(game.setup.counts ? undefined : rest ? { kind: 'rest' } : { kind: 'same', count: 1 });
	const counted = (role: Role, count: number) => ({
		id: role.id,
		name: count === 1 ? role.one : role.many,
		count: { least: count, most: count },
		why: ruleWords(ruleOf(role), '')
	});
	const single = (id: string, name: string) => counted({ id, one: name, many: name }, 1);

	/** The cards a game of two rooms deals with none added, by side. */
	function roomsTeams({ game }: Extract<RoundGame, { kind: 'rooms' }>): FlowTeam[] {
		const cards = deck(game, players, []);
		return game.alignments.map(({ id, name }) => ({
			id,
			name,
			tone: teamTone(id, game),
			informed: false,
			roles: game.types.flatMap((card) => {
				const count = cards.filter((dealt) => dealt === card.id).length;
				if (card.alignment !== id || !count) return [];
				const named = count === 1 ? card.one : card.many;
				return [{ id: card.id, name: named, count: { least: count, most: count } }];
			})
		}));
	}

	const teams = $derived.by((): FlowTeam[] => {
		if (round.kind === 'rooms') return roomsTeams(round);
		if (round.kind === 'quick' || round.kind === 'trick' || round.kind === 'bluff') {
			const roles =
				round.kind !== 'bluff'
					? []
					: [
							single('guesser', round.game.answers.guesser.one),
							...round.game.types.map((role) => counted(role, role.rest ? players - 2 : 1))
						];
			const name = t('round-designer.forThemselves');
			return [{ id: 'everyone', name, tone: undefined, informed: false, roles }];
		}
		// The one who answers without a role of their own is on the side of the rest.
		const answerer =
			round.kind === 'ask' && !round.game.questions.answerer.hasRole
				? round.game.questions.answerer.one
				: undefined;
		const dealt = new Map<string, number>(
			round.kind === 'ask'
				? dealtOf(round.game, players)
				: round.game.types.filter((role) => !role.rest).map(({ id }) => [id, 1])
		);
		const others = [...dealt.values()].reduce((sum, n) => sum + n, answerer ? 1 : 0);
		const { alignments, types } = round.game;
		return alignments.map((team) => {
			const roles = types.filter((role) => role.alignment === team.id);
			return {
				id: team.id,
				name: team.name,
				tone: teamTone(team.id, round.game),
				informed: 'informed' in team && !!team.informed,
				roles: [
					...(answerer && roles.some((role) => role.rest) ? [single('answerer', answerer)] : []),
					...roles.map((role) =>
						counted(role, role.rest ? Math.max(0, players - others) : (dealt.get(role.id) ?? 0))
					)
				]
			};
		});
	});

	const step = ({ id, icon, title, line, also }: RoundScreen): FlowStep => ({
		part: id,
		also,
		id,
		icon,
		title,
		line
	});
	const [first, ...rest] = $derived([...(deal ? [deal] : []), ...screens].map(step));
	const pages = $derived(roundPages(round, players));
	/** Each screen of the round is somewhere to go too. */
	const goes = $derived(new Set([...places, ...screens.map(({ id }) => `game.${id}`)]));
	const picker = $derived({
		min: game.setup.min,
		max: game.setup.max,
		shown: players,
		onchange: onPlayers
	});
</script>

{#if first}
	<FlowOpened {pages} bind:open players={picker} {onPick} places={goes} {failed}>
		{#snippet chart(onOpen)}
			<FlowChart
				players={picker}
				dealt={round.kind === 'quick' || round.kind === 'trick' ? undefined : players}
				{teams}
				before={setUpStep(pages[0]!)}
				deal={first}
				round={rest}
				{winPart}
				{wins}
				current={current === 'round' ? (screen ?? screens[0]?.id) : current}
				onPick={(part) => onPick(`game.${part}`)}
				{onOpen}
				{tested}
				{failed}
				{lines}
			/>
		{/snippet}
	</FlowOpened>
{/if}
