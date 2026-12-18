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
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import PassThePhone from './PassThePhone.svelte';
	import PointsTable from './PointsTable.svelte';
	import { spyfall } from './spyfall-game.svelte.ts';
	import WordClock from './WordClock.svelte';
	import WordGameScreen from './WordGameScreen.svelte';
	import WordGrid from './WordGrid.svelte';

	/**
	 * Spyfall on one phone passed round the table: each player holds to see the place and their
	 * role, or that they are the Spy; then the phone lies in the middle with the clock, who is
	 * asking, and every place. Anyone may stop it to accuse, the Spy to name the place, and once
	 * time is up each player in turn may accuse.
	 */
	const game = $derived(spyfall.game);
	const round = $derived(game?.round);
	const name = (seat: number) => game?.players[seat] ?? '';
	const NO_ONE = 'no-one';
	let accuser = $state('');
	let accused = $state('');
	let guess = $state('');

	const seeing = $derived(game ? nextToSee(game) : undefined);
	const card = $derived(game && seeing !== undefined ? cardOf(game, seeing) : undefined);
	const added = $derived(game?.round.phase === 'done' ? roundPoints(game) : []);
	const running = $derived(round?.clock.since !== undefined);
	const seatOptions = (seats: readonly number[]) =>
		seats.map((seat) => ({ value: String(seat), label: name(seat) }));
	const others = (seat: number) =>
		game ? game.players.flatMap((_, s) => (s === seat ? [] : [s])) : [];

	function clear() {
		accuser = '';
		accused = '';
		guess = '';
	}
	function set(next: typeof game) {
		clear();
		spyfall.set(next);
	}
</script>

