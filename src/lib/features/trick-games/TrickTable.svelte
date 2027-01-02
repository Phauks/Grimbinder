<script lang="ts">
	import { tableFeatures } from '#lib/core/data/ruleset/features.ts';
	import type { PowerEffect } from '#lib/core/data/ruleset/trick-parts.ts';
	import { suitOf, type TrickRules } from '#lib/core/data/ruleset/read-trick.ts';
	import { seatTo, type PowerUse, type TrickPhase } from '#lib/core/trick-games/game.ts';
	import type { TrickSeatView, TrickTableView } from '#lib/core/trick-games/party.ts';
	import TableGameScreen, { type TableSeat } from '#lib/features/table-game/TableGameScreen.svelte';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import type { SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import PlayingCard from './PlayingCard.svelte';
	import PowerText from './PowerText.svelte';
	import TrickHand from './TrickHand.svelte';
	import TrickScore from './TrickScore.svelte';
	import TrickShown from './TrickShown.svelte';
	import TrickSwap from './TrickSwap.svelte';
	import { cardRank, rankName, suitBy, suitName } from './trick-words.ts';

	/**
	 * A trick-taking card game on the one game screen (Trevor, 2027-01-01, picked "A. Along the
	 * foot of the board"), the same on one device passed round (`one`) and on each player's own:
	 * the players round the table with the cards they played in front of them, this player's hand
	 * along the foot, and the round card, their power and the points beside it. Whoever runs the
	 * game (this device, or the room) gives it the table's view and takes its moves.
	 */
	interface Props {
		rules: TrickRules;
		table: TrickTableView;
		/** What this device's player may see; on one device, whoever's turn it is. */
		me?: TrickSeatView;
		/** This device runs the game: it goes on without someone, and starts a new one. */
		hosting: boolean;
		/** One device passed round. */
		one?: boolean;
		/** On one device: who may say now that they use their power, whoever holds it. */
		holders?: readonly number[];
		/** On one device: the cards shown with a trick on the table are this player's to swap. */
		holding?: boolean;
		/** This device may go on from a trick or a round: it has a seat, or runs the game. */
		mayGoOn?: boolean;
		onkeep: (power: string) => void;
		/** The cards they were asked to choose: to pass, set aside or show, or for a power. */
		onpass: (cards: string[]) => void;
		onplay: (card: string, power: boolean) => void;
		onpower: (use: PowerUse, by?: number) => void;
		/** On one device: someone other than the trick's taker takes it, to use their power. */
		onhold?: (seat: number) => void;
		/** Whoever took the trick swaps a card for one in it. */
		ontrade: (card: string, wanted: string) => void;
		onnext: () => void;
		onskip?: () => void;
		onnewgame: () => void;
	}

	let {
		rules,
		table,
		me,
		hosting,
		one = false,
		holders = [],
		holding = false,
		mayGoOn = true,
		onkeep,
		onpass,
		onplay,
		onpower,
		onhold,
		ontrade,
		onnext,
		onskip,
		onnewgame
	}: Props = $props();

	const name = (seat: number) => table.players[seat] ?? '';
	const names = (seats: readonly number[]) => intl.list(seats.map(name));
	const mine = $derived(me?.seat);
	const over = $derived(table.phase === 'round' || table.phase === 'done');

	// On one device the cards stay out of sight until the one they belong to says it is theirs.
	let shownFor = $state<number>();
	const covered = $derived(one && !!me && shownFor !== mine);
	const asksToShow = $derived(
		covered && (holding || (mine !== undefined && table.waiting.includes(mine)))
	);

	// Choices made on this device, which last as long as the moment they were made in.
	const moment = $derived(`${table.at} ${table.phase} ${mine}`);
	let made = $state.raw<{ at: string; cards: readonly string[]; power?: string; using?: boolean }>({
		at: '',
		cards: []
	});
	const now = $derived(made.at === moment ? made : { at: moment, cards: [] });
	const choose = (more: Omit<Partial<typeof made>, 'at'>) =>
		(made = { ...now, ...more, at: moment });

	// The round card and the powers.
	const twist = $derived(rules.twists.find((card) => card.id === table.twist));
	const showing = $derived(!!(twist?.play?.show ?? rules.play.show));
	const hasRoundText = $derived(rules.twists.length > 0 || !!rules.play.show);
	const powerBy = (id: string | undefined) => rules.powers.cards.find((card) => card.id === id);
	const power = $derived(mine === undefined || covered ? undefined : powerBy(table.powers[mine]));
	/** Used on a card of theirs, so choosing one comes first. */
	const ON_CARD: readonly PowerEffect['kind'][] = ['zero', 'any-card', 'swap'];
	const using = $derived(!!now.using && !!me?.canUse);
	/** Whose powers can be used from here: this player's, and on one device anyone's. */
	const powers = $derived(
		[...new Set([...(power && mine !== undefined ? [mine] : []), ...holders])].flatMap((seat) => {
			const card = powerBy(table.powers[seat]);
			return card
				? [{ seat, card, ready: holders.includes(seat) || (seat === mine && !!me?.canUse) }]
				: [];
		})
	);
	let asking = $state.raw<{ at: string; seat: number }>();
	/** What they need an answer to before they are used. */
	const ASKS: readonly PowerEffect['kind'][] = ['name-suit', 'name-leader', 'take', 'force'];
	let reading = $state<'round' | 'power'>();
	function usePower(seat: number) {
		reading = undefined;
		const kind = powerBy(table.powers[seat])?.does.kind;
		if (!kind) return;
		if (ON_CARD.includes(kind)) {
			if (seat === mine && !covered) choose({ using: !using, cards: [] });
			else onhold?.(seat);
		} else if (ASKS.includes(kind)) asking = { at: moment, seat };
		else onpower({}, seat);
	}
	/** Whose power asks which suit or who leads; nobody's once the moment has passed. */
	const asker = $derived(
		asking?.at === moment ? powers.find((p) => p.ready && p.seat === asking?.seat) : undefined
	);
	const askedOf = $derived(asker?.card.does.kind);
	function answer(use: PowerUse) {
		const by = asker?.seat;
		asking = undefined;
		onpower(use, by);
	}

	// Cards to choose, for what everyone does before a trick or for a power. The first go to the
	// first player they are for.
	const task = $derived(covered ? undefined : me?.task);
	const given = $derived(me?.passing ?? now.cards);
	/** Chosen from cards that aren't in their hand. */
	const lent = $derived(!!task && !task.cards.every((card) => me!.hand.includes(card)));
	const sends = $derived.by((): { count: number; to: number }[] => {
		if (mine === undefined) return [];
		const players = table.players.length;
		if (table.phase === 'pass')
			return table.sends.map(({ count, to }) => ({ count, to: seatTo(to, mine, players) }));
		const { using } = table;
		if (!using || !task || using.kind === 'force') return [];
		if (using.kind === 'take') return [{ count: 1, to: using.from! }];
		// Everyone's card goes to whoever shares them out, who goes round from the next player.
		return lent
			? Array.from({ length: players - 1 }, (_, i) => ({ count: 1, to: (mine + 1 + i) % players }))
			: [{ count: 1, to: using.by }];
	});
	const toPass = $derived(task?.count ?? 0);
	/** Who the card at this place among the chosen ones goes to. */
	function goesTo(at: number): number | undefined {
		let upTo = 0;
		return sends.find(({ count }) => at < (upTo += count))?.to;
	}
	const passNext = $derived(goesTo(Math.min(now.cards.length, toPass - 1)));

	/** They took the trick, and may swap a card for one in it. */
	const trading = $derived(table.phase === 'trick' && !!me?.trades.length);
	const may = $derived(
		!me || covered
			? []
			: task
				? task.cards
				: using
					? me.withPower
					: table.phase === 'play'
						? me.may
						: trading
							? me.hand
							: []
	);
	const myTurn = $derived(table.phase === 'play' && !!me?.may.length);
	const picked = $derived(now.cards[0]);
	let swapping = $state.raw<string>();
	const swapFor = $derived(trading && swapping === moment ? picked : undefined);
	const chosen = $derived(
		// One card says which suit to show.
		table.phase === 'show' && given.length
			? (me?.hand ?? []).filter((card) => suitOf(card) === suitOf(given[0]))
			: me?.passing?.length
				? me.passing
				: now.cards
	);
	function press(card: string) {
		const without = now.cards.filter((c) => c !== card);
		if (toPass < 2) choose({ cards: without.length < now.cards.length ? [] : [card] });
		else if (without.length < now.cards.length) choose({ cards: without });
		else if (now.cards.length < toPass) choose({ cards: [...now.cards, card] });
	}

	/** The most cards this player can hold in the round, so their hand keeps its height. */
	const size = $derived(
		me ? table.dealt + (rules.powers.cards.some(({ does }) => does.kind === 'take') ? 1 : 0) : 0
	);
	function perTrick() {
		return (twist?.play?.twice ?? rules.play.twice) ? 2 : 1;
	}

	// The table goes on by itself once everyone has seen who took the trick, unless someone could
	// still change it with a power.
	const SEEN = 2600;
	const settledFor = $derived(
		table.phase === 'trick' &&
			(one || table.taker === mine) &&
			!table.trading &&
			!table.powers.some((id, seat) => {
				const kind = powerBy(id)?.does.kind;
				return !table.spent[seat] && (kind === 'swap' || kind === 'redeal');
			})
			? table.at
			: undefined
	);
	$effect(() => {
		if (settledFor === undefined) return;
		const timer = setTimeout(onnext, SEEN);
		return () => clearTimeout(timer);
	});

	// The ring, turned so this device's player is at its foot.
	const first = $derived(
		one || mine === undefined
			? 0
			: (mine - Math.floor(table.players.length / 2) + table.players.length) % table.players.length
	);
	const order = $derived(table.players.map((_, at) => (first + at) % table.players.length));
	/** Everyone chooses at once, in secret. */
	const CHOICES: readonly TrickPhase[] = ['choose', 'pass', 'aside', 'show', 'pot'];
	function marksOf(seat: number): SeatMark[] {
		if (over) {
			const added = table.added[seat];
			return [{ text: added > 0 ? `+${added}` : `${added}` }];
		}
		if (CHOICES.includes(table.phase))
			// Those still choosing are ringed.
			return table.waiting.includes(seat) ? [] : [{ text: t('trick-games.chosen'), kind: 'done' }];
		const count = table.taken[seat];
		return count ? [{ text: t('trick-games.tricks', { count }) }] : [];
	}
	const seats = $derived(
		order.map((seat): TableSeat => ({
			seat,
			number: seat + 1,
			name: name(seat),
			own: seat === mine,
			acting: table.waiting.includes(seat) || table.taker === seat || table.winners.includes(seat),
			marks: marksOf(seat)
		}))
	);

	const trickNumber = $derived(
		table.taken.reduce((a, b) => a + b, 0) + (over || table.phase === 'choose' ? 0 : 1)
	);
	const status = $derived.by(() => {
		const { round, rounds } = table;
		if (!over && table.phase !== 'choose')
			return rounds
				? t('trick-games.roundOfTrick', { round, rounds, trick: trickNumber })
				: t('trick-games.roundTrick', { round, trick: trickNumber });
		return rounds ? t('trick-games.roundOf', { round, rounds }) : t('trick-games.round', { round });
	});

	/** A game with powers or a pot keeps a line for them, in every round. */
	const hasNotes = $derived(
		rules.powers.cards.length > 0 || [rules, ...rules.twists].some(({ play }) => play?.pot)
	);
	/** The pot, and what powers have said of this trick. */
	const notes = $derived(
		[
			table.pot > 0 && t('trick-games.inPot', { count: table.pot }),
			table.reversed && t('trick-games.lowWins'),
			table.above && t('trick-games.above', { rank: rankName(rules, table.above) }),
			...table.lacks.map((suit) =>
				t('trick-games.lacks', {
					name: name(table.leader),
					suits: suitBy(rules, suit)?.many ?? suit
				})
			),
			table.must !== undefined &&
				table.must !== mine &&
				t('trick-games.must', { name: name(table.must) })
		]
			.filter(Boolean)
			.join(' · ')
	);
	const follow = $derived.by(() => {
		if (using)
			return t(
				power?.does.kind === 'swap'
					? 'trick-games.chooseSwap'
					: power?.does.kind === 'zero'
						? 'trick-games.chooseZero'
						: 'trick-games.chooseAny'
			);
		const { suit } = table;
		if (table.must === mine) return t('trick-games.playIt');
		if (!table.trick.length)
			return suit && me?.may.some((card) => suitOf(card) === suit)
				? t('trick-games.lead', { suit: suitName(rules, suit) })
				: t('trick-games.leadAny');
		return suit && me?.may.some((card) => suitOf(card) === suit)
			? t('trick-games.follow', { suit: suitName(rules, suit) })
			: t('trick-games.playAny');
	});

	/** What to do with the cards asked for, when they aren't for another player. */
	const tasked = $derived.by(() => {
		if (!task || !me) return '';
		const count = toPass;
		const { phase, using } = table;
		if (phase === 'aside') return t('trick-games.asideSome', { count });
		if (phase === 'show') return t('trick-games.showSuit');
		if (phase === 'pot') return t('trick-games.potSome', { count });
		if (using?.kind === 'force')
			return t('trick-games.forceWhich', { name: name(using.from ?? 0) });
		if (using?.kind === 'gather' && using.by === mine && !lent) return t('trick-games.putIn');
		if (now.cards.length === toPass && sends.length > 1) return t('trick-games.readyToPass');
		if (passNext === undefined) return '';
		return t('trick-games.passTo', {
			count: sends.length === 1 ? toPass : (sends.find((s) => s.to === passNext)?.count ?? 1),
			name: name(passNext)
		});
	});
	const taskButton = $derived.by(() => {
		const { phase, using } = table;
		if (phase === 'aside') return t('trick-games.setAside');
		if (phase === 'pot') return t('trick-games.toPot');
		if (phase === 'show')
			return picked
				? t('trick-games.show', { suit: suitName(rules, suitOf(picked)) })
				: t('trick-games.showNone');
		if (using?.kind === 'force')
			return picked
				? t('trick-games.choose', { rank: cardRank(rules, picked) })
				: t('trick-games.chooseNone');
		return t('trick-games.pass', { count: toPass });
	});
	/** What the power in use does, for everyone. */
	const used = $derived.by(() => {
		const { using } = table;
		if (!using) return '';
		const by = name(using.by);
		return using.from === undefined
			? t('trick-games.using.gather', { name: by })
			: t(`trick-games.using.${using.kind === 'take' ? 'take' : 'force'}`, {
					name: by,
					other: name(using.from)
				});
	});
	/** Nobody else goes on while the taker may still swap a card, but whoever runs the game. */
	const mayNext = $derived(mayGoOn && (hosting || trading || !table.trading));

	const left = $derived(onskip ? table.waiting.filter((seat) => seat !== mine) : []);
</script>

{#snippet waiting()}{t('trick-games.waitingFor', { names: names(table.waiting) })}{/snippet}

{#snippet label()}
	<p data-testid="trick-label">
		<span>
			{#if asksToShow}
				{t('trick-games.passDevice', { name: name(me!.seat) })}
			{:else if table.phase === 'choose'}
				{#if me?.offered}{t('trick-games.keepOne')}{:else}{@render waiting()}{/if}
			{:else if task}
				{tasked}
			{:else if table.phase !== 'play' && table.waiting.length}
				{@render waiting()}
			{:else if using}
				{follow}
			{:else if table.phase === 'play'}
				{#if myTurn}<b>{t('trick-games.yourTurn')}</b> {follow}
				{:else}{t('trick-games.toPlay', { name: names(table.waiting) })}{/if}
			{:else if table.phase === 'trick'}
				{#if trading && !covered}
					{t('trick-games.maySwap')}
				{:else if table.trading}
					{t('trick-games.theyMaySwap', { name: name(table.taker ?? 0) })}
				{:else}
					{table.taker === mine && !one
						? t('trick-games.youTakeIt')
						: t('trick-games.takesIt', { name: name(table.taker ?? 0) })}
				{/if}
			{:else if table.phase === 'done'}
				{t('word-games.wins', { names: names(table.winners) })}
			{:else}
				{t('trick-games.roundOver', { round: table.round })}
			{/if}
		</span>
	</p>
	{#if hasNotes}<p class="note" data-testid="trick-note">{notes}</p>{/if}
{/snippet}

{#snippet action()}
	{#if asksToShow}
		<Button variant="accent" data-testid="trick-show" onclick={() => (shownFor = mine)}
			>{t('trick-games.showCards', { name: name(me!.seat) })}</Button
		>
	{:else if me?.offered}
		<Button variant="accent" disabled={!now.power} onclick={() => now.power && onkeep(now.power)}
			>{now.power
				? t('trick-games.keep', { name: powerBy(now.power)?.name ?? '' })
				: t('trick-games.keepNone')}</Button
		>
	{:else if task}
		<Button
			variant="accent"
			disabled={now.cards.length !== toPass}
			onclick={() => onpass([...now.cards])}>{taskButton}</Button
		>
	{:else if using && table.phase === 'trick'}
		<Button variant="accent" disabled={!picked} onclick={() => picked && onpower({ card: picked })}
			>{picked
				? t('trick-games.swapFor', { rank: cardRank(rules, picked) })
				: t('trick-games.playCard')}</Button
		>
	{:else if table.phase === 'play' && me}
		<Button variant="accent" disabled={!picked} onclick={() => picked && onplay(picked, using)}
			>{picked
				? t('trick-games.play', { rank: cardRank(rules, picked) })
				: t('trick-games.playCard')}</Button
		>
	{:else if table.phase === 'trick'}
		{#if trading && covered}
			<Button onclick={() => (shownFor = mine)}>{t('trick-games.swapOne')}</Button>
		{/if}
		{#if trading && !covered && picked}
			<Button variant="accent" onclick={() => (swapping = moment)}
				>{t('trick-games.swapThe', { rank: cardRank(rules, picked) })}</Button
			>
		{:else}
			<Button disabled={!mayNext} onclick={onnext}>{t('trick-games.nextTrick')}</Button>
		{/if}
	{:else if table.phase === 'round'}
		<Button variant="accent" disabled={!mayGoOn} onclick={onnext}
			>{t('trick-games.nextRound')}</Button
		>
	{:else if table.phase === 'done' && hosting}
		<Button icon="add" onclick={onnewgame}>{t('word-games.newGame')}</Button>
	{/if}
{/snippet}

{#snippet offered()}
	<div class="offered">
		{#each me?.offered ?? [] as id (id)}
			{@const card = powerBy(id)}
			<button
				type="button"
				aria-pressed={now.power === id}
				data-testid="trick-offer-{id}"
				onclick={() => choose({ power: id })}><b>{card?.name}</b><span>{card?.about}</span></button
			>
		{/each}
	</div>
{/snippet}

{#snippet pointsView()}<TrickScore {table} />{@render goOnWithout()}{/snippet}

{#snippet hand(wide: boolean)}
	<!-- A wide table has these beside it. -->
	{#if !wide && (hasRoundText || rules.powers.cards.length)}
		<div class="chips">
			{#if hasRoundText}
				<Button variant="quiet" icon="script" onclick={() => (reading = 'round')}
					>{twist?.name ?? t('trick-games.roundCard')}</Button
				>
			{/if}
			{#if rules.powers.cards.length}
				<Button
					variant="quiet"
					icon="specialRule"
					disabled={!powers.length}
					aria-pressed={using}
					onclick={() => (using && mine !== undefined ? usePower(mine) : (reading = 'power'))}
					>{one ? t('trick-games.powers') : (power?.name ?? t('trick-games.power'))}</Button
				>
			{/if}
		</div>
	{/if}
	<TrickHand
		{rules}
		cards={covered || !me ? [] : lent ? task!.cards : me.hand}
		{size}
		{may}
		{chosen}
		onchoose={press}
		tag={sends.length > 1
			? (card) => {
					const to = goesTo(given.indexOf(card));
					return given.includes(card) && to !== undefined
						? t('trick-games.forPlayer', { name: name(to) })
						: undefined;
				}
			: undefined}
		{label}
		{action}
		instead={me?.offered && !covered ? offered : over && !wide ? score : undefined}
	/>
{/snippet}
{#snippet score()}<TrickScore {table} />{/snippet}

{#snippet down(at: number)}
	{@const seat = order[at]}
	{@const played = table.trick.filter((p) => p.seat === seat)}
	{#if played.length}
		<div class="played" class:takes={table.taker === seat} data-testid="trick-played-{seat}">
			{#each played as { card, zero }, i (i)}
				<span
					><PlayingCard
						{rules}
						card={card ?? (seat === mine && !covered ? me?.down : undefined)}
						{zero}
					/></span
				>
			{/each}
		</div>
	{:else if table.phase === 'play' && table.waiting.includes(seat)}
		<div class="empty"></div>
	{/if}
{/snippet}

{#snippet centre(wide: boolean)}
	{#if table.phase === 'pass'}
		{#if wide}<p class="who">{t('trick-games.everyonePasses')}</p>{/if}
		<p class="lead">
			{intl.list(table.sends.map(({ count, to }) => t(`trick-games.sends.${to}`, { count })))}
		</p>
	{:else if table.phase === 'aside' || table.phase === 'show' || table.phase === 'pot'}
		<p class="lead">{t(`trick-games.centre.${table.phase}`)}</p>
	{:else if table.phase === 'power'}
		<p class="lead" data-testid="trick-using">{used}</p>
	{:else if table.phase === 'done'}
		<p class="who" data-testid="trick-winner">
			{t('word-games.wins', { names: names(table.winners) })}
		</p>
	{:else if table.phase === 'round'}
		<p class="who">{t('trick-games.roundOver', { round: table.round })}</p>
	{/if}
{/snippet}

{#snippet roundText()}
	{#if twist}
		<PowerText kind={t('trick-games.roundCard')} name={twist.name} about={twist.about} />
	{/if}
	{#if showing}
		<TrickShown {rules} players={table.players} shown={table.shown} />
	{/if}
{/snippet}
{#snippet powerText()}
	{#each powers as { seat, card, ready } (seat)}
		<PowerText
			kind={one ? t('trick-games.powerOf', { name: name(seat) }) : t('trick-games.yourPower')}
			name={card.name}
			about={card.about}
		>
			<Button
				disabled={!ready}
				aria-pressed={using && seat === mine}
				data-testid="trick-use-{seat}"
				onclick={() => usePower(seat)}
				>{t(
					table.spent[seat]
						? 'trick-games.used'
						: using && seat === mine
							? 'trick-games.dontUse'
							: 'trick-games.use'
				)}</Button
			>
		</PowerText>
	{/each}
{/snippet}

<!-- The host's own: a player who has left. -->
{#snippet goOnWithout()}
	{#if onskip}
		<div class="actions">
			<Button variant="quiet" disabled={!left.length} onclick={onskip}
				>{t('trick-games.playFor', { name: names(left.length ? left : [table.leader]) })}</Button
			>
		</div>
	{/if}
{/snippet}

{#snippet turn()}
	{@render roundText()}
	{@render powerText()}
	{@render pointsView()}
{/snippet}

{#snippet powersView()}
	<ul class="powers" data-testid="trick-powers">
		{#each table.players as player, seat (seat)}
			{@const card = powerBy(table.powers[seat])}
			{#if card}
				<li>
					<PowerText
						kind={`${player} · ${t(table.spent[seat] ? 'trick-games.used' : 'trick-games.notUsed')}`}
						name={card.name}
						about={card.about}
					/>
				</li>
			{/if}
		{/each}
	</ul>
{/snippet}

<TableGameScreen
	testid={rules.id}
	features={tableFeatures(rules)}
	name={rules.name}
	{status}
	phase={over ? `over ${table.round}` : 'play'}
	{seats}
	{centre}
	{down}
	downWide={perTrick() === 2 ? 1.5 : 1}
	{hand}
	{turn}
	turnView={{ label: t('room.pane.table'), icon: 'grimoire' }}
	views={[
		{
			value: 'points',
			label: t('trick-games.points'),
			icon: 'achievement',
			content: pointsView,
			phoneOnly: true
		},
		...(rules.powers.cards.length
			? [
					{
						value: 'powers',
						label: t('trick-games.powers'),
						icon: 'specialRule' as const,
						content: powersView
					}
				]
			: [])
	]}
/>

<Dialog
	bind:open={() => reading !== undefined, (open) => !open && (reading = undefined)}
	title={reading === 'round' ? t('trick-games.roundCard') : t('trick-games.power')}
	titleHidden
>
	<div class="asked">
		{#if reading === 'round'}{@render roundText()}{:else}{@render powerText()}{/if}
	</div>
</Dialog>

<Dialog
	bind:open={() => !!asker, (open) => !open && (asking = undefined)}
	title={askedOf === 'name-leader'
		? t('trick-games.whoLeads')
		: askedOf === 'take'
			? t('trick-games.takeFrom')
			: askedOf === 'force'
				? t('trick-games.forceWhom')
				: t('trick-games.whichSuit', { name: name(table.leader) })}
>
	<div class="asked">
		{#if askedOf !== 'name-suit'}
			{#each table.players as player, seat (seat)}
				{#if askedOf === 'name-leader'}
					<Button onclick={() => answer({ seat })}>{player}</Button>
				{:else if seat !== asker?.seat}
					<Button disabled={!table.reach.includes(seat)} onclick={() => answer({ seat })}
						>{player}</Button
					>
				{/if}
			{/each}
		{:else}
			{#each rules.deck.suits as { id } (id)}
				<Button disabled={table.lacks.includes(id)} onclick={() => answer({ suit: id })}
					>{suitName(rules, id)}</Button
				>
			{/each}
		{/if}
	</div>
</Dialog>

<TrickSwap
	{rules}
	card={swapFor}
	wanted={me?.trades ?? []}
	onswap={ontrade}
	onclose={() => (swapping = undefined)}
/>

<style>
	p {
		margin: 0;
	}
	.note {
		min-height: 1lh;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	.chips {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
		gap: var(--space-2);
		padding: 0 var(--space-3) var(--space-2);
	}
	.played {
		display: flex;
		justify-content: center;
	}
	/* Two from one player: the second half over the first. */
	.played span {
		flex: none;
		width: 100%;
	}
	.played span + span {
		margin-left: -50%; /* overlap-ok: their second card lies on their first */
	}
	.takes span {
		outline: 0.2rem solid var(--accent);
		outline-offset: 0.1rem;
		border-radius: var(--radius-sm);
	}
	.empty {
		box-sizing: border-box;
		aspect-ratio: 5 / 7;
		border: 0.12rem dashed var(--accent);
		border-radius: var(--radius-sm);
	}
	.offered {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 20rem);
		gap: var(--space-2);
		align-self: stretch;
		width: 100%;
		justify-content: center;
	}
	.offered button {
		display: grid;
		align-content: start;
		gap: var(--space-1);
		padding: var(--space-2) var(--space-3);
		border: 0;
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
		color: var(--on-surface);
		font: inherit;
		text-align: start;
	}
	.offered button[aria-pressed='true'] {
		background: var(--surface-selected);
		box-shadow: 0 0 0 0.15rem var(--accent);
	}
	.offered span {
		font-size: 0.9rem;
	}
	.powers {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.asked {
		display: grid;
		gap: var(--space-2);
	}
</style>
