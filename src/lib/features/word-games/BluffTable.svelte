<script lang="ts">
	import { tableFeatures } from '#lib/core/data/ruleset/features.ts';
	import { bluffingRole, honestRole, type BluffRules } from '#lib/core/word-games/bluff-rules.ts';
	import { sourcesOf } from '#lib/core/word-games/questions.ts';
	import type {
		ShownAnswer,
		BluffSeatView,
		BluffTableView
	} from '#lib/core/word-games/bluff-party.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import type { RingSeat, SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import PointsTable from './PointsTable.svelte';
	import SecretCard from './SecretCard.svelte';
	import BluffAnswer from './BluffAnswer.svelte';

	/**
	 * A game of made-up answers on the one game screen (Trevor, 2026-12-22: "make all game screens children
	 * like storyteller"), the same on one phone passed round (`one`) and on each player's own
	 * device: the players round the table with the one guessing marked, the question and this player's
	 * card in the middle, then every answer to pick the fakes from, then what was real and where
	 * it comes from. Whoever runs the game (this device, or the room) gives it the table's view
	 * and takes its moves.
	 */
	interface Props {
		rules: BluffRules;
		table: BluffTableView;
		/** What this device's player may see; on one phone, whoever holds it. */
		me?: BluffSeatView;
		/** This device runs the game: it changes the question, and goes on without someone. */
		hosting: boolean;
		/** One phone passed round. */
		one?: boolean;
		onanswer: (text: string) => void;
		oncall: (seat: number) => void;
		onstop: () => void;
		onnext: () => void;
		onswap: () => void;
		onskip?: () => void;
		onnewgame: () => void;
	}

	let {
		rules,
		table,
		me,
		hosting,
		one = false,
		onanswer,
		oncall,
		onstop,
		onnext,
		onswap,
		onskip,
		onnewgame
	}: Props = $props();

	const name = (seat: number) => table.players[seat] ?? '';
	const guessing = $derived(me?.seat === table.guesser);
	const picking = $derived(guessing && table.phase === 'guess');
	const writing = $derived(table.phase === 'answer' && !!me && !guessing);
	const caught = $derived(table.answers.filter((a) => a.called && a.fake).length);
	const over = $derived(table.winners.length > 0);

	/** This player's card: another turn, question or player is a new one, not yet looked at. */
	const card = $derived(`${table.at} ${table.question} ${me?.seat}`);
	let seen = $state('');
	/** The answer the guesser is about to call, gone once it is called. */
	let pick = $state<{ at: number; seat: number }>();
	const picked = $derived(
		picking && pick?.at === table.at
			? table.answers.find((a) => a.seat === pick?.seat && !a.called)?.seat
			: undefined
	);
	const choose = (seat: number) => (pick = { at: table.at, seat });

	const stateOf = ({ fake }: ShownAnswer) =>
		fake === undefined ? undefined : fake ? t('word-games.fake') : t('word-games.real');

	function marksOf(seat: number): SeatMark[] {
		if (seat === table.guesser)
			return [
				{ text: guesser, kind: 'now' },
				...(table.added[seat] ? [{ text: `+${table.added[seat]}` }] : [])
			];
		const answer = table.answers.find((a) => a.seat === seat);
		const state = answer && stateOf(answer);
		return [
			...(state ? [{ text: state, kind: answer.fake ? ('off' as const) : ('done' as const) }] : []),
			...(table.added[seat] ? [{ text: `+${table.added[seat]}` }] : [])
		];
	}
	const seats = $derived<RingSeat[]>(
		table.players.map((name, seat) => ({
			name,
			marks: marksOf(seat),
			acting: one && table.phase === 'answer' ? seat === me?.seat : seat === table.guesser && !over,
			...(picking
				? {
						picked: seat === picked,
						disabled: !table.answers.some((a) => a.seat === seat && !a.called)
					}
				: {})
		}))
	);
	/** What the one guessing is called, and this player's role. */
	const guesser = $derived(rules.answers.guesser.one);
	const mine = $derived((me?.honest ? honestRole : bluffingRole)(rules));
	const progress = $derived(t('word-games.haveAnswered', { count: table.given, of: table.of }));
</script>

