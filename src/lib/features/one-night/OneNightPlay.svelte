<script lang="ts">
	import { resolve } from '$app/paths';
	import { withClock } from '#lib/core/one-night/day-clock.ts';
	import {
		cardRole,
		centrePlaces,
		copy,
		dealtTo,
		finished,
		hunterShot,
		hunterTargets,
		isCentre,
		learnedBy,
		look,
		lookOf,
		move,
		moveOf,
		nextTurn,
		nightCards,
		result,
		voted,
		wakesAs,
		type Learned,
		type OneNightResult,
		type OneNightGame
	} from '#lib/core/one-night/one-night.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import WordGameScreen from '#lib/features/word-games/WordGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import CentreCards from './CentreCards.svelte';
	import DayClock from './DayClock.svelte';
	import { oneNight } from './one-night-game.svelte.ts';
	import OneNightSetup from './OneNightSetup.svelte';
	import RoleCard from './RoleCard.svelte';
	import { roleCharacter, roleName } from './roles.ts';
	import TurnGate from './TurnGate.svelte';
	import VoteChips from './VoteChips.svelte';

	/**
	 * One Night on one phone passed round (Trevor, 2026-12-18: "Both, one phone first"). With no
	 * game in play, its setup. The night is two rounds: in the first each player sees their card
	 * and makes their swap; the app makes every swap in wake order, and in the second round each
	 * sees what they learned and makes their look. Then the day: talk, everyone points at once,
	 * the phone records who got the most votes, a dead Hunter takes someone with them, and every
	 * card is shown.
	 */
	const game = $derived(oneNight.game);
	const name = (seat: number) => game?.players[seat] ?? '';
	const names = (seats: readonly number[]) => seats.map(name).join(', ');
	const place = (g: OneNightGame, at: number) =>
		isCentre(g, at) ? t('one-night.centre', { number: at - g.players.length + 1 }) : name(at);

	const seat = $derived(game ? nextTurn(game) : undefined);
	const others = $derived(
		game && seat !== undefined
			? game.players.flatMap((p, s) => (s === seat ? [] : [{ value: String(s), label: p }]))
			: []
	);

	// The player's picks on their turn, cleared with every change to the game.
	let seats = $state<number[]>([]);
	let centre = $state<number[]>([]);

	function set(next: OneNightGame) {
		seats = [];
		centre = [];
		oneNight.set(next);
	}

	const lastOfRound = $derived(!!game && game.done.filter((d) => !d).length === 1);
	const doneLabel = $derived(
		!lastOfRound
			? t('one-night.done')
			: game?.phase === 'night'
				? t('one-night.doneNight')
				: t('one-night.doneLearn')
	);

	function learnedLine(g: OneNightGame, viewer: number, l: Learned): string[] {
		switch (l.kind) {
			case 'nothing':
				return [t('one-night.learned.nothing')];
			case 'copied':
				return [t('one-night.learned.copied', { name: name(l.seat), role: roleName(l.role) })];
			case 'werewolves':
				if (wakesAs(g, viewer) === 'werewolf')
					return [
						l.seats.length
							? t('one-night.learned.otherWerewolves', { names: names(l.seats) })
							: t('one-night.learned.onlyWerewolf')
					];
				return [
					l.seats.length
						? t('one-night.learned.werewolves', { names: names(l.seats) })
						: t('one-night.learned.noWerewolves')
				];
			case 'masons':
				return [
					l.seats.length
						? t('one-night.learned.masons', { names: names(l.seats) })
						: t('one-night.learned.onlyMason')
				];
			case 'took':
				return [t('one-night.learned.took', { name: name(l.seat), role: roleName(l.role) })];
			case 'kept':
				return [t('one-night.learned.kept')];
			case 'own':
				return [t('one-night.learned.own', { role: roleName(l.role) })];
			case 'looked':
				return l.cards.map((c) =>
					t('one-night.learned.looked', { place: place(g, c.place), role: roleName(c.role) })
				);
		}
	}

	const outcome = $derived(game?.phase === 'done' ? result(game) : undefined);
	const dawn = $derived(game ? nightCards(game).dawn : []);
	const sides = $derived<(OneNightResult['sides'][number] | 'none')[]>(
		outcome?.sides.length ? outcome.sides : ['none']
	);
</script>

