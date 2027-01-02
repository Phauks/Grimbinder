<script lang="ts">
	import { tableFeatures } from '#lib/core/data/ruleset/features.ts';
	import type { QuickTableView } from '#lib/core/word-games/quick-party.ts';
	import type { QuickRules } from '#lib/core/data/ruleset/read-quick.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import type { RoundClock } from '#lib/core/word-games/table.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { RingSeat } from '#lib/ui/seating/SeatRing.svelte';
	import PointsTable from './PointsTable.svelte';
	import WordClock from './WordClock.svelte';

	/**
	 * A quick guessing game on the one game screen (Trevor, 2026-12-22: "Shouldn't it open a screen like a
	 * storyteller sees for clocktower? Full screen? No left sidebar"), the same on one phone
	 * passed round (`one`) and on each player's own device: the players round the table with the
	 * guesser ringed, the clock and the word card in the middle (a question mark for the
	 * guesser), then the turn's words to go over, then the points. Whoever runs the game (this
	 * device, or the room) gives it the table's view and takes its moves.
	 */
	interface Props {
		rules: QuickRules;
		table: QuickTableView;
		clock: RoundClock;
		/** The word showing, on a device that may see it. */
		word?: string;
		/** This device's seat; none on one phone, or on a device that only watches. */
		seat?: number;
		/** This device runs the game: it starts rounds, and goes on without someone. */
		hosting: boolean;
		/** One phone passed round. */
		one?: boolean;
		onstart: () => void;
		onmark?: (got: boolean) => void;
		ontimeup?: () => void;
		onremark: (at: number) => void;
		onnext: () => void;
		onskip?: () => void;
		onround: () => void;
		onnewgame: () => void;
	}

	let {
		rules,
		table,
		clock,
		word,
		seat,
		hosting,
		one = false,
		onstart,
		onmark,
		ontimeup,
		onremark,
		onnext,
		onskip,
		onround,
		onnewgame
	}: Props = $props();

	const name = (at: number) => table.players[at] ?? '';
	const guessing = $derived(seat === table.turn);
	const next = $derived(table.turn + 1);
	/** Watching only: no seat, and not the phone going round. */
	const watching = $derived(!one && seat === undefined);
	const leaders = $derived(table.leaders ?? []);
	const seats = $derived<RingSeat[]>(
		table.players.map((name, at) => ({
			name,
			acting: table.phase !== 'done' && at === table.turn,
			marks: table.added[at] ? [{ text: `+${table.added[at]}` }] : []
		}))
	);
</script>