{#if !game || !round}
	<NoneState text={t('word-games.noGame', { game: t('word-games.spyfall') })} />
	<div class="actions">
		<Button variant="accent" icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
	</div>
{:else}
	<WordGameScreen
		testid="spyfall"
		phase={round.phase}
		pills={[t('word-games.minutes', { count: game.minutes })]}
	>
		{#if round.phase === 'deal' && seeing !== undefined && card}
			<PassThePhone
				name={name(seeing)}
				last={seeing === game.players.length - 1}
				lastLabel={t('word-games.seenQuestions')}
				onseen={() => spyfall.set(seen(game))}
			>
				{#if card.spy}
					<span class="kind">{t('word-games.youAre')}</span>
					<strong>{t('word-games.spy')}</strong>
					<span class="kind">{t('word-games.findPlace')}</span>
				{:else}
					<span class="kind">{t('word-games.place')}</span>
					<strong>{card.place}</strong>
					<span class="kind">{t('word-games.yourRole', { role: card.role })}</span>
				{/if}
			</PassThePhone>
		{:else if round.phase === 'ask'}
			<WordClock
				clock={round.clock}
				ontimeup={() => spyfall.set(timeUp(game))}
				testid="spyfall-clock"
			/>
			<div class="clock-row">
				{#if running}
					<Button onclick={() => spyfall.set(stopClock(game, Date.now()))}
						>{t('word-games.pauseClock')}</Button
					>
				{:else}
					<Button variant="accent" onclick={() => spyfall.set(startClock(game, Date.now()))}
						>{t('word-games.startClock')}</Button
					>
				{/if}
			</div>
			<p class="lead">{t('word-games.askingNow')}</p>
			<p class="who" data-testid="spyfall-asking"><PlayerBadge name={name(round.asking)} /></p>
			<p class="lead">{t('word-games.whoAnswered')}</p>
			<div class="answerers">
				{#each canAsk(game) as seat (seat)}
					<Button onclick={() => spyfall.set(answered(game, seat))}>{name(seat)}</Button>
				{/each}
			</div>
			<WordGrid
				words={SPYFALL_PLACES.map((p) => p.name)}
				label={t('word-games.everyPlace')}
				columns={3}
			/>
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
			<Select
				label={t('word-games.accuser')}
				value={accuser}
				options={seatOptions(canAccuse(game))}
				onChange={(v) => {
					accuser = v;
					accused = '';
				}}
				testid="spyfall-accuser"
			/>
			<Select
				label={t('word-games.accused')}
				value={accused}
				options={seatOptions(accuser ? others(Number(accuser)) : [])}
				disabled={!accuser}
				onChange={(v) => (accused = v)}
				testid="spyfall-accused"
			/>
			<p class="lead">{t('word-games.tableAgrees')}</p>
			<Button variant="quiet" onclick={() => set(backToQuestions(game))}
				>{t('word-games.cancel')}</Button
			>
			<div class="actions two">
				<Button
					disabled={!accused}
					onclick={() => set(accusationVote(game, Number(accuser), Number(accused), false))}
					>{t('word-games.voteNo')}</Button
				>
				<Button
					variant="accent"
					disabled={!accused}
					onclick={() => set(accusationVote(game, Number(accuser), Number(accused), true))}
					>{t('word-games.voteYes')}</Button
				>
			</div>
		{:else if round.phase === 'guess'}
			<Select
				label={t('word-games.placeNamed')}
				value={guess}
				options={SPYFALL_PLACES.map((p) => ({ value: p.name, label: p.name }))}
				onChange={(v) => (guess = v)}
				testid="spyfall-guess"
			/>
			<Button variant="quiet" onclick={() => set(backToQuestions(game))}
				>{t('word-games.cancel')}</Button
			>
			<div class="actions">
				<Button variant="accent" disabled={!guess} onclick={() => set(guessPlace(game, guess))}
					>{t('word-games.reveal.place')}</Button
				>
			</div>
		{:else if round.phase === 'final' && round.finalTurn !== undefined}
			<p class="who">{t('word-games.timeUp')}</p>
			<p class="lead">{t('word-games.finalAccuse', { name: name(round.finalTurn) })}</p>
			{#key round.finalTurn}
				<Select
					label={t('word-games.accused')}
					value={accused}
					options={[
						...seatOptions(others(round.finalTurn)),
						{ value: NO_ONE, label: t('word-games.noOne') }
					]}
					onChange={(v) => (accused = v)}
					testid="spyfall-accused"
				/>
			{/key}
			{#if accused === NO_ONE}
				<div class="actions">
					<Button variant="accent" onclick={() => set(finalAccusation(game, null, false))}
						>{t('word-games.pass')}</Button
					>
				</div>
			{:else}
				<p class="lead">{t('word-games.tableAgrees')}</p>
				<div class="actions two">
					<Button
						disabled={!accused}
						onclick={() => set(finalAccusation(game, Number(accused), false))}
						>{t('word-games.voteNo')}</Button
					>
					<Button
						variant="accent"
						disabled={!accused}
						onclick={() => set(finalAccusation(game, Number(accused), true))}
						>{t('word-games.voteYes')}</Button
					>
				</div>
			{/if}
		{:else if round.phase === 'done' && round.outcome}
			<p class="who" data-testid="spyfall-outcome">
				{t(`word-games.spyOutcome.${round.outcome}`, {
					spy: name(round.spy),
					accused: round.accused === undefined ? '' : name(round.accused),
					guess: round.guess ?? ''
				})}
			</p>
			<p class="lead">{t('word-games.placeWas', { place: round.place })}</p>
			<PointsTable players={game.players} points={game.points} {added} testid="spyfall-points" />
			<div class="actions two">
				<Button icon="add" href={resolve('/new')}>{t('word-games.newGame')}</Button>
				<Button variant="accent" onclick={() => set(nextRound(game))}
					>{t('word-games.nextRound')}</Button
				>
			</div>
		{/if}
	</WordGameScreen>
{/if}

<style>
	.actions {
		display: grid;
	}
	.clock-row {
		display: grid;
	}
	.answerers {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr));
		gap: var(--space-2);
	}
</style>
