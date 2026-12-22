<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		accusationVote,
		accuse,
		answered,
		backToQuestions,
		canAccuse,
		canAsk,
		cardOf,
		finalAccusation,
		guessPlace,
		nextRound,
		nextToSee,
		roundPoints,
		seen,
		SPYFALL_PLACES,
		spyGuesses,
		startClock,
		stopClock,
		timeUp
	} from '#lib/core/word-games/spyfall.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { RingSeat, SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import PassTurn from './PassTurn.svelte';
	import PointsTable from './PointsTable.svelte';
	import SecretCard from './SecretCard.svelte';
	import { spyfall } from './spyfall-game.svelte.ts';
	import TableClock from './TableClock.svelte';
	import SpyfallSetup from './SpyfallSetup.svelte';
	import WordGrid from './WordGrid.svelte';

	/**
	 * Spyfall on one phone passed round the table: each player holds to see the place and their
	 * role, or that they are the Spy; then the phone lies in the middle with the clock, who is
	 * asking, and every place. Anyone may stop it to accuse, the Spy to name the place, and once
	 * time is up each player in turn may accuse. The players sit round the table
	 * (TableGameScreen): a tap on a seat says who answered, who accuses and whom.
	 */
	const game = $derived(spyfall.game);
	const round = $derived(game?.round);
	const name = (seat: number) => game?.players[seat] ?? '';
	/** The seats tapped for an accusation: who makes it, then whom they accuse. */
	let accuser = $state<number>();
	let accused = $state<number>();
	let guess = $state('');

	const seeing = $derived(game ? nextToSee(game) : undefined);
	const card = $derived(game && seeing !== undefined ? cardOf(game, seeing) : undefined);
	const added = $derived(game?.round.phase === 'done' ? roundPoints(game) : []);

	const picking = $derived(round?.phase === 'accuse' || round?.phase === 'final');
	/** Who makes the accusation: whoever stopped the clock, or whose turn it is once time is up. */
	const accusing = $derived(round?.phase === 'final' ? round.finalTurn : accuser);

	/** Whether a tap on this seat answers what the turn asks. */
	function canTap(seat: number): boolean {
		if (!game || !round) return false;
		if (round.phase === 'ask') return canAsk(game).includes(seat);
		if (round.phase === 'accuse' && accuser === undefined) return canAccuse(game).includes(seat);
		return round.phase !== 'final' || seat !== round.finalTurn;
	}
	function tap(seat: number) {
		if (!game || !round) return;
		if (round.phase === 'ask') spyfall.set(answered(game, seat));
		else if (round.phase === 'accuse' && accuser === undefined) accuser = seat;
		// Tapped again, the accuser is chosen afresh.
		else if (seat === accuser) clear();
		else accused = seat;
	}
	function marksOf(seat: number): SeatMark[] {
		if (!round) return [];
		if (round.phase === 'deal')
			return seat < round.dealt ? [{ text: t('word-games.mark.seen'), kind: 'done' }] : [];
		if (round.phase === 'ask')
			return seat === round.asking ? [{ text: t('word-games.mark.asking'), kind: 'now' }] : [];
		if (picking && seat === accusing) return [{ text: t('word-games.mark.accuser'), kind: 'now' }];
		if (round.phase === 'done')
			return [
				...(seat === round.spy ? [{ text: t('word-games.spy'), kind: 'now' as const }] : []),
				...(added[seat] ? [{ text: `+${added[seat]}` }] : [])
			];
		return [];
	}
	const acting = $derived(
		seeing ?? (round?.phase === 'ask' ? round.asking : picking ? accusing : undefined)
	);
	const tappable = $derived(round?.phase === 'ask' || picking);
	const seats = $derived<RingSeat[]>(
		(game?.players ?? []).map((player, seat) => ({
			name: player,
			marks: marksOf(seat),
			acting: seat === acting,
			picked: picking ? seat === accused : undefined,
			disabled: tappable && !canTap(seat)
		}))
	);

	function clear() {
		accuser = undefined;
		accused = undefined;
		guess = '';
	}
	function set(next: typeof game) {
		clear();
		spyfall.set(next);
	}
</script>

