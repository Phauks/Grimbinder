<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		canPeek,
		chooseFollowers,
		chooseHour,
		choosesHour,
		finished,
		followerChoice,
		followers,
		learnedBy,
		nextTurn,
		peekAt,
		peekTargets,
		result,
		thiefSeat,
		voted,
		wakeHours,
		type CheeseGame,
		type CheeseLearned
	} from '#lib/core/one-night/cheese-thief.ts';
	import { withClock } from '#lib/core/one-night/day-clock.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import WordGameScreen from '#lib/features/word-games/WordGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { cheeseThief } from './cheese-game.svelte.ts';
	import CheeseSetup from './CheeseSetup.svelte';
	import DayClock from './DayClock.svelte';
	import RoleCard from './RoleCard.svelte';
	import { roleCharacter } from './roles.ts';
	import TurnGate from './TurnGate.svelte';
	import VoteChips from './VoteChips.svelte';

	/**
	 * Cheese Thief on one phone passed round (Trevor, 2026-12-18). With no game in play, its
	 * setup. In the first round each player sees their role and die and makes their choice (the
	 * hour to wake with two dice, a lone Sleepyhead's peek, the Thief's Followers); in the second
	 * each sees who was awake with them and what they learned. Then the day: talk, everyone points
	 * at once, and the phone records who got the most votes.
	 */
	const game = $derived(cheeseThief.game);
	const name = (seat: number) => game?.players[seat] ?? '';
	const names = (seats: readonly number[]) => seats.map(name).join(', ');
	const seat = $derived(game ? nextTurn(game) : undefined);

	let seats = $state<number[]>([]);
	let hour = $state('');

	function set(next: CheeseGame) {
		seats = [];
		hour = '';
		cheeseThief.set(next);
	}

	const lastOfRound = $derived(!!game && game.done.filter((d) => !d).length === 1);
	const doneLabel = $derived(
		!lastOfRound
			? t('one-night.done')
			: game?.phase === 'night'
				? t('one-night.doneNight')
				: t('one-night.doneLearn')
	);

	/** The first round's choices made on this turn, then the turn ends. */
	function finishNight(g: CheeseGame, s: number) {
		let next = g;
		if (choosesHour(g, s) && hour) next = chooseHour(next, s, Number(hour));
		if (s === thiefSeat(g) && followerChoice(g)) next = chooseFollowers(next, seats);
		else if (seats.length && canPeek(next, s)) next = peekAt(next, s, seats[0]);
		set(finished(next, s));
	}

	function ready(g: CheeseGame, s: number): boolean {
		if (choosesHour(g, s)) return !!hour;
		const choice = s === thiefSeat(g) ? followerChoice(g) : undefined;
		return !choice || seats.length === choice.count;
	}

	function learnedLines(l: CheeseLearned): string[] {
		const hourText = (h: number) => t('one-night.hour', { hour: h });
		switch (l.kind) {
			case 'awake':
				return [
					l.with.length
						? t('one-night.sawWith', { hour: hourText(l.hour), names: names(l.with) })
						: t('one-night.sawAlone', { hour: hourText(l.hour) }),
					...(l.thief && game ? [t('one-night.sawThief', { name: name(thiefSeat(game)) })] : [])
				];
			case 'peeked':
				return [t('one-night.peeked', { name: name(l.seat), dice: l.dice.join(', ') })];
			case 'follower':
				return [t('one-night.follower'), t('one-night.followerKnows', { names: names(l.knows) })];
			case 'followers':
				return [t('one-night.yourFollowers', { names: names(l.seats) })];
		}
	}

	const outcome = $derived(game?.phase === 'done' ? result(game) : undefined);
	const team = $derived(game ? followers(game) : []);
</script>

