<script lang="ts" module>
	/** One device passed round stops at a gate before a seat's secrets, in the turn's place. */
	export interface Gate {
		/** Who the device goes to. */
		to: string;
		/** What its button says, and does. */
		button: string;
		onpass: () => void;
		testid: string;
	}
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import type { Action, SeatView, TableView } from '#lib/core/elections/game.ts';
	import type { ElectionRules } from '#lib/core/elections/rules.ts';
	import HandStrip from '#lib/features/table-game/HandStrip.svelte';
	import type { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PictureCard from '#lib/ui/cards/PictureCard.svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import ElectionCard from './ElectionCard.svelte';
	import ElectionKnows from './ElectionKnows.svelte';
	import { pictureOf } from './election-pictures.ts';
	import ElectionRole from './ElectionRole.svelte';
	import {
		executedWord,
		powerButton,
		powerName,
		roleName,
		sideOfRole,
		teamName
	} from './election-words.ts';

	/**
	 * The foot of an election game's table (Trevor, 2027-01-02, picked "A: players round the
	 * table"): what this device's seat does now and its button, over its role, face down, and its
	 * cards: the vote's two, the government's, a quest's. A step that asks for players offers their
	 * seats (`picks`), pressed round the ring. The same on a player's own device and on a shared
	 * one, whose gate stands in the turn's place until its next holder is through it.
	 */
	interface Props {
		rules: ElectionRules;
		table: TableView;
		/** What this device may see; none for someone who only watches, or at a gate. */
		mine?: SeatView;
		picks: SeatPicks;
		onact: (action: Action) => void;
		gate?: Gate;
		/** Starts another game once this one is over, on the device that runs it. */
		onagain?: () => void;
	}

	let { rules, table, mine, picks, onact, gate, onagain }: Props = $props();

	const words = $derived(rules.election.words);
	const name = (seat: number | undefined) => (seat === undefined ? '' : (table.names[seat] ?? ''));
	const acting = $derived(!gate && !!mine?.acting);
	const over = $derived(table.phase === 'over');

	/** The card in the hand chosen, before it is played; for a vote, 0 is yes and 1 is no. */
	let card = $state<number | undefined>();
	const seat = $derived(picks.chosen.length === 1 ? picks.chosen[0] : undefined);
	/** The seats this step may pick, and how many: a nomination's team, else one. */
	const offers = $derived.by((): { seats: number[]; most: number } | undefined => {
		if (!acting) return undefined;
		if (table.phase === 'nominate') return { seats: table.nominees, most: table.teamSize };
		if (table.phase === 'last-chance') return { seats: table.targets, most: 1 };
		if (table.phase === 'power' && table.power !== 'peek') return { seats: table.targets, most: 1 };
		return undefined;
	});
	// A new step starts with nothing picked. The room sends a new table each time anyone acts, so
	// it is told by what it is, not by the table: a pick outlasts another player's vote.
	const step = $derived([table.phase, table.round, table.power, mine?.seat, !!offers].join(':'));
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

	/** Their role is held up, and what they know takes their cards' place. */
	let held = $state(false);

	interface Held {
		id: string;
		name: string;
		picture?: string;
		/** A card of the game's own; else a vote. */
		own: boolean;
		testid: string;
		disabled?: boolean;
	}
	const ballots = $derived<Held[]>(
		(['yes', 'no'] as const).map((vote) => ({
			id: vote,
			name: words[vote],
			picture: pictureOf(rules, vote),
			own: false,
			testid: `election-${vote}`
		}))
	);
	/** The cards in hand now, pressed to choose one. */
	const hand = $derived.by((): Held[] => {
		if (!mine || gate) return [];
		if (table.phase === 'vote')
			return acting || mine.vote !== null
				? ballots.map((ballot) => ({ ...ballot, disabled: !acting }))
				: [];
		if (!acting || !['leader-cards', 'partner-cards', 'quest'].includes(table.phase)) return [];
		return mine.hand.map((id, i) => ({
			id,
			name: '',
			own: true,
			testid: `election-card-${i}`,
			disabled: mine.unplayable.includes(id)
		}));
	});
	const peek = $derived(acting && table.phase === 'power' ? (mine?.peek ?? []) : []);
	const chosen = $derived(
		table.phase === 'vote' && typeof mine?.vote === 'boolean' ? (mine.vote ? 0 : 1) : card
	);
</script>

{#snippet label()}
	<p>
		{#if gate}
			<span class="ask">{t('elections.passTo')} <PlayerBadge name={gate.to} /></span>
		{:else if over && table.winner}
			{@const { reason, team } = table.winner}
			<span class="ask">
				<b data-testid="election-winner">{t('elections.won', { team: teamName(rules, team) })}.</b>
				{#if reason === 'track'}
					{t('elections.wonBy.track')}
				{:else if reason === 'rejected'}
					{t('elections.wonBy.rejected', {
						track: words.failTrack,
						count: rules.election.failLimit
					})}
				{:else if reason === 'named' || reason === 'missed'}
					{t(`elections.wonBy.${reason}`, {
						by: roleName(rules, chance?.role ?? ''),
						role: roleName(rules, chance?.target ?? '')
					})}
				{:else}
					{t(`elections.wonBy.${reason}`, {
						role: roleName(
							rules,
							rules.election.policies?.[reason === 'elected' ? 'electedWin' : 'killedWin']?.role ??
								''
						),
						partner: words.partner,
						executed: executedWord(rules)
					})}
				{/if}
			</span>
		{:else if !mine}
			<span class="ask">{t('elections.watching')}</span>
		{:else if !acting}
			<span class="ask" data-testid="election-waiting"
				>{t('elections.waitingFor')}
				{#each table.waitingOn as waiting (waiting)}<PlayerBadge
						name={name(waiting)}
					/>{/each}</span
			>
		{:else if table.phase === 'nominate'}
			<span class="ask"
				>{rules.election.quests
					? t('elections.pickTeam', { count: table.teamSize, picked: picks.chosen.length })
					: t('elections.nominate', { partner: words.partner })}</span
			>
		{:else if table.phase === 'vote'}
			<span class="ask"
				>{words.leader}
				<PlayerBadge name={name(table.leader)} />, {words.partner}
				{#each table.nominated as nominee (nominee)}<PlayerBadge
						name={name(nominee)}
					/>{/each}?</span
			>
		{:else if table.phase === 'leader-cards'}
			<span class="ask">{t('elections.discard', { partner: words.partner })}</span>
		{:else if table.phase === 'partner-cards'}
			<span class="ask"
				>{table.veto === 'refused'
					? t('elections.vetoRefused', { leader: words.leader })
					: t('elections.enact')}</span
			>
		{:else if table.phase === 'veto'}
			<span class="ask">{t('elections.vetoAsked', { partner: words.partner })}</span>
		{:else if table.phase === 'quest'}
			<span class="ask">{t('elections.playCard')}</span>
		{:else if table.phase === 'last-chance' && chance}
			<span class="ask">{t('elections.lastChance', { role: roleName(rules, chance.target) })}</span>
		{:else if table.phase === 'power' && table.power}
			<span class="ask"
				><!-- Named once, where its button says it too. -->{#if powerName(rules, table.power) !== powerButton(rules, table.power)}<b
						>{powerName(rules, table.power)}.</b
					>{/if}
				{t(`elections.powerLine.${table.power}`, {
					leader: words.leader,
					count: rules.election.policies?.draw ?? 0
				})}</span
			>
		{/if}
	</p>
{/snippet}

{#snippet action()}
	{#if gate}
		<Button variant="accent" onclick={gate.onpass} data-testid={gate.testid}>{gate.button}</Button>
	{:else if over}
		{#if onagain}<Button variant="accent" icon="add" onclick={onagain} data-testid="election-again"
				>{t('elections.newGame')}</Button
			>{/if}
	{:else if !acting || !mine}
		<!-- Nothing to do until the others have. -->
	{:else if table.phase === 'nominate'}
		<Button
			variant="accent"
			disabled={picks.chosen.length !== table.teamSize}
			onclick={() => send({ kind: 'nominate', seats: [...picks.chosen] })}
			data-testid="election-nominate">{t('elections.nominateButton')}</Button
		>
	{:else if table.phase === 'vote'}
		<Button
			variant="accent"
			disabled={card === undefined}
			onclick={() => card !== undefined && send({ kind: 'vote', yes: card === 0 })}
			data-testid="election-vote"
			>{card === undefined
				? t('elections.voteNone')
				: t('elections.voteButton', { vote: card === 0 ? words.yes : words.no })}</Button
		>
	{:else if table.phase === 'leader-cards'}
		<Button
			variant="danger"
			disabled={card === undefined}
			onclick={() => card !== undefined && send({ kind: 'discard', index: card })}
			data-testid="election-discard">{t('elections.discardButton')}</Button
		>
	{:else if table.phase === 'partner-cards'}
		<Button
			variant="accent"
			disabled={card === undefined}
			onclick={() => card !== undefined && send({ kind: 'enact', index: card })}
			data-testid="election-enact">{t('elections.enactButton')}</Button
		>
	{:else if table.phase === 'quest'}
		<Button
			variant="accent"
			disabled={card === undefined}
			onclick={() => card !== undefined && send({ kind: 'play', card: mine.hand[card] ?? '' })}
			data-testid="election-play">{t('elections.playButton')}</Button
		>
	{:else if table.phase === 'last-chance'}
		<Button
			variant="danger"
			disabled={seat === undefined}
			onclick={() => seat !== undefined && send({ kind: 'name', seat })}
			data-testid="election-name">{t('elections.nameButton')}</Button
		>
	{:else if table.phase === 'power' && table.power}
		{@const asks = table.power !== 'peek'}
		<Button
			variant={table.power === 'execute' ? 'danger' : 'accent'}
			disabled={asks && seat === undefined}
			onclick={() => send(asks ? { kind: 'power', seat } : { kind: 'power' })}
			data-testid="election-power">{powerButton(rules, table.power)}</Button
		>
	{/if}
{/snippet}

<HandStrip name={t('elections.yourCards')} {label} {action} few testid="election-your-turn">
	<div class="cards">
		{#if over}
			<ul {@attach moreGlow}>
				{#each table.roles ?? [] as role, i (i)}
					<li>
						<PlayerBadge name={name(i)} /><span class="role" data-side={sideOfRole(rules, role)}
							>{roleName(rules, role)}</span
						>
					</li>
				{/each}
			</ul>
		{:else}
			<div class="mine">
				{#if mine}{#key mine.seat}<ElectionRole
							{rules}
							{mine}
							who={gate?.to}
							bind:held
						/>{/key}{/if}
			</div>
			<div class="rest">
				{#if held && mine}
					<ElectionKnows {rules} names={table.names} {mine} />
				{:else if peek.length}
					<div class="hand" data-testid="election-peek">
						{#each peek as id, i (i)}<span class="card"><ElectionCard {rules} card={id} /></span
							>{/each}
					</div>
				{:else if acting && table.phase === 'veto'}
					<div class="hand">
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
				{:else if hand.length}
					<div class="hand" data-testid="election-hand">
						{#each hand as held, i (i)}
							<button
								type="button"
								class="card"
								aria-pressed={chosen === i}
								disabled={held.disabled}
								onclick={() => (card = i)}
								data-testid={held.testid}
							>
								{#if held.own}<ElectionCard {rules} card={held.id} />{:else}<PictureCard
										name={held.name}
										picture={held.picture}
									/>{/if}
							</button>
						{/each}
						{#if acting && table.phase === 'partner-cards' && table.vetoOpen}
							<!-- Once refused it stays, off. -->
							<Button
								disabled={table.veto === 'refused'}
								onclick={() => send({ kind: 'veto' })}
								data-testid="election-veto">{t('elections.veto')}</Button
							>
						{/if}
					</div>
				{/if}
			</div>
		{/if}
	</div>
</HandStrip>

<style>
	p {
		margin: 0;
	}
	.ask {
		line-height: calc(1.35 * var(--line-spacing));
	}
	/* No bigger than leaves a short phone's table its room, and one height whatever is in it. */
	.cards {
		--card-width: clamp(2.9rem, 9.5svh, 4.6rem);
		--lift: 0.5rem;

		display: grid;
		grid-template-columns: var(--card-width) minmax(0, 1fr);
		gap: var(--space-3);
		height: calc(var(--card-width) * 7 / 5 + var(--lift));
	}
	.mine {
		align-self: end;
	}
	.rest {
		min-width: 0;
		min-height: 0;
	}
	.hand {
		display: flex;
		align-items: end;
		justify-content: center;
		gap: var(--space-2);
		height: 100%;
	}
	.hand > :global(button:not(.card)) {
		align-self: center;
	}
	.card {
		flex: 0 1 var(--card-width);
		box-sizing: border-box;
		min-width: 0;
		padding: 0;
		border: 0;
		border-radius: 8% / 5.7%;
		background: none;
		color: inherit;
		font: inherit;
	}
	button.card {
		cursor: pointer;
	}
	/* Darkened, not see-through, as a trick game's (TrickHand). */
	button.card:disabled {
		filter: brightness(0.55);
		cursor: default;
	}
	button.card[aria-pressed='true'] {
		translate: 0 calc(-1 * var(--lift));
		outline: 0.2rem solid var(--accent);
		filter: none;
	}
	ul {
		display: grid;
		grid-column: 1 / -1;
		grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
		align-content: safe center;
		gap: var(--space-1) var(--space-3);
		min-height: 0;
		margin: 0;
		padding: 0;
		overflow-y: auto;
		font-size: 0.9rem;
		line-height: calc(1.3 * var(--line-spacing));
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}
	.role {
		font-weight: 600;
		white-space: nowrap;
	}
	.role[data-side='good'] {
		color: var(--good-text);
	}
	.role[data-side='evil'] {
		color: var(--evil-text);
	}
	@container strip (min-width: 40rem) {
		.cards {
			--card-width: clamp(4rem, 12svh, 6.4rem);
			/* The cards stay in the middle of the table, whatever lies at their left. */
			grid-template-columns: var(--card-width) minmax(0, 1fr) var(--card-width);
		}
		.hand {
			gap: var(--space-3);
		}
	}
</style>
