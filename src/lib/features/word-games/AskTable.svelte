<script lang="ts">
	import { tableFeatures } from '#lib/core/data/ruleset/features.ts';
	import type { AskTableView } from '#lib/core/word-games/ask-party.ts';
	import { askRest, askRole, type AskRules } from '#lib/core/word-games/ask-rules.ts';
	import type { RoundClock } from '#lib/core/word-games/table.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import type { RingSeat, SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import type { Snippet } from 'svelte';
	import { askEndText } from './ask-text.ts';
	import TableClock from './TableClock.svelte';

	/**
	 * A secret word game of questions on the one game screen (TableGameScreen), for one phone
	 * passed round and for each player's own device: the players sit round the table with the
	 * clock in the middle, and marked on their seats are the one who answers, whoever found the
	 * word, and the roles once they are shown. How each turn is taken is the device's own (`turn`).
	 */
	interface Props {
		rules: AskRules;
		table: AskTableView;
		clock: RoundClock;
		/** The clock of the role that talks over whom to name. */
		talk?: RoundClock;
		/** The seats to stand out. */
		acting: readonly number[];
		/** The middle while the cards are dealt. */
		card: Snippet;
		turn: Snippet<[wide: boolean]>;
		/** Tapping a seat the table offers picks it. */
		onseat?: (seat: number) => void;
		picked?: number | null;
		/** The seat that can't be picked: this device's own. */
		spared?: number;
		ontimeup: () => void;
		/** Run or pause the clock, on the device that may. */
		onrun?: (run: boolean) => void;
	}

	let {
		rules,
		table,
		clock,
		talk,
		acting,
		card,
		turn,
		onseat,
		picked,
		spared,
		ontimeup,
		onrun
	}: Props = $props();

	const answerer = $derived(rules.questions.answerer.one);
	const rest = $derived(askRest(rules).id);

	/** The role a seat has shown: every one but the rest's at the end, and a role as it names. */
	function shownRole(seat: number): string | undefined {
		if (table.end) return table.end.roles[seat] ?? undefined;
		return table.namers.includes(seat) ? table.search?.by : undefined;
	}

	function marksOf(seat: number): SeatMark[] {
		const marks: SeatMark[] = [];
		if (seat === table.answerer && table.phase !== 'deal') marks.push({ text: answerer });
		if (table.phase === 'deal' && table.seen.includes(seat))
			marks.push({ text: t('word-games.mark.seen'), kind: 'done' });
		if (seat === table.finder) marks.push({ text: t('word-games.foundIt'), kind: 'done' });
		const role = shownRole(seat);
		if (role && role !== rest) marks.push({ text: askRole(rules, role).one, kind: 'now' });
		return marks;
	}
	const seats = $derived<RingSeat[]>(
		table.players.map((name, seat) => ({
			name,
			marks: marksOf(seat),
			acting: acting.includes(seat),
			...(onseat
				? { picked: seat === picked, disabled: seat === spared || !table.offered.includes(seat) }
				: {})
		}))
	);
</script>

{#snippet centre()}
	{#if table.phase === 'deal'}{@render card()}
	{:else if table.phase === 'ask'}
		<TableClock {clock} {ontimeup} {onrun} testid="{rules.id}-clock" />
	{:else if table.end}
		<p class="who" data-testid="{rules.id}-outcome">{askEndText(rules, table)}</p>
	{:else if talk}
		<TableClock clock={talk} ontimeup={() => {}} testid="{rules.id}-talk" />
	{:else if table.ranOut}
		<p class="who">
			{table.ranOut === 'answers' ? t('word-games.answersOut') : t('word-games.timeUp')}
		</p>
	{/if}
{/snippet}
{#snippet turnAndPile(wide: boolean)}
	{#if table.phase === 'ask' && table.answers}
		<p class="lead">
			{t('word-games.yesNoLeft')}
			<CountBadge count={table.answers.yesNo} testid="{rules.id}-yes-no" />
		</p>
	{/if}
	{@render turn(wide)}
{/snippet}

<TableGameScreen
	testid={rules.id}
	features={tableFeatures(rules)}
	name={rules.name}
	status={[
		table.category ?? t('word-games.ownWords'),
		t('word-games.answererIs', { role: answerer, name: table.players[table.answerer] ?? '' })
	].join(' · ')}
	phase={table.phase}
	{seats}
	{onseat}
	{centre}
	turn={turnAndPile}
/>
