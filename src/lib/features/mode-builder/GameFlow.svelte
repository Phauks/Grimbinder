<script lang="ts">
	import { spansAt } from '#lib/core/data/ruleset/deal-counts.ts';
	import { teamTone } from '#lib/core/data/character-type.ts';
	import { withoutNumber } from '#lib/core/data/ruleset/round-names.ts';
	import type { Character } from '#lib/core/data/index.ts';
	import type { GameParts } from '#lib/core/data/ruleset/types.ts';
	import { teamWins } from '#lib/features/modes/win-words.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import FlowChart, { type FlowLine, type FlowStep } from './FlowChart.svelte';
	import { ruleWords } from './dealing/rule-words.ts';
	import type { CountChange, FlowTeam } from './dealing/TeamCounts.svelte';
	import type { FlowNote } from './flow-notes.ts';

	/**
	 * How the game being written plays, as a flowchart (Trevor, 2026-12-18: "the final product on
	 * the right", "a flowchart that showcases how various things work"): its teams with how many
	 * of each character type at a number of players, then the deal, each phase of a round, what a
	 * death does and how the game ends, looping back to the next round until a team has won. Every
	 * step comes from the game's parts, and tapping one goes to that part's settings.
	 */
	interface Props {
		/** The parts as the game plays them (`partsAsPlayed`). */
		parts: Partial<GameParts>;
		/** The game's characters, shown on their team's card. */
		cast?: readonly Character[];
		/** The number of players it is shown at, a usual table's until one is picked. */
		chosen?: number;
		onPlayers: (players: number) => void;
		/** The game's characters that change how many of each type are dealt. */
		changes?: readonly CountChange[];
		/** Game parts the file changes from its game, marked. */
		changed: ReadonlySet<string>;
		/** The part whose settings are in view, outlined. */
		current?: string;
		/** Goes to a part's settings. */
		onPick: (part: string) => void;
		/** Parts the test in view plays through, marked dashed (M100). */
		tested?: ReadonlySet<string>;
		/** Parts where a test fails, outlined in the accent. */
		failed?: ReadonlySet<string>;
		/** One line on how the game's tests went, above the teams; set while it has tests. */
		testsLine?: { text: string; failing: boolean };
		/** The game's modes and rules being tried, in one line above the teams; set for a game. */
		trying?: FlowNote;
		/** Which of those change each step, by step. */
		notes?: Readonly<Record<string, FlowNote>>;
	}
	let {
		parts,
		cast = [],
		chosen,
		onPlayers,
		changes,
		changed,
		current,
		onPick,
		tested,
		failed,
		testsLine,
		trying,
		notes = {}
	}: Props = $props();

	const host = $derived(parts.terms?.host ?? t('modes.designer.aHost'));
	const role = $derived((parts.terms?.role ?? t('modes.designer.aRole')).toLowerCase());
	const setup = $derived(parts.setup);
	const min = $derived(setup?.min ?? 1);
	const max = $derived(Math.max(min, setup?.max ?? min));
	const players = $derived(Math.min(max, Math.max(min, chosen ?? min + 3)));
	const spans = $derived(setup && spansAt(setup, players));
	const teamTypes = (team: string) =>
		(parts.types ?? []).filter((type) => type.alignment === team && type.role !== 'rule');

	const teams = $derived(
		(parts.alignments ?? []).map((team): FlowTeam => {
			const types = teamTypes(team.id);
			return {
				id: team.id,
				name: team.name,
				tone: teamTone(team.id, { alignments: parts.alignments ?? [] }),
				informed: !!team.informed,
				roles: types.map((type) => {
					const { id } = type;
					// One that joins beyond the table is never dealt.
					if ((type.role ?? 'dealt') !== 'dealt') return { id, name: type.many, count: undefined };
					const count = spans && (spans[id] ?? { least: 0, most: 0 });
					return {
						id,
						name: count?.least === 1 && count.most === 1 ? type.one : type.many,
						count,
						why: setup?.counts
							? ruleWords(setup.counts[id], host)
							: t('deal-designer.rule.pickAny', { host })
					};
				}),
				...(cast.length
					? { cast: cast.filter((c) => types.some((type) => type.id === c.type)) }
					: {})
			};
		})
	);

	const nightLine = $derived(
		parts.host && parts.host.by !== 'person'
			? t('modes.designer.nightNarrated', { host })
			: t('modes.designer.nightHost', { host })
	);
	const dayLine = $derived.by(() => {
		const day = parts.day;
		if (!day || day.kind === 'none') return t('modes.designer.dayNone', { host });
		const votes = t(`modes.designer.votes.${day.votes}`);
		const elimination = parts.terms?.elimination ?? t('modes.designer.anElimination');
		return day.kind === 'block'
			? t('modes.designer.dayBlock', { votes, outcome: elimination })
			: t('modes.designer.dayMajority', { votes, outcome: elimination });
	});
	const deathLine = $derived.by(() => {
		const death = parts.death;
		if (!death) return '';
		return [
			death.reveal === 'character'
				? t('modes.designer.deathShown', { role })
				: t('modes.designer.deathHidden'),
			death.speak ? t('modes.designer.deathSpeak') : t('modes.designer.deathSilent'),
			death.vote === 'once' ? t('modes.designer.deathVote') : t('modes.designer.deathNoVote')
		].join(', ');
	});
	const round = $derived<FlowStep[]>([
		...(parts.rounds?.phases ?? []).map((phase): FlowStep => ({
			part: phase.runs,
			id: phase.runs,
			icon: phase.runs === 'night' ? 'night' : 'day',
			title: withoutNumber(phase.name),
			line: phase.runs === 'night' ? nightLine : dayLine,
			note: notes[phase.runs]
		})),
		{
			part: 'death',
			id: 'death',
			icon: 'dead',
			title: t('modes.designer.death'),
			line: deathLine,
			note: notes.death
		}
	]);
	const deal = $derived<FlowStep>({
		part: 'setup',
		id: 'deal',
		icon: 'deal',
		title: t('modes.designer.deal'),
		line:
			setup && !setup.counts
				? t('modes.designer.dealFree', { host, role })
				: t('modes.designer.dealTable', { role }),
		note: notes.setup
	});
	const wins = $derived(
		(parts.alignments ?? []).map((team) => ({
			id: team.id,
			name: team.name,
			line: parts.types
				? teamWins({ types: parts.types, alignments: parts.alignments ?? [] }, team)
				: ''
		}))
	);
	const lines = $derived<FlowLine[]>([
		...(trying
			? [
					{
						id: 'trying',
						icon: trying.warn ? ('warning' as const) : ('fabled' as const),
						text: `${t('modes.designer.trying')}:`,
						names: trying.text,
						warn: trying.warn
					}
				]
			: []),
		...(testsLine
			? [
					{
						id: 'tests',
						icon: testsLine.failing ? ('warning' as const) : ('check' as const),
						...testsLine
					}
				]
			: [])
	]);
</script>

<FlowChart
	players={setup && { min, max, shown: players, onchange: onPlayers }}
	{lines}
	{teams}
	dealt={spans && players}
	{changes}
	{deal}
	{round}
	winPart="alignments"
	won={t('modes.designer.won')}
	{wins}
	winNote={notes.alignments}
	{changed}
	{current}
	{onPick}
	{tested}
	{failed}
/>