{#snippet question(middle = false)}
	<p class="question" class:middle data-testid="{rules.id}-question">{table.question}</p>
{/snippet}

{#snippet centre(wide: boolean)}
	{#if writing && me}
		{#if wide}{@render question(true)}{/if}
		{#key card}
			<SecretCard name={one ? name(me.seat) : undefined} onseen={() => (seen = card)}>
				<span class="kind">{t('word-games.youAreNamed')}</span>
				<strong>{mine.called ?? mine.one}</strong>
				<span class="kind"
					>{t(me.honest ? 'word-games.yourAnswerIs' : 'word-games.realAnswerIs', {
						answer: me.real ?? ''
					})}</span
				>
			</SecretCard>
		{/key}
	{:else if table.phase === 'done' && table.outcome}
		<p class="who middle" data-testid="{rules.id}-outcome">
			{t(`word-games.bluffOutcome.${table.outcome}`, { name: name(table.guesser), count: caught })}
		</p>
		{#if over}
			<p class="lead middle" data-testid="{rules.id}-winner">
				{t('word-games.wins', { names: table.winners.map(name).join(t('word-games.and')) })}
			</p>
		{/if}
	{:else}
		{@render question(true)}
	{/if}
{/snippet}

<!-- The host's own: a question that won't do, or a player who has left. -->
{#snippet hostActions()}
	{#if hosting}
		<div class="actions two">
			<Button variant="quiet" onclick={onswap}>{t('word-games.anotherQuestion')}</Button>
			{#if onskip}
				<!-- Two answers hold at least one fake, whoever they are from. -->
				<Button variant="quiet" disabled={table.given < 2} onclick={onskip}
					>{t('word-games.goOn')}</Button
				>
			{/if}
		</div>
	{/if}
{/snippet}

{#snippet answers()}
	<ul class="answers" data-testid="{rules.id}-answers">
		{#each table.answers as answer (answer.seat)}
			{@const state = stateOf(answer)}
			<li>
				<button
					type="button"
					class:real={answer.fake === false}
					aria-pressed={picking ? picked === answer.seat : undefined}
					disabled={!picking || answer.called}
					onclick={() => choose(answer.seat)}
				>
					<span class="said"
						><span class="text">{answer.text}</span><span class="by">{name(answer.seat)}</span
						></span
					>
					{#if state}<span class="state"
							><Icon name={answer.fake ? 'close' : 'check'} />{state}</span
						>{/if}
				</button>
			</li>
		{/each}
	</ul>
{/snippet}

{#snippet turn(wide: boolean)}
	{#if table.phase === 'answer'}
		{#if writing && me}
			{#if one}<p class="lead" data-testid="{rules.id}-pass">
					{t('word-games.passPhoneTo', { name: name(me.seat) })}
				</p>{/if}
			{#if !wide}{@render question()}{/if}
			{#key card}
				<BluffAnswer
					id={rules.id}
					{me}
					looked={seen === card}
					{progress}
					label={t(one ? 'word-games.written' : 'word-games.send')}
					onsend={onanswer}
					more={hostActions}
				/>
			{/key}
		{:else}
			<p class="who">
				{guessing
					? t('word-games.youAreGuesser', { role: guesser })
					: t('word-games.isTheGuesser', { name: name(table.guesser), role: guesser })}
			</p>
			<p class="lead" data-testid="{rules.id}-progress">{progress}</p>
			<div class="actions">{@render hostActions()}</div>
		{/if}
	{:else if table.phase === 'guess'}
		<p class="lead" data-testid="{rules.id}-turn">
			{one
				? t('word-games.passPhoneTo', { name: name(table.guesser) })
				: guessing
					? t('word-games.pickFake')
					: t('word-games.isGuessing', { name: name(table.guesser) })}
		</p>
		{@render answers()}
		<div class="actions">
			<div class="actions two">
				<Button disabled={!guessing} onclick={onstop}
					>{t('word-games.stopKeep', { count: caught })}</Button
				>
				<Button
					variant="accent"
					disabled={picked === undefined}
					onclick={() => picked !== undefined && oncall(picked)}>{t('word-games.itsAFake')}</Button
				>
			</div>
			{#if hosting && onskip && !guessing}
				<Button variant="quiet" onclick={onskip}>{t('word-games.endTurn')}</Button>
			{/if}
		</div>
	{:else}
		{@render question()}
		{#if table.source}
			{@const { wikipedia, wikidata } = sourcesOf(table.source)}
			<div class="sources" data-testid="{rules.id}-sources">
				{#if wikipedia}
					<Button variant="quiet" icon="wiki" href={wikipedia}>{t('word-games.wikipedia')}</Button>
				{/if}
				{#if wikidata}
					<Button variant="quiet" icon="wiki" href={wikidata}>{t('word-games.wikidata')}</Button>
				{/if}
			</div>
		{/if}
		{@render answers()}
		{#if over}{@render points()}{/if}
		{#if !over}
			<div class="actions">
				<Button variant="accent" disabled={!me && !hosting} onclick={onnext}
					>{t('word-games.nextGuesser', {
						name: name((table.guesser + 1) % table.players.length)
					})}</Button
				>
			</div>
		{:else if hosting}
			<div class="actions">
				<Button icon="add" onclick={onnewgame}>{t('word-games.newGame')}</Button>
			</div>
		{/if}
	{/if}
{/snippet}

{#snippet points()}
	<PointsTable
		players={table.players}
		points={table.points}
		added={table.added}
		testid="{rules.id}-points"
	/>
{/snippet}

<TableGameScreen
	testid={rules.id}
	features={tableFeatures(rules)}
	name={rules.name}
	status={[
		t('word-games.isTheGuesser', { name: name(table.guesser), role: guesser }),
		t('word-games.turnOf', { turn: table.at, count: table.turns })
	].join(' · ')}
	phase={table.phase}
	{seats}
	onseat={picking ? choose : undefined}
	{centre}
	{turn}
	views={[{ value: 'points', label: t('word-games.points'), icon: 'achievement', content: points }]}
/>

<style>
	.question {
		margin: 0;
		font-size: 1.25rem;
		line-height: calc(1.25 * var(--line-spacing));
		text-wrap: balance;
	}
	.middle {
		text-align: center;
	}
	/* In the middle of a wide table it is the largest thing there. */
	.question.middle {
		font-size: clamp(1.25rem, 4cqi, 1.9rem);
	}
	.answers {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-2);
	}
	.answers button {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		width: 100%;
		min-height: var(--tap-target);
		padding: var(--space-2) var(--space-3);
		border: 0;
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
		color: var(--on-surface);
		font: inherit;
		text-align: start;
	}
	.answers button[aria-pressed='true'] {
		background: var(--surface-selected);
		box-shadow: 0 0 0 0.15rem var(--accent);
	}
	.answers .real {
		background: var(--token-face);
		color: var(--on-token);
	}
	.said {
		display: grid;
		min-width: 0;
	}
	.text {
		font-size: 1.1rem;
		overflow-wrap: anywhere;
	}
	.by,
	.state {
		font-size: 0.9rem;
	}
	button:not(.real) :is(.by, .state) {
		color: var(--on-surface-muted);
	}
	.state {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}
	.sources {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
