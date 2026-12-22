<script lang="ts">
	import type { Action, SeatView, TableView } from '#lib/core/elections/game.ts';
	import type { ElectionRules } from '#lib/core/elections/rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import {
		cardName,
		powerName,
		roleName,
		sideOfCard,
		sideOfRole,
		teamName
	} from './election-words.ts';

	/**
	 * What one seat does now in an election game: the leader's nomination, everyone's vote, the
	 * government's cards, a veto and a power, a quest card and the last chance; otherwise whom
	 * the table waits for. The same on a
	 * player's own phone and on a shared device once its holder is through the gate.
	 */
	interface Props {
		rules: ElectionRules;
		table: TableView;
		mine: SeatView;
		onact: (action: Action) => void;
	}

	let { rules, table, mine, onact }: Props = $props();

	const words = $derived(rules.election.words);
	const name = (seat: number | undefined) => (seat === undefined ? '' : (table.names[seat] ?? ''));
	const living = $derived(table.names.filter((_, seat) => !table.dead[seat]).length);
	const votedCount = $derived(table.voted.filter(Boolean).length);

	// What this seat has picked, before it confirms: seats (one, or a quest's team), or a card.
	let picked = $state<number[]>([]);
	let card = $state<number | undefined>();
	const seat = $derived(picked.length === 1 ? picked[0] : undefined);
	/** How many seats this step picks: the team for a nomination, else one. */
	const most = $derived(table.phase === 'nominate' ? table.teamSize : 1);
	// Derived, so the table arriving again in the same step, as it does whenever anyone acts,
	// leaves the picks alone.
	const step = $derived(`${table.phase} ${table.round}`);
	$effect(() => {
		// A new step starts with nothing picked.
		void step;
		picked = [];
		card = undefined;
	});

	function pick(choice: number) {
		if (picked.includes(choice)) picked = picked.filter((p) => p !== choice);
		else if (most === 1) picked = [choice];
		else if (picked.length < most) picked = [...picked, choice];
	}

	function send(action: Action) {
		picked = [];
		card = undefined;
		onact(action);
	}

	const chance = $derived(rules.election.quests?.lastChance);
</script>

{#snippet seats(choices: number[], testid: string)}
	<div class="seats" data-testid={testid}>
		{#each choices as choice (choice)}
			<button
				class="pick"
				type="button"
				aria-pressed={picked.includes(choice)}
				onclick={() => pick(choice)}
				data-testid="{testid}-{choice}"><PlayerBadge name={name(choice)} /></button
			>
		{/each}
	</div>
{/snippet}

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
					partner: words.partner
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
	{:else if table.phase === 'nominate'}
		<p class="ask">
			{rules.election.quests
				? t('elections.pickTeam', { count: table.teamSize, picked: picked.length })
				: t('elections.nominate', { partner: words.partner })}
		</p>
		{@render seats(table.nominees, 'election-nominee')}
		<Button
			variant="accent"
			disabled={picked.length !== table.teamSize}
			onclick={() => send({ kind: 'nominate', seats: picked })}
			data-testid="election-nominate">{t('elections.nominateButton')}</Button
		>
	{:else if table.phase === 'vote'}
		{@render ballot()}
		<div class="pair big">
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
		<Button
			variant="danger"
			disabled={card === undefined}
			onclick={() => card !== undefined && send({ kind: 'discard', index: card })}
			data-testid="election-discard">{t('elections.discardButton')}</Button
		>
	{:else if table.phase === 'partner-cards'}
		<p class="ask">
			{table.veto === 'refused'
				? t('elections.vetoRefused', { leader: words.leader })
				: t('elections.enact')}
		</p>
		{@render hand(mine.hand)}
		<div class="pair">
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
		<div class="pair">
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
		<Button
			variant="accent"
			disabled={card === undefined}
			onclick={() => card !== undefined && send({ kind: 'play', card: mine.hand[card] ?? '' })}
			data-testid="election-play">{t('elections.playButton')}</Button
		>
	{:else if table.phase === 'last-chance' && chance}
		<p class="ask">
			{t('elections.lastChance', { role: roleName(rules, chance.target) })}
		</p>
		{@render seats(table.targets, 'election-target')}
		<Button
			variant="danger"
			disabled={seat === undefined}
			onclick={() => seat !== undefined && send({ kind: 'name', seat })}
			data-testid="election-name">{t('elections.nameButton')}</Button
		>
	{:else if table.phase === 'power' && table.power}
		{@const power = table.power}
		<p class="ask">
			{powerName(power)}: {t(`elections.powerLine.${power}`, {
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
			<Button variant="accent" onclick={() => send({ kind: 'power' })} data-testid="election-power"
				>{t('elections.powerButton.peek')}</Button
			>
		{:else}
			{@render seats(table.targets, 'election-target')}
			<Button
				variant={power === 'execute' ? 'danger' : 'accent'}
				disabled={seat === undefined}
				onclick={() => seat !== undefined && send({ kind: 'power', seat })}
				data-testid="election-power">{t(`elections.powerButton.${power}`)}</Button
			>
		{/if}
	{/if}
</div>

<style>
	.turn {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: var(--space-2) 0 var(--space-3);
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
	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2);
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
		flex: 0 1 7rem;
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
		color: var(--on-good);
	}
	.card[data-side='evil'] {
		background: var(--evil);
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
	.seats {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr));
		gap: var(--space-2);
	}
	.pick {
		min-height: var(--tap-target);
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		border: none;
		box-shadow: var(--button-ring);
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.pick[aria-pressed='true'] {
		box-shadow: inset 0 0 0 0.15rem var(--accent);
		background: var(--surface-selected);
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