{#snippet dice(values: readonly number[])}
	<p class="dice" data-testid="dice">
		<span class="kind">{values.length > 1 ? t('one-night.yourDice') : t('one-night.yourDie')}</span>
		{#each values as value, i (i)}<strong>{value}</strong>{/each}
	</p>
{/snippet}

{#if !game}
	<CheeseSetup />
{:else}
	<WordGameScreen
		testid="cheese-thief"
		phase={game.phase}
		pills={game.phase === 'night'
			? [
					t('one-night.night'),
					t('one-night.turn', { turn: (seat ?? 0) + 1, count: game.players.length })
				]
			: game.phase === 'learn'
				? [
						t('one-night.secondRound'),
						t('one-night.turn', { turn: (seat ?? 0) + 1, count: game.players.length })
					]
				: game.phase === 'done'
					? [t('one-night.gameOver')]
					: [t('one-night.day')]}
	>
		{#if game.phase === 'night' && seat !== undefined}
			{@const role = game.roles[seat]}
			{@const thief = seat === thiefSeat(game)}
			{@const picking = thief ? followerChoice(game) : undefined}
			<TurnGate name={name(seat)} turn="night:{seat}" showLabel={t('one-night.showMine')}>
				<RoleCard game="cheese-thief" {role} lead={t('one-night.yourCard')} />
				{@render dice(game.dice[seat])}
				{#if choosesHour(game, seat)}
					<p class="lead">{t('one-night.chooseHour')}</p>
					<ChoiceGroup
						label={t('one-night.chooseHour')}
						hideLabel
						value={hour}
						options={[...new Set(game.dice[seat])].map((h) => ({
							value: String(h),
							label: t('one-night.hour', { hour: h })
						}))}
						onChange={(v) => (hour = v)}
					/>
				{:else if thief}
					<p class="lead">
						{t('one-night.thiefHours', {
							hours: wakeHours(game, seat)
								.map((h) => t('one-night.hour', { hour: h }))
								.join(', ')
						})}
					</p>
					{#if picking}
						<p class="lead">
							{game.players.length === 5
								? t('one-night.chooseWatcher')
								: picking.count === 2
									? t('one-night.chooseFollowers')
									: t('one-night.chooseFollower')}
						</p>
						<div class="chips" role="group" aria-label={t('one-night.followerTag')}>
							{#each picking.seats as at (at)}
								<Chip
									pressed={seats.includes(at)}
									onclick={() =>
										(seats = seats.includes(at)
											? seats.filter((s) => s !== at)
											: [...seats, at].slice(-picking.count))}>{name(at)}</Chip
								>
							{/each}
						</div>
					{/if}
				{:else if canPeek(game, seat)}
					<p class="lead">
						{t('one-night.peekTask', { hour: t('one-night.hour', { hour: game.dice[seat][0] }) })}
					</p>
					<ChoiceGroup
						label={t('one-night.peek')}
						hideLabel
						value={seats.length ? String(seats[0]) : ''}
						options={peekTargets(game, seat).map((s) => ({ value: String(s), label: name(s) }))}
						onChange={(v) => (seats = v ? [Number(v)] : [])}
					/>
				{:else}
					<p class="lead">
						{t('one-night.wakeAt', { hour: t('one-night.hour', { hour: game.dice[seat][0] }) })}
					</p>
				{/if}
				<div class="actions">
					<Button
						variant="accent"
						disabled={!ready(game, seat)}
						onclick={() => finishNight(game, seat)}
						data-testid="turn-done">{doneLabel}</Button
					>
				</div>
			</TurnGate>
		{:else if game.phase === 'learn' && seat !== undefined}
			<TurnGate name={name(seat)} turn="learn:{seat}" showLabel={t('one-night.showSeen')}>
				<RoleCard game="cheese-thief" role={game.roles[seat]} lead={t('one-night.yourCard')} />
				<ul class="learned" data-testid="learned">
					{#each learnedBy(game, seat).flatMap(learnedLines) as line, i (i)}
						<li>{line}</li>
					{/each}
				</ul>
				<div class="actions">
					<Button variant="accent" onclick={() => set(finished(game, seat))} data-testid="turn-done"
						>{doneLabel}</Button
					>
				</div>
			</TurnGate>
		{:else if game.phase === 'day'}
			{#if game.clock}
				<DayClock clock={game.clock} onrun={(run) => set(withClock(game, run, Date.now()))} />
			{/if}
			<p class="lead">{t('one-night.talk')}</p>
			<VoteChips
				players={game.players}
				question={t('one-night.cheeseVote')}
				submitLabel={t('one-night.showCards')}
				onvote={(most) => set(voted(game, most))}
			/>
		{:else if game.phase === 'done' && outcome}
			<p class="lead" data-testid="most-voted">
				{t('one-night.mostVoted', { names: names(game.most ?? []) })}
			</p>
			<p class="who" data-testid="sides">{t(`one-night.cheese.${outcome.side}`)}</p>
			<table class="cards" data-testid="every-card">
				<caption class="visually-hidden">{t('one-night.everyCard')}</caption>
				<thead>
					<tr>
						<th scope="col"><span class="visually-hidden">{t('word-games.players')}</span></th>
						<th scope="col"><span class="visually-hidden">{t('one-night.roles')}</span></th>
						<th scope="col">{t('one-night.dice')}</th>
						<th scope="col">{t('one-night.won')}</th>
					</tr>
				</thead>
				<tbody>
					{#each game.players as player, at (at)}
						<tr>
							<th scope="row"><PlayerBadge name={player} /></th>
							<td
								><CharacterPiece
									template="badge"
									character={roleCharacter('cheese-thief', game.roles[at])}
									interactive={false}
								/>{#if team.includes(at)}<span class="tag">{t('one-night.followerTag')}</span
									>{/if}</td
							>
							<td>{game.dice[at].join(', ')}</td>
							<td
								>{#if outcome.winners.includes(at)}<span class="won" data-testid="winner"
										><Icon name="check" /><span class="visually-hidden">{t('one-night.won')}</span
										></span
									>{/if}</td
							>
						</tr>
					{/each}
				</tbody>
			</table>
			<div class="actions two">
				<Button icon="add" href={resolve('/new')}>{t('one-night.newGame')}</Button>
				<Button variant="accent" onclick={() => cheeseThief.again()} data-testid="play-again"
					>{t('one-night.playAgain')}</Button
				>
			</div>
		{/if}
	</WordGameScreen>
{/if}

<style>
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.dice {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		margin: 0;
	}
	.dice strong {
		font-size: 2rem;
		line-height: 1;
	}
	.dice .kind,
	.tag {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	.tag {
		margin-inline-start: var(--space-2);
	}
	.learned {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 1.2rem;
	}
	.cards {
		width: 100%;
		border-collapse: collapse;
	}
	.cards th,
	.cards td {
		padding: var(--space-1) var(--space-2);
		border-bottom: 1px solid var(--border); /* px-ok: hairline rule */
		text-align: start;
	}
	.cards thead th {
		color: var(--on-surface-muted);
		font-weight: 400;
		font-size: 0.9rem;
	}
</style>