{#if !game}
	<OneNightSetup />
{:else}
	<WordGameScreen
		testid="one-night"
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
			{@const dealt = dealtTo(game, seat)}
			{@const choice = game.choices[seat] ?? {}}
			{@const moving = moveOf(game, seat)}
			<TurnGate name={name(seat)} turn="night:{seat}" showLabel={t('one-night.showMine')}>
				<RoleCard game="one-night" role={dealt} lead={t('one-night.yourCard')} />
				{#if dealt === 'doppelganger' && choice.copy === undefined}
					<p class="lead">{t('one-night.task.copy')}</p>
					<ChoiceGroup
						label={t('one-night.copy')}
						hideLabel
						value={seats.length ? String(seats[0]) : ''}
						options={others}
						onChange={(v) => (seats = v ? [Number(v)] : [])}
					/>
					<div class="actions">
						<Button
							variant="accent"
							disabled={!seats.length}
							onclick={() => set(copy(game, seat, seats[0]))}
							data-testid="copy">{t('one-night.copy')}</Button
						>
					</div>
				{:else}
					{#if dealt === 'doppelganger' && choice.copy !== undefined}
						<p class="lead">
							{t('one-night.task.copied', {
								name: name(choice.copy),
								role: roleName(wakesAs(game, seat))
							})}
						</p>
					{/if}
					{#if moving}
						{@const role = wakesAs(game, seat)}
						{@const picked = role === 'drunk' ? centre : seats}
						<p class="lead">{t(`one-night.task.${role as 'robber' | 'troublemaker' | 'drunk'}`)}</p>
						{#if role === 'drunk'}
							<CentreCards
								places={moving.places}
								chosen={centre}
								most={1}
								onChange={(c) => (centre = c)}
							/>
						{:else}
							<div class="chips" role="group" aria-label={t('one-night.swap')}>
								{#each moving.places as at (at)}
									<Chip
										pressed={seats.includes(at)}
										onclick={() =>
											(seats = seats.includes(at)
												? seats.filter((s) => s !== at)
												: [...seats, at].slice(-moving.count))}>{name(at)}</Chip
									>
								{/each}
							</div>
						{/if}
						<div class="actions" class:two={moving.optional}>
							{#if moving.optional}
								<Button onclick={() => set(finished(move(game, seat, []), seat))}
									>{t('one-night.noSwap')}</Button
								>
							{/if}
							<Button
								variant="accent"
								disabled={picked.length !== moving.count}
								onclick={() => set(finished(move(game, seat, picked), seat))}
								data-testid="swap">{t('one-night.swap')}</Button
							>
						</div>
					{:else}
						{@const role = wakesAs(game, seat)}
						<p class="lead">
							{['werewolf', 'minion', 'mason', 'seer', 'insomniac'].includes(role)
								? t('one-night.task.later')
								: t('one-night.task.none')}
						</p>
						<div class="actions">
							<Button
								variant="accent"
								onclick={() => set(finished(game, seat))}
								data-testid="turn-done">{doneLabel}</Button
							>
						</div>
					{/if}
				{/if}
			</TurnGate>
		{:else if game.phase === 'learn' && seat !== undefined}
			{@const choice = game.choices[seat] ?? {}}
			{@const looking = lookOf(game, seat)}
			<TurnGate name={name(seat)} turn="learn:{seat}" showLabel={t('one-night.showSeen')}>
				<RoleCard game="one-night" role={dealtTo(game, seat)} lead={t('one-night.yourCard')} />
				{#if looking && choice.look === undefined}
					{@const known = learnedBy(game, seat)
						.filter((l) => l.kind !== 'nothing')
						.flatMap((l) => learnedLine(game, seat, l))}
					{#if known.length}
						<ul class="learned" data-testid="learned">
							{#each known as line, i (i)}<li>{line}</li>{/each}
						</ul>
					{/if}
					<p class="lead">
						{looking.seats.length ? t('one-night.look.seer') : t('one-night.look.wolf')}
					</p>
					{#if looking.seats.length}
						<ChoiceGroup
							label={t('one-night.look')}
							hideLabel
							value={seats.length ? String(seats[0]) : ''}
							options={looking.seats.map((s) => ({ value: String(s), label: name(s) }))}
							onChange={(v) => {
								seats = v ? [Number(v)] : [];
								centre = [];
							}}
						/>
					{/if}
					<CentreCards
						places={centrePlaces(game)}
						chosen={centre}
						most={looking.centre}
						onChange={(c) => {
							centre = c;
							seats = [];
						}}
					/>
					<div class="actions" class:two={!looking.seats.length}>
						{#if !looking.seats.length}
							<Button onclick={() => set(look(game, seat, []))}>{t('one-night.dontLook')}</Button>
						{/if}
						<Button
							variant="accent"
							disabled={!(seats.length === 1 || centre.length === looking.centre)}
							onclick={() => set(look(game, seat, seats.length ? seats : centre))}
							data-testid="look">{t('one-night.look')}</Button
						>
					</div>
				{:else}
					<ul class="learned" data-testid="learned">
						{#each learnedBy(game, seat).flatMap((l) => learnedLine(game, seat, l)) as line, i (i)}
							<li>{line}</li>
						{/each}
					</ul>
					<div class="actions">
						<Button
							variant="accent"
							onclick={() => set(finished(game, seat))}
							data-testid="turn-done">{doneLabel}</Button
						>
					</div>
				{/if}
			</TurnGate>
		{:else if game.phase === 'day'}
			{#if game.clock}
				<DayClock clock={game.clock} onrun={(run) => set(withClock(game, run, Date.now()))} />
			{/if}
			<p class="lead">{t('one-night.talk')}</p>
			<VoteChips
				players={game.players}
				question={t('one-night.mostVotes')}
				noOne
				submitLabel={t('one-night.showCards')}
				onvote={(most) => set(voted(game, most))}
			/>
		{:else if game.phase === 'hunter' && game.hunters?.length}
			{@const hunter = game.hunters[0]}
			<p class="who"><PlayerBadge name={name(hunter)} /></p>
			<p class="lead">{t('one-night.hunter', { name: name(hunter) })}</p>
			<ChoiceGroup
				label={t('one-night.hunterTakes')}
				hideLabel
				value={seats.length ? String(seats[0]) : ''}
				options={hunterTargets(game)
					.filter((s) => s !== hunter)
					.map((s) => ({ value: String(s), label: name(s) }))}
				onChange={(v) => (seats = v ? [Number(v)] : [])}
			/>
			<div class="actions">
				<Button
					variant="accent"
					disabled={!seats.length}
					onclick={() => set(hunterShot(game, seats[0]))}
					data-testid="hunter-shot">{t('one-night.hunterTakes')}</Button
				>
			</div>
		{:else if game.phase === 'done' && outcome}
			<p class="lead" data-testid="died">
				{game.dead?.length
					? t('one-night.died', { names: names(game.dead) })
					: t('one-night.noneDied')}
			</p>
			<div class="sides" data-testid="sides">
				{#each sides as side (side)}
					<p class="who">{t(`one-night.side.${side}`)}</p>
				{/each}
			</div>
			<table class="cards" data-testid="every-card">
				<caption class="visually-hidden">{t('one-night.everyCard')}</caption>
				<thead>
					<tr>
						<th scope="col"><span class="visually-hidden">{t('word-games.players')}</span></th>
						<th scope="col">{t('one-night.dealt')}</th>
						<th scope="col">{t('one-night.now')}</th>
						<th scope="col">{t('one-night.won')}</th>
					</tr>
				</thead>
				<tbody>
					{#each game.dealt as card, at (at)}
						{@const now = cardRole(dawn[at])}
						<tr class:moved={card.role !== dawn[at].role} class:dead={game.dead?.includes(at)}>
							<th scope="row">
								{#if isCentre(game, at)}{place(game, at)}{:else}<PlayerBadge name={name(at)} />{/if}
							</th>
							<td class="muted">{roleName(card.role)}</td>
							<td
								><CharacterPiece
									template="badge"
									character={roleCharacter('one-night', now)}
									interactive={false}
								/></td
							>
							<td
								>{#if !isCentre(game, at) && outcome.winners.includes(at)}<span
										class="won"
										data-testid="winner"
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
				<Button variant="accent" onclick={() => oneNight.again()} data-testid="play-again"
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
	.learned {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 1.2rem;
	}
	.sides {
		display: grid;
		gap: var(--space-1);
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
	.cards tbody th {
		white-space: nowrap;
	}
	.cards thead th {
		color: var(--on-surface-muted);
		font-weight: 400;
		font-size: 0.9rem;
	}
	.cards .muted {
		color: var(--on-surface-muted);
	}
	.cards tr.moved td:nth-child(3) {
		font-weight: 700;
	}
</style>
