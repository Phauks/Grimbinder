<script lang="ts">
	import { tableFeatures } from '#lib/core/data/ruleset/features.ts';
	import type { PlaceTableView } from '#lib/core/word-games/place-party.ts';
	import { outsideRole, type PlaceRules } from '#lib/core/word-games/place-rules.ts';
	import type { RoundClock } from '#lib/core/word-games/table.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { RingSeat, SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import type { Snippet } from 'svelte';
	import PointsTable from './PointsTable.svelte';
	import { placeEndText } from './place-text.ts';
	import PlaceList from './PlaceList.svelte';
	import TableClock from './TableClock.svelte';

	/**
	 * A secret word game of places on the one game screen (TableGameScreen), for one phone passed round and for each
	 * player's own device: the players sit round the table with the clock in the middle, each
	 * seat marked with who asks, who accuses and, at the end, who didn't know the place. Every place is a view
	 * beside a wide table; a phone's turn shows them under the ring. How each turn is taken is
	 * the device's own (`turn`).
	 */
	interface Props {
		rules: PlaceRules;
		table: PlaceTableView;
		clock: RoundClock;
		/** The seats the game waits for. */
		waiting: readonly number[];
		/** Who accuses now, chosen on one phone or told by the room. */
		accuser?: number;
		/** The middle while the cards are dealt. */
		card: Snippet;
		turn: Snippet<[wide: boolean]>;
		/** Tapping a seat answers what the turn asks; `can` says which seats may be. */
		onseat?: (seat: number) => void;
		can?: (seat: number) => boolean;
		/** The seat tapped, while one is asked for. */
		picked?: number;
		/** Whether seats show what is picked: not when a tap is the whole answer. */
		picking?: boolean;
		ontimeup: () => void;
		/** Run or pause the clock, on the device that may. */
		onrun?: (run: boolean) => void;
	}

	let {
		rules,
		table,
		clock,
		waiting,
		accuser,
		card,
		turn,
		onseat,
		can = () => true,
		picked,
		picking = false,
		ontimeup,
		onrun
	}: Props = $props();

	const added = $derived(table.end?.added ?? []);

	function marksOf(seat: number): SeatMark[] {
		const marks: SeatMark[] = [];
		if (table.phase === 'deal' && table.seen.includes(seat))
			marks.push({ text: t('word-games.mark.seen'), kind: 'done' });
		if (seat === table.asking) marks.push({ text: t('word-games.mark.asking'), kind: 'now' });
		if (seat === accuser) marks.push({ text: t('word-games.mark.accuser'), kind: 'now' });
		if (seat === table.odd) marks.push({ text: outsideRole(rules).one, kind: 'now' });
		if (added[seat]) marks.push({ text: `+${added[seat]}` });
		return marks;
	}
	const seats = $derived<RingSeat[]>(
		table.players.map((name, seat) => ({
			name,
			marks: marksOf(seat),
			acting: waiting.includes(seat),
			...(onseat ? { disabled: !can(seat) } : {}),
			...(onseat && picking ? { picked: seat === picked } : {})
		}))
	);
</script>

{#snippet centre()}
	{#if table.phase === 'deal'}{@render card()}
	{:else if table.phase === 'ask'}
		<TableClock {clock} {ontimeup} {onrun} testid="{rules.id}-clock" />
	{:else if table.phase === 'accuse' || table.phase === 'guess'}
		<TableClock {clock} ontimeup={() => {}} testid="{rules.id}-clock" />
	{:else if table.phase === 'final'}
		<p class="who">{t('word-games.timeUp')}</p>
	{:else if table.end}
		<p class="who" data-testid="{rules.id}-outcome">
			{placeEndText(rules, table)}
		</p>
	{/if}
{/snippet}
{#snippet places()}<PlaceList {rules} columns={2} />{/snippet}
{#snippet points()}
	<PointsTable players={table.players} points={table.points} {added} testid="{rules.id}-points" />
{/snippet}

<TableGameScreen
	testid={rules.id}
	features={tableFeatures(rules)}
	name={rules.name}
	status={t(`word-games.placePhase.${table.phase}`, { role: outsideRole(rules).one })}
	phase={table.phase}
	{seats}
	{onseat}
	{centre}
	{turn}
	views={[
		{
			value: 'places',
			label: t('word-games.places'),
			icon: 'script',
			content: places,
			wideOnly: true
		},
		{ value: 'points', label: t('word-games.points'), icon: 'achievement', content: points }
	]}
/>
