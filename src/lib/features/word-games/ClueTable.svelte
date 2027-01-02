<script lang="ts">
	import { tableFeatures } from '#lib/core/data/ruleset/features.ts';
	import type { ClueTableView } from '#lib/core/word-games/clues-party.ts';
	import { roleOf, type WordRules } from '#lib/core/word-games/rules.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { RingSeat, SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import type { Snippet } from 'svelte';
	import ArtistInks from './ArtistInks.svelte';
	import { endText, outText } from './clue-text.ts';
	import PointsTable from './PointsTable.svelte';
	import WordGrid from './WordGrid.svelte';

	/**
	 * A secret word game on the one game screen (Trevor, 2026-12-22: "make all game screens
	 * children like storyteller"), for one phone passed round and for each player's own device:
	 * the players sit round the table, each seat marked as the cards are seen, the clues go round
	 * and players go out, and the vote is a tap on one. A word grid is open to the whole table, as
	 * on the table itself; only the word is secret. A drawing sits in the middle, and takes a
	 * phone's whole width while someone draws or names it. How each turn is taken is the device's
	 * own (`turn`).
	 */
	interface Props {
		rules: WordRules;
		table: ClueTableView;
		/** The seats the game waits for. */
		waiting: readonly number[];
		/** The middle while the cards are dealt; none on a device with no card to show. */
		card?: Snippet;
		/** The drawing, to draw on or to look at. */
		pad: Snippet;
		turn: Snippet<[wide: boolean]>;
		/** Tapping a seat votes for it. */
		onseat?: (seat: number) => void;
		/** The seat voted for, while voting. */
		picked?: number | null;
		/** The seat that can't be voted for: this device's own. */
		spared?: number;
		/** Tapping a word of the grid guesses it. */
		onword?: (word: string) => void;
		word?: string;
	}

	let { rules, table, waiting, card, pad, turn, onseat, picked, spared, onword, word }: Props =
		$props();

	const name = (seat: number | undefined) =>
		seat === undefined ? '' : (table.players[seat] ?? '');
	const draws = $derived(rules.clues.by === 'draw');
	const drawn = $derived(table.strokes.length);
	const before = $derived(table.phase === 'word' || table.phase === 'deal');
	const naming = $derived(table.phase === 'clues' || table.phase === 'guess');
	const gridOpen = $derived(!!table.grid && naming);
	const added = $derived(table.end?.added ?? []);
	const master = $derived(rules.word.master?.one ?? '');

	/** A seat's role once the table knows it, for one who didn't hold the word. */
	function oddAt(seat: number): string | undefined {
		// Where play goes on after a vote, the middle names who went out, and seats say Out.
		const last = rules.vote.until === 'once' && table.out?.seat === seat ? table.out.role : null;
		const id = table.end ? table.end.roles[seat] : last;
		const role = id ? roleOf(rules, id) : undefined;
		return role?.rest ? undefined : role?.one;
	}
	function marksOf(seat: number): SeatMark[] {
		const marks: SeatMark[] = [];
		const odd = oddAt(seat);
		if (seat === table.master) marks.push({ text: master });
		else if (!table.end && !table.left.includes(seat))
			return [{ text: t('word-games.out'), kind: 'off' }];
		if (table.phase === 'deal' && table.seen.includes(seat))
			marks.push({ text: t('word-games.mark.seen'), kind: 'done' });
		if (table.said.includes(seat))
			marks.push({ text: draws ? t('word-games.stateDrew') : t('word-games.said'), kind: 'done' });
		if (odd) marks.push({ text: odd, kind: 'now' });
		if (added[seat]) marks.push({ text: `+${added[seat]}` });
		return marks;
	}
	const seats = $derived<RingSeat[]>(
		table.players.map((name, seat) => ({
			name,
			marks: marksOf(seat),
			// Everyone votes at once, so no seat stands out then.
			acting: table.phase !== 'vote' && waiting.includes(seat),
			...(onseat
				? { picked: seat === picked, disabled: seat === spared || !table.left.includes(seat) }
				: {})
		}))
	);

	const status = $derived.by(() => {
		const { round, rounds } = table;
		const parts = [
			// A player who writes the word may leave its category out.
			table.category ?? (table.master === undefined ? t('word-games.ownWords') : undefined),
			...(rules.vote.until === 'won'
				? [
						t('word-games.clueRound', { round: table.turn }),
						t('word-games.stillIn', { count: table.left.length })
					]
				: [
						draws
							? t('word-games.lap', { lap: round, laps: rounds })
							: t('word-games.round', { round, rounds })
					])
		];
		return parts.filter(Boolean).join(' · ');
	});
</script>

{#snippet wordGrid(large: boolean)}
	{#if table.grid}
		<WordGrid
			words={table.grid}
			label={t('word-games.gridLabel', { count: table.grid.length })}
			placed
			{large}
			onpick={onword}
			picked={word}
			testid="{rules.id}-grid"
		/>
	{/if}
{/snippet}
<!-- Who gives a clue, or who was caught: in the middle, or beside it when a grid is there. -->
{#snippet now()}
	{#if table.now}
		<p class="lead">{t('word-games.givingClue')}</p>
		<p class="who" data-testid="{rules.id}-now"><PlayerBadge name={name(table.now.seat)} /></p>
	{:else if table.end}
		<p class="who" data-testid="{rules.id}-outcome">{endText(rules, table)}</p>
	{:else if table.out !== undefined}
		<p class="who" data-testid="{rules.id}-out">{outText(rules, table)}</p>
	{/if}
{/snippet}
{#snippet middle(wide: boolean)}
	{#if before}
		{#if card && table.phase === 'deal'}{@render card()}
		{:else if table.master !== undefined}
			<p class="lead">{master}</p>
			<p class="who"><PlayerBadge name={name(table.master)} /></p>
		{/if}
	{:else if draws}<div class="pad">{@render pad()}</div>
	{:else if wide && gridOpen}{@render wordGrid(true)}
	{:else}{@render now()}{/if}
{/snippet}

{#snippet inks(list: boolean)}
	<ArtistInks
		players={table.players}
		artists={table.left}
		{drawn}
		drawing={table.phase === 'clues'}
		{list}
	/>
{/snippet}
{#snippet stage()}
	{@render pad()}
	{@render inks(false)}
{/snippet}
{#snippet beside(wide: boolean)}
	{#if gridOpen}
		{#if wide}{@render now()}{:else}{@render wordGrid(false)}{/if}
	{/if}
	<!-- Whose line is whose, where the drawing in the middle has no room to say so. -->
	{#if draws && !wide && table.phase === 'vote'}{@render inks(false)}{/if}
	{@render turn(wide)}
	{#if draws && wide && !before && !table.end}{@render inks(true)}{/if}
{/snippet}
{#snippet points()}
	<PointsTable players={table.players} points={table.points} {added} testid="{rules.id}-points" />
{/snippet}

<TableGameScreen
	testid={rules.id}
	features={tableFeatures(rules)}
	name={rules.name}
	{status}
	phase={table.phase}
	{seats}
	{onseat}
	centre={middle}
	stage={draws && naming ? stage : undefined}
	turn={beside}
	views={rules.vote.points
		? [{ value: 'points', label: t('word-games.points'), icon: 'achievement', content: points }]
		: undefined}
/>

<style>
	/* As large as the seats round it leave: the ring's height counts too. */
	.pad {
		width: min(100%, 62dvh);
	}
</style>
