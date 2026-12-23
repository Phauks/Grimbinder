<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import type { Action, SeatView, TableView } from '#lib/core/elections/game.ts';
	import type { ElectionRules } from '#lib/core/elections/rules.ts';
	import type { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import {
		cardName,
		executedWord,
		powerButton,
		powerName,
		roleName,
		sideOfCard,
		sideOfRole,
		teamName
	} from './election-words.ts';

	/**
	 * What one seat does now in an election game: the leader's nomination, everyone's vote, the
	 * government's cards, a veto and a power, a quest card and the last chance; otherwise whom
	 * the table waits for. A step that asks for players offers their seats (`picks`), tapped round
	 * the ring. The same on a player's own phone and on a shared device once its holder is through
	 * the gate.
	 */
	interface Props {
		rules: ElectionRules;
		table: TableView;
		mine: SeatView;
		picks: SeatPicks;
		onact: (action: Action) => void;
		/** Under what the step says and over its buttons: the player's role to hold. */
		children?: Snippet;
	}

	let { rules, table, mine, picks, onact, children }: Props = $props();

	const words = $derived(rules.election.words);
	const name = (seat: number | undefined) => (seat === undefined ? '' : (table.names[seat] ?? ''));
	const living = $derived(table.names.filter((_, seat) => !table.dead[seat]).length);
	const votedCount = $derived(table.voted.filter(Boolean).length);

	/** The hand's card picked, before it is confirmed. */
	let card = $state<number | undefined>();
	const seat = $derived(picks.chosen.length === 1 ? picks.chosen[0] : undefined);
	/** The seats this step may pick, and how many: a nomination's team, else one. */
	const offers = $derived.by((): { seats: number[]; most: number } | undefined => {
		if (!mine.acting) return undefined;
		if (table.phase === 'nominate') return { seats: table.nominees, most: table.teamSize };
		if (table.phase === 'last-chance') return { seats: table.targets, most: 1 };
		if (table.phase === 'power' && table.power !== 'peek') return { seats: table.targets, most: 1 };
		return undefined;
	});
	// A new step starts with nothing picked. The room sends a new table each time anyone acts, so
	// it is told by what it is, not by the table: a pick outlasts another player's vote.
	const step = $derived([table.phase, table.round, table.power, mine.seat, !!offers].join(':'));
	$effect.pre(() => {
		void step;
		return untrack(() => {
			card = undefined;
			return offers && picks.offer(offers.seats, offers.most);
		});
	});

	function send(action: Action) {
		card = undefined;
		onact(action);
	}

	const chance = $derived(rules.election.quests?.lastChance);
</script>

{#snippet ballot()}
	<p class="ask">
		{words.leader}
		<PlayerBadge name={name(table.leader)} /><br />{words.partner}
		<span class="names"
			>{#each table.nominated as nominee (nominee)}<PlayerBadge name={name(nominee)} />{/each}</span
		>?
	</p>
{/snippet}

{#snippet hand(cards: string[])}
	<div class="hand" data-testid="election-hand">
		{#each cards as id, i (i)}
			<button
				class="card"
				type="button"
				data-side={sideOfCard(rules, id)}
				aria-pressed={card === i}
				disabled={mine.unplayable.includes(id)}
				onclick={() => (card = i)}
				data-testid="election-card-{i}"><span>{cardName(rules, id)}</span></button
			>
		{/each}
	</div>
{/snippet}

<div class="turn" data-testid="election-turn">
	{#if table.phase === 'over' && table.winner}
		{@const team = teamName(rules, table.winner.team)}
		<p class="ask" data-testid="election-winner">{t('elections.won', { team })}</p>
		<p class="muted">
			{#if table.winner.reason === 'track'}
				{t('elections.wonBy.track')}
			{:else if table.winner.reason === 'rejected'}
				{t('elections.wonBy.rejected', {
					track: words.failTrack,
					count: rules.election.failLimit
				})}
			{:else if table.winner.reason === 'named' || table.winner.reason === 'missed'}
				{t(`elections.wonBy.${table.winner.reason}`, {
					by: roleName(rules, chance?.role ?? ''),
					role: roleName(rules, chance?.target ?? '')
				})}
			{:else}
				{@const role =
					rules.election.policies?.[table.winner.reason === 'elected' ? 'electedWin' : 'killedWin']
						?.role ?? ''}
				{t(`elections.wonBy.${table.winner.reason}`, {
					role: roleName(rules, role),
					partner: words.partner,
					executed: executedWord(rules)
				})}
			{/if}
		</p>
		<p class="lead">{t('elections.rolesWere')}</p>
		<ul class="roles">
			{#each table.roles ?? [] as role, i (i)}
				<li>
					<PlayerBadge name={name(i)} /><span class="role" data-side={sideOfRole(rules, role)}
						>{roleName(rules, role)}</span
					>
				</li>
			{/each}
		</ul>
	{:else if !mine.acting}
		{#if table.phase === 'vote'}
			{@render ballot()}
			<p class="muted">{t('elections.votedCount', { voted: votedCount, voters: living })}</p>
			{#if mine.vote !== null}
				<p class="lead">{t('elections.yourVote', { vote: mine.vote ? words.yes : words.no })}</p>
			{/if}
		{/if}
		<p class="lead" data-testid="election-waiting">
			{t('elections.waitingFor')}
			<span class="names">
				{#each table.waitingOn as waiting (waiting)}<PlayerBadge name={name(waiting)} />{/each}
			</span>
		</p>
		{@render children?.()}
	{:else if table.phase === 'nominate'}
		<p class="ask">
			{rules.election.quests
				? t('elections.pickTeam', { count: table.teamSize, picked: picks.chosen.length })
				: t('elections.nominate', { partner: words.partner })}
		</p>
		{@render children?.()}
		<div class="actions">
			<Button
				variant="accent"
				disabled={picks.chosen.length !== table.teamSize}
				onclick={() => send({ kind: 'nominate', seats: [...picks.chosen] })}
				data-testid="election-nominate">{t('elections.nominateButton')}</Button
			>
		</div>
	{:else if table.phase === 'vote'}
		{@render ballot()}
		{@render children?.()}
		<div class="actions two big">
			<Button
				variant="accent"
				icon="check"
				onclick={() => send({ kind: 'vote', yes: true })}
				data-testid="election-yes">{words.yes}</Button
			>
			<Button
				icon="close"
				onclick={() => send({ kind: 'vote', yes: false })}
				data-testid="election-no">{words.no}</Button
			>
		</div>
		<p class="muted">{t('elections.votedCount', { voted: votedCount, voters: living })}</p>
	{:else if table.phase === 'leader-cards'}
		<p class="ask">{t('elections.discard', { partner: words.partner })}</p>
		{@render hand(mine.hand)}
		{@render children?.()}
		<div class="actions">
			<Button
				variant="danger"
				disabled={card === undefined}
				onclick={() => card !== undefined && send({ kind: 'discard', index: card })}
				data-testid="election-discard">{t('elections.discardButton')}</Button
			>
		</div>
	{:else if table.phase === 'partner-cards'}
		<p class="ask">
			{table.veto === 'refused'
				? t('elections.vetoRefused', { leader: words.leader })
				: t('elections.enact')}
		</p>
		{@render hand(mine.hand)}
		{@render children?.()}
		<div class="actions two">
			<Button
				variant="accent"
				disabled={card === undefined}
				onclick={() => card !== undefined && send({ kind: 'enact', index: card })}
				data-testid="election-enact">{t('elections.enactButton')}</Button
			>
			<!-- Kept in place, off until the veto opens (no reflow). -->
			<Button
				disabled={!table.vetoOpen || table.veto === 'refused'}
				onclick={() => send({ kind: 'veto' })}
				data-testid="election-veto">{t('elections.veto')}</Button
			>
		</div>
	{:else if table.phase === 'veto'}
		<p class="ask">{t('elections.vetoAsked', { partner: words.partner })}</p>
		{@render children?.()}
		<div class="actions two">
			<Button
				variant="danger"
				onclick={() => send({ kind: 'veto-answer', agree: true })}
				data-testid="election-veto-agree">{t('elections.vetoAgree')}</Button
			>
			<Button
				onclick={() => send({ kind: 'veto-answer', agree: false })}
				data-testid="election-veto-refuse">{t('elections.vetoRefuse')}</Button
			>
		</div>
	{:else if table.phase === 'quest'}
		<p class="ask">{t('elections.playCard')}</p>
		{@render hand(mine.hand)}
		{@render children?.()}
		<div class="actions">
			<Button
				variant="accent"
				disabled={card === undefined}
				onclick={() => card !== undefined && send({ kind: 'play', card: mine.hand[card] ?? '' })}
				data-testid="election-play">{t('elections.playButton')}</Button
			>
		</div>
	{:else if table.phase === 'last-chance' && chance}
		<p class="ask">
			{t('elections.lastChance', { role: roleName(rules, chance.target) })}
		</p>
		{@render children?.()}
		<div class="actions">
			<Button
				variant="danger"
				disabled={seat === undefined}
				onclick={() => seat !== undefined && send({ kind: 'name', seat })}
				data-testid="election-name">{t('elections.nameButton')}</Button
			>
		</div>
	{:else if table.phase === 'power' && table.power}
		{@const power = table.power}
		<p class="ask">
			{powerName(rules, power)}: {t(`elections.powerLine.${power}`, {
				leader: words.leader,
				count: rules.election.policies?.draw ?? 0
			})}
		</p>
		{#if power === 'peek'}
			<div class="hand" data-testid="election-peek">
				{#each mine.peek as id, i (i)}
					<span class="card" data-side={sideOfCard(rules, id)}
						><span>{cardName(rules, id)}</span></span
					>
				{/each}
			</div>
			{@render children?.()}
			<div class="actions">
				<Button
					variant="accent"
					onclick={() => send({ kind: 'power' })}
					data-testid="election-power">{powerButton(rules, power)}</Button
				>
			</div>
		{:else}
			{@render children?.()}
			<div class="actions">
				<Button
					variant={power === 'execute' ? 'danger' : 'accent'}
					disabled={seat === undefined}
					onclick={() => seat !== undefined && send({ kind: 'power', seat })}
					data-testid="election-power">{powerButton(rules, power)}</Button
				>
			</div>
		{/if}
	{/if}
</div>

<style>
	.turn {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}
	.ask {
		margin: 0;
		font-size: 1.15rem;
		line-height: calc(1.6 * var(--line-spacing));
	}
	.lead {
		margin: 0;
		line-height: calc(1.6 * var(--line-spacing));
	}
	.muted {
		margin: 0;
		color: var(--on-surface-muted);
	}
	.big :global(button) {
		min-height: 3.5rem;
		font-size: 1.15rem;
	}
	.hand {
		display: flex;
		gap: var(--space-2);
		justify-content: center;
	}
	.card {
		flex: 0 1 6rem;
		aspect-ratio: 3 / 4;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: var(--radius-md);
		border: none;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.card[data-side='good'] {
		background: var(--good);
		forced-color-adjust: none;
		color: var(--on-good);
	}
	.card[data-side='evil'] {
		background: var(--evil);
		forced-color-adjust: none;
		color: var(--on-evil);
	}
	.card:disabled {
		opacity: 0.35;
		cursor: not-allowed;
	}
	.card[aria-pressed='true'] {
		outline: 0.2rem solid var(--accent);
		outline-offset: 0.15rem;
	}
	.names {
		display: inline-flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
	.roles {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}
	.roles li {
		display: flex;
		gap: var(--space-2);
		align-items: center;
	}
	.role[data-side='good'] {
		color: var(--good-text);
	}
	.role[data-side='evil'] {
		color: var(--evil-text);
	}
</style>
