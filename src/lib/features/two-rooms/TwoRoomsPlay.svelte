<script lang="ts">
	import { tableFeatures } from '#lib/core/data/ruleset/features.ts';
	import { untrack } from 'svelte';
	import type { RoundClock } from '#lib/core/word-games/table.ts';
	import { NEITHER } from '#lib/core/data/ruleset/read-rooms.ts';
	import { sidesOf, type RoomsRules } from '#lib/core/two-rooms/rules.ts';
	import type {
		RoomIndex,
		TwoRoomsAction,
		TwoRoomsSeatView,
		TwoRoomsTableView
	} from '#lib/core/two-rooms/two-rooms.ts';
	import { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import WordClock from '#lib/features/word-games/WordClock.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import HoldToSee from '#lib/ui/primitives/HoldToSee.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import CardFace from './CardFace.svelte';
	import TwoRoomsResult from './TwoRoomsResult.svelte';
	import { sideName } from './rooms-text.ts';

	/**
	 * A game of two rooms on one player's phone (Trevor, 2026-12-18: picked "Each player's
	 * phone"), on the one game screen (TableGameScreen): the players in their room now sit in the
	 * ring, the clock in the middle, and their card to hold and to show in the turn. A tap on a
	 * seat names the room's first leader, points at a new one, or picks a hostage. The room server
	 * sends only what this seat may see (core/party); a phone that joined after the deal watches
	 * everyone, with no card.
	 */
	interface Props {
		rules: RoomsRules;
		table: TwoRoomsTableView;
		mine?: TwoRoomsSeatView;
		/** When `table` arrived on this phone: its clock counts on from then. */
		received: number;
		hosting: boolean;
		act: (action: TwoRoomsAction) => void;
		onnewgame: () => void;
	}

	let { rules, table, mine, received, hosting, act, onnewgame }: Props = $props();

	const room = $derived<RoomIndex>(mine?.room ?? 0);
	/** The seats in the ring: this player's room, or everyone when watching. */
	const members = $derived(table.rooms.flatMap((r, seat) => (!mine || r === room ? [seat] : [])));
	const leader = $derived(table.leaders[room]);
	const leading = $derived(mine !== undefined && leader === mine.seat);
	const others = $derived(members.filter((seat) => seat !== mine?.seat));
	const clock = $derived<RoundClock>(
		table.clock.running ? { left: table.clock.left, since: received } : { left: table.clock.left }
	);
	const pointing = (seat: number) =>
		table.points.filter((p, s) => p === seat && table.rooms[s] === table.rooms[seat]).length;

	/** The card held up to another player, or only its colour; none while it's in the hand. */
	let showing = $state<'card' | 'colour'>();
	/** The answers a card that predicts may give, in the order the file lists the sides. */
	const answers = $derived([
		...rules.alignments.map((side) => side.id).filter((id) => sidesOf(rules).includes(id)),
		NEITHER
	]);
	let picked = $state<string>();
	const answer = $derived(picked ?? answers[0]!);

	/** What a tap on a seat does now, if anything. */
	const asks = $derived.by(() => {
		if (!mine) return undefined;
		if (['ready', 'round', 'pick'].includes(table.phase) && leader === null) return 'appoint';
		if (table.phase === 'round' && table.clock.running) return 'point';
		if (table.phase === 'pick' && leading && !mine.picks) return 'hostages';
		return undefined;
	});
	const hostages = new SeatPicks();
	// Each time the leader is asked, they pick afresh; others acting never undoes a pick.
	$effect.pre(() => {
		if (asks !== 'hostages') return;
		return untrack(() => hostages.offer(others, table.hostages[room]));
	});
	function tapSeat(seat: number) {
		if (asks === 'appoint') act({ type: 'appoint', seat });
		else if (asks === 'point')
			act({ type: 'point', seat: table.points[mine!.seat] === seat ? null : seat });
		else hostages.toggle(seat);
	}
	const chosen = (seat: number) => {
		if (asks === 'point') return { picked: table.points[mine!.seat] === seat };
		return asks === 'hostages' ? { picked: hostages.chosen.includes(seat) } : {};
	};

	function marksOf(seat: number): SeatMark[] {
		if (table.phase === 'done')
			return table.won?.[seat] ? [{ text: t('two-rooms.won'), kind: 'done' }] : [];
		const count = table.phase === 'round' ? pointing(seat) : 0;
		return [
			...(table.leaders.includes(seat)
				? [{ text: t('two-rooms.leader'), kind: 'now' as const }]
				: []),
			...(seat === mine?.seat ? [{ text: t('two-rooms.you') }] : []),
			// A full room has only space for the number.
			...(count
				? [{ text: members.length > 10 ? String(count) : t('two-rooms.pointing', { count }) }]
				: []),
			...(mine?.picks?.includes(seat) ? [{ text: t('two-rooms.hostage') }] : [])
		];
	}

	const status = $derived(
		[
			table.phase === 'done'
				? t('two-rooms.gameOver')
				: t('two-rooms.round', { number: table.round + 1, count: table.rounds }),
			mine ? t('two-rooms.room', { number: room + 1 }) : t('two-rooms.watching')
		].join(' · ')
	);
	const winLine = $derived(rules.alignments.find((side) => side.id === table.winner)?.winLine);
	const nameOf = (seat: number | null) => (seat === null ? '' : (table.names[seat] ?? ''));
	/** What to do now, in a line. */
	const line = $derived.by(() => {
		if (asks === 'appoint') return t('two-rooms.chooseLeader');
		if (asks === 'point') return t('two-rooms.newLeader');
		if (asks === 'hostages') return t('two-rooms.tapHostages');
		if (table.phase === 'ready') return hosting ? '' : t('two-rooms.waitingStart');
		if (table.phase === 'pick' && mine && !mine.picks)
			return t('two-rooms.picking', { name: nameOf(leader) });
		if (table.phase === 'pick' && mine) return t('two-rooms.waitingRoom', { number: 2 - room });
		if (table.phase === 'swap' && leading && table.sent[room])
			return t('two-rooms.waitingFor', { name: nameOf(table.leaders[(1 - room) as RoomIndex]) });
		return '';
	});
</script>

{#if showing && mine}
	<!-- Held up to one other player: the whole screen is the card or its colour. -->
	<div class="shown" data-testid="two-rooms" data-phase="showing">
		<CardFace {rules} card={mine.card} team={mine.team} colourOnly={showing === 'colour'} big />
		<Button variant="accent" onclick={() => (showing = undefined)}>{t('two-rooms.hide')}</Button>
	</div>
{:else}
	<TableGameScreen
		testid="two-rooms"
		features={tableFeatures(rules)}
		name={rules.name}
		{status}
		phase={table.phase}
		seats={members.map((seat) => ({
			seat,
			name: table.names[seat],
			acting: table.phase === 'pick' && !mine?.picks && table.leaders.includes(seat),
			marks: marksOf(seat),
			own: seat === mine?.seat,
			disabled: !!asks && seat === mine?.seat,
			...chosen(seat)
		}))}
		onseat={asks ? (at) => tapSeat(members[at]) : undefined}
	>
		{#snippet centre()}
			{#if table.phase === 'round' || table.phase === 'ready'}
				<WordClock {clock} ontimeup={() => act({ type: 'time-up' })} testid="two-rooms-clock" />
				{#if mine}
					<p class="lead">{t('two-rooms.hostages', { count: table.hostages[room] })}</p>
				{/if}
			{:else if table.phase === 'pick'}
				<p class="who">
					{mine ? t('two-rooms.pickHostages', { count: table.hostages[room] }) : ''}
				</p>
			{:else if table.phase === 'swap'}
				<p class="who">{t('two-rooms.hallway')}</p>
			{:else if table.phase === 'predict'}
				<p class="who">{t('two-rooms.predict')}</p>
			{:else if table.winner}
				<p class="who" data-testid="two-rooms-winner">{winLine}</p>
			{/if}
		{/snippet}

		{#snippet turn()}
			{#if table.phase === 'done'}
				<TwoRoomsResult {rules} {table} />
				{#if hosting}
					<div class="actions">
						<Button variant="accent" icon="add" onclick={onnewgame}>{t('two-rooms.newGame')}</Button
						>
					</div>
				{/if}
			{:else}
				{#if table.phase === 'swap'}
					{#each [0, 1] as const as r (r)}
						<div class="sends">
							<span class="lead">{t('two-rooms.sends', { number: r + 1 })}</span>
							<span class="names" data-testid="two-rooms-sends-{r + 1}">
								{#each table.picks?.[r] ?? [] as seat (seat)}<PlayerBadge
										name={table.names[seat]}
									/>{/each}
							</span>
						</div>
					{/each}
				{/if}

				{#if table.phase === 'predict'}
					{#if mine?.predicts && !mine.prediction}
						<ChoiceGroup
							label={t('two-rooms.predict')}
							hideLabel
							value={answer}
							options={answers.map((v) => ({ value: v, label: sideName(rules, v) }))}
							onChange={(v) => (picked = v)}
						/>
					{:else}
						<p class="lead">{t('two-rooms.predicting')}</p>
					{/if}
				{:else}
					<div class="hand">
						<!-- Always in place, so the card never moves (no reflow). -->
						<p class="lead line" data-testid="two-rooms-line">{line}</p>
						{#if mine}
							<div class="card">
								<HoldToSee
									label={t('two-rooms.holdCard')}
									tapLabel={t('two-rooms.tapCard')}
									testid="two-rooms-hold"
								>
									<CardFace {rules} card={mine.card} team={mine.team} />
								</HoldToSee>
							</div>
						{/if}
					</div>
				{/if}

				<div class="actions" class:two={table.phase === 'round' && !!mine}>
					{#if table.phase === 'ready' && hosting}
						<Button variant="accent" onclick={() => act({ type: 'begin' })}
							>{t('two-rooms.begin')}</Button
						>
					{:else if table.phase === 'round' && mine}
						<Button disabled={!table.colourShare} onclick={() => (showing = 'colour')}
							>{t('two-rooms.showColour')}</Button
						>
						<Button variant="accent" onclick={() => (showing = 'card')}
							>{t('two-rooms.showCard')}</Button
						>
					{:else if asks === 'hostages'}
						<Button
							variant="accent"
							disabled={hostages.chosen.length !== table.hostages[room]}
							onclick={() => act({ type: 'hostages', seats: [...hostages.chosen] })}
							>{t('two-rooms.sendHostages')}</Button
						>
					{:else if table.phase === 'swap' && leading && !table.sent[room]}
						<Button variant="accent" onclick={() => act({ type: 'send' })}
							>{t('two-rooms.swap')}</Button
						>
					{:else if table.phase === 'predict' && mine?.predicts && !mine.prediction}
						<Button variant="accent" onclick={() => act({ type: 'predict', team: answer })}
							>{t('two-rooms.lockIn')}</Button
						>
					{/if}
				</div>
			{/if}
		{/snippet}
	</TableGameScreen>
{/if}

<style>
	.shown {
		display: grid;
		grid-template-rows: 1fr auto;
		justify-items: center;
		align-items: center;
		box-sizing: border-box;
		min-height: 100dvh;
		padding: var(--space-3);
		padding-bottom: calc(var(--space-3) + env(safe-area-inset-bottom));
	}
	.shown > :global(button) {
		width: 100%;
		max-width: 30rem;
	}
	.hand {
		display: grid;
		gap: var(--space-3);
	}
	.card {
		display: grid;
		place-items: center;
	}
	/* A short phone: the card beside its line, so all of it shows above the buttons. */
	@media (max-height: 40rem) {
		.hand {
			grid-template-columns: 1fr auto;
			align-items: center;
		}
	}
	.line {
		min-height: 1lh;
	}
	.sends {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
	.names {
		display: inline-flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
</style>