{#snippet card()}
	<div class="card" class:hidden={!word} data-testid="{rules.id}-card">
		{#if word}<strong class:long={word.length > 14}>{word}</strong>
		{:else}<span class="mark">?</span>
			<span
				>{guessing
					? t('word-games.yourGuessTurn')
					: t('word-games.isGuessing', { name: name(table.turn) })}</span
			>{/if}
	</div>
{/snippet}

{#snippet centre()}
	{#if table.phase === 'play'}
		<WordClock {clock} ontimeup={() => ontimeup?.()} testid="{rules.id}-clock" />
		{@render card()}
	{:else if table.phase === 'ready'}
		<p class="lead">{t('word-games.guesser')}</p>
		<p class="who"><PlayerBadge name={name(table.turn)} /></p>
	{:else if table.phase === 'review'}
		<p class="who" data-testid="{rules.id}-result">
			{t('word-games.gotCount', { name: name(table.turn), count: table.got })}
		</p>
	{:else if leaders.length}
		<p class="who" data-testid="{rules.id}-leader">
			{t(leaders.length > 1 ? 'word-games.leadTied' : 'word-games.lead', {
				names: leaders.map(name).join(t('word-games.and'))
			})}
		</p>
	{/if}
{/snippet}

{#snippet turn()}
	{#if table.phase === 'ready'}
		<p class="lead" data-testid="{rules.id}-next">
			{one
				? t('word-games.passPhoneTo', { name: name(table.turn) })
				: guessing
					? t('word-games.yourGuessTurn')
					: t('word-games.isNext', { name: name(table.turn) })}
		</p>
		<div class="actions">
			<Button variant="accent" disabled={!one && !guessing} onclick={onstart}
				>{t('word-games.startTurn')}</Button
			>
			{@render skip()}
		</div>
	{:else if table.phase === 'play'}
		<p class="lead" data-testid="{rules.id}-count">
			{t('word-games.gotPassed', { got: table.got, passed: table.passed })}
		</p>
		<div class="actions">
			<div class="actions two">
				<Button icon="close" disabled={watching} onclick={() => onmark?.(false)}
					>{t('word-games.passWord')}</Button
				>
				<Button
					variant="accent"
					icon="check"
					disabled={watching || guessing}
					onclick={() => onmark?.(true)}>{t('word-games.gotIt')}</Button
				>
			</div>
			{@render skip()}
		</div>
	{:else if table.phase === 'review'}
		{#if !table.words?.length}<p class="lead">{t('word-games.noWords')}</p>{/if}
		<ul class="words" data-testid="{rules.id}-words">
			{#each table.words ?? [] as { word, got }, at (at)}
				<li>
					<button type="button" aria-pressed={got} onclick={() => onremark(at)}>
						<span>{word}</span>
						<span class="state"
							><Icon name={got ? 'check' : 'close'} />{got
								? t('word-games.gotIt')
								: t('word-games.passWord')}</span
						>
					</button>
				</li>
			{/each}
		</ul>
		<div class="actions">
			<Button variant="accent" disabled={watching && !hosting} onclick={onnext}
				>{next < table.players.length
					? t(one ? 'word-games.passToNext' : 'word-games.nextGuesser', { name: name(next) })
					: t('word-games.seePoints')}</Button
			>
		</div>
	{:else if hosting}
		{@render points()}
		<div class="actions two">
			<Button icon="add" onclick={onnewgame}>{t('word-games.newGame')}</Button>
			<Button variant="accent" onclick={onround}>{t('word-games.nextRound')}</Button>
		</div>
	{:else}
		{@render points()}
		<p class="lead">{t('word-games.waitingRound')}</p>
	{/if}
{/snippet}

<!-- The host's own way on when the guesser has left, or the turn should stop. -->
{#snippet skip()}
	{#if hosting && !one}
		<Button variant="quiet" onclick={() => onskip?.()}
			>{table.phase === 'play' ? t('word-games.endTurn') : t('word-games.goOn')}</Button
		>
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
		...(table.category ? [table.category] : []),
		t('word-games.turnOf', { turn: table.turn + 1, count: table.players.length })
	].join(' · ')}
	phase={table.phase}
	{seats}
	{centre}
	{turn}
	views={[{ value: 'points', label: t('word-games.points'), icon: 'achievement', content: points }]}
/>

<style>
	.card {
		display: grid;
		place-content: center;
		place-items: center;
		gap: var(--space-1);
		box-sizing: border-box;
		width: min(100%, 24rem);
		aspect-ratio: 5 / 2;
		padding: var(--space-2);
		container: card / inline-size;
		border-radius: var(--radius-lg);
		background: var(--token-face);
		color: var(--on-token);
		text-align: center;
		text-wrap: balance;
	}
	/* As large as the card holds, a long name on up to three lines; the card clears the seats. */
	.card strong {
		font-size: clamp(1.3rem, 15cqi, 3.4rem);
		line-height: 1.05;
		overflow-wrap: anywhere;
	}
	.card .long {
		font-size: clamp(1.1rem, 10cqi, 2.3rem);
	}
	.card.hidden {
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
		color: var(--on-surface);
	}
	.mark {
		font-size: 2.8rem;
		font-weight: 700;
		line-height: 1;
		color: var(--heading);
	}
	.words {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-2);
	}
	.words button {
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
		font-size: 1.1rem;
		text-align: start;
	}
	.state {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--space-1);
		font-size: 0.95rem;
		color: var(--on-surface-muted);
	}
</style>