{#if !game || !round}
	<Page title={t('word-games.spyfall')} gameMenu><SpyfallSetup /></Page>
{:else}
	<TableGameScreen
		testid="spyfall"
		name={t('word-games.spyfall')}
		status={t(`word-games.spyPhase.${round.phase}`)}
		phase={round.phase}
		{seats}
		onseat={tappable ? tap : undefined}
		views={[
			{
				value: 'places',
				label: t('word-games.places'),
				icon: 'script',
				content: placesView,
				wideOnly: true
			},
			{ value: 'points', label: t('word-games.points'), icon: 'achievement', content: points }
		]}
	>
		{#snippet centre()}
			{#if round.phase === 'deal' && seeing !== undefined && card}
				<SecretCard label={t('word-games.holdToSee', { name: name(seeing) })}>
					{#if card.spy}
						<span class="kind">{t('word-games.youAre')}</span>
						<strong>{t('word-games.spy')}</strong>
						<span class="kind">{t('word-games.findPlace')}</span>
					{:else}
						<span class="kind">{t('word-games.place')}</span>
						<strong>{card.place}</strong>
						<span class="kind">{t('word-games.yourRole', { role: card.role })}</span>
					{/if}
				</SecretCard>
			{:else if round.phase === 'ask'}
				<TableClock
					clock={round.clock}
					ontimeup={() => spyfall.set(timeUp(game))}
					onrun={(run) =>
						spyfall.set(run ? startClock(game, Date.now()) : stopClock(game, Date.now()))}
					testid="spyfall-clock"
				/>
			{:else if round.phase === 'accuse' || round.phase === 'guess'}
				<TableClock clock={round.clock} ontimeup={() => {}} testid="spyfall-clock" />
			{:else if round.phase === 'final'}
				<p class="who">{t('word-games.timeUp')}</p>
			{:else if round.phase === 'done' && round.outcome}
				<p class="who" data-testid="spyfall-outcome">
					{t(`word-games.spyOutcome.${round.outcome}`, {
						spy: name(round.spy),
						accused: round.accused === undefined ? '' : name(round.accused),
						guess: round.guess ?? ''
					})}
				</p>
			{/if}
		{/snippet}

		{#snippet turn(wide)}
			{#if round.phase === 'deal' && seeing !== undefined}
				<PassTurn
					name={name(seeing)}
					last={seeing === game.players.length - 1}
					lastLabel={t('word-games.seenQuestions')}
					onseen={() => spyfall.set(seen(game))}
				/>
			{:else if round.phase === 'ask'}
				<p class="lead">
					<span data-testid="spyfall-asking"><PlayerBadge name={name(round.asking)} /></span>
					{t('word-games.whoAnswered')}
				</p>
				{#if !wide}{@render places(3)}{/if}
				<div class="actions two">
					<Button onclick={() => set(spyGuesses(game, Date.now()))}
						>{t('word-games.spyGuesses')}</Button
					>
					<Button
						variant="accent"
						disabled={!canAccuse(game).length}
						onclick={() => set(accuse(game, Date.now()))}>{t('word-games.accuse')}</Button
					>
				</div>
			{:else if round.phase === 'accuse'}
				<p class="lead">
					{accuser === undefined
						? t('word-games.accuser')
						: t('word-games.accused', { name: name(accuser) })}
				</p>
				<p class="lead">{t('word-games.tableAgrees')}</p>
				<div class="actions two">
					{@render verdict((yes) => {
						if (accuser !== undefined && accused !== undefined)
							set(accusationVote(game, accuser, accused, yes));
					})}
				</div>
				<Button variant="quiet" onclick={() => set(backToQuestions(game))}
					>{t('word-games.cancel')}</Button
				>
			{:else if round.phase === 'guess'}
				<Select
					label={t('word-games.placeNamed')}
					value={guess}
					options={SPYFALL_PLACES.map((p) => ({ value: p.name, label: p.name }))}
					onChange={(v) => (guess = v)}
					testid="spyfall-guess"
				/>
				<div class="actions">
					<Button variant="accent" disabled={!guess} onclick={() => set(guessPlace(game, guess))}
						>{t('word-games.reveal.place')}</Button
					>
				</div>
				<Button variant="quiet" onclick={() => set(backToQuestions(game))}
					>{t('word-games.cancel')}</Button
				>
			{:else if round.phase === 'final' && round.finalTurn !== undefined}
				<p class="lead">{t('word-games.finalAccuse', { name: name(round.finalTurn) })}</p>
				<p class="lead">{t('word-games.tableAgrees')}</p>
				<div class="actions two">
					{@render verdict((yes) => {
						if (accused !== undefined) set(finalAccusation(game, accused, yes));
					})}
				</div>
				<Button variant="quiet" onclick={() => set(finalAccusation(game, null, false))}
					>{t('word-games.pass')}</Button
				>
			{:else if round.phase === 'done'}
				<p class="lead">{t('word-games.placeWas', { place: round.place })}</p>
				<div class="actions two">
					<Button icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
					<Button variant="accent" onclick={() => set(nextRound(game))}
						>{t('word-games.nextRound')}</Button
					>
				</div>
			{/if}
		{/snippet}
	</TableGameScreen>

	<!-- The table's vote on the accusation, once it names someone. -->
	{#snippet verdict(onvote: (yes: boolean) => void)}
		<Button disabled={accused === undefined} onclick={() => onvote(false)}
			>{t('word-games.voteNo')}</Button
		>
		<Button variant="accent" disabled={accused === undefined} onclick={() => onvote(true)}
			>{t('word-games.voteYes')}</Button
		>
	{/snippet}
	{#snippet places(columns: number)}
		<WordGrid
			words={SPYFALL_PLACES.map((p) => p.name)}
			label={t('word-games.everyPlace')}
			{columns}
			testid="spyfall-places"
		/>
	{/snippet}
	{#snippet placesView()}{@render places(2)}{/snippet}
	{#snippet points()}
		<PointsTable players={game.players} points={game.points} {added} testid="spyfall-points" />
	{/snippet}
{/if}
