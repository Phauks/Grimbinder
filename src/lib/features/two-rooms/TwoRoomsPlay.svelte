<script lang="ts">
	import type { RoundClock } from '#lib/core/word-games/table.ts';
	import type {
		Prediction,
		RoomIndex,
		TwoRoomsAction,
		TwoRoomsSeatView,
		TwoRoomsTableView
	} from '#lib/core/two-rooms/two-rooms.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import HoldToSee from '#lib/ui/primitives/HoldToSee.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import WordClock from '#lib/features/word-games/WordClock.svelte';
	import WordGameScreen from '#lib/features/word-games/WordGameScreen.svelte';
	import CardFace from './CardFace.svelte';
	import TwoRoomsResult from './TwoRoomsResult.svelte';
	import { predictionName } from './two-rooms-text.ts';

	/**
	 * Two Rooms and a Boom on one player's phone (Trevor, 2026-12-18: picked "Each player's
	 * phone"): their card to hold and to show, their room and its leader, the clock, and the
	 * leaders' hostages. The room server sends only what this seat may see (core/party); a phone
	 * that joined after the deal watches the table with no card.
	 */
	interface Props {
		table: TwoRoomsTableView;
		mine?: TwoRoomsSeatView;
		/** When `table` arrived on this phone: its clock counts on from then. */
		received: number;
		hosting: boolean;
		act: (action: TwoRoomsAction) => void;
		onnewgame: () => void;
	}

	let { table, mine, received, hosting, act, onnewgame }: Props = $props();

	const room = $derived<RoomIndex>(mine?.room ?? 0);
	const members = $derived(table.rooms.flatMap((r, seat) => (r === room ? [seat] : [])));
	const leader = $derived(table.leaders[room]);
	const leading = $derived(mine !== undefined && leader === mine.seat);
	const others = $derived(members.filter((seat) => seat !== mine?.seat));
	const clock = $derived<RoundClock>(
		table.clock.running ? { left: table.clock.left, since: received } : { left: table.clock.left }
	);
	const pointing = (seat: number) =>
		table.points.filter((p, s) => p === seat && table.rooms[s] === room).length;

	/** The card held up to another player, or only its colour; none while it's in the hand. */
	let showing = $state<'card' | 'colour'>();
	let held = $state(false);
	let hostages = $state<number[]>([]);
	let answer = $state<Prediction>('blue');
	// Each round's leader picks afresh. The round is read by itself: the room sends a new table
	// each time anyone acts, and the other leader's hostages must not undo this one's pick.
	const round = $derived(table.round);
	$effect(() => {
		void round;
		hostages = [];
	});

	const pills = $derived([
		...(table.phase === 'done'
			? [t('two-rooms.gameOver')]
			: [t('two-rooms.round', { number: table.round + 1, count: table.rounds })]),
		...(table.phase === 'swap' ? [t('two-rooms.hallway')] : []),
		...(mine ? [t('two-rooms.room', { number: room + 1 })] : [t('two-rooms.watching')]),
		...(table.phase === 'done' ? [] : [t('two-rooms.hostages', { count: table.hostages[room] })])
	]);
	const nameOf = (seat: number | null) => (seat === null ? '' : (table.names[seat] ?? ''));
	const seatOptions = (seats: number[]) => [
		{ value: '', label: t('two-rooms.nobody') },
		...seats.map((seat) => ({ value: String(seat), label: table.names[seat] }))
	];

	function pick(seat: number, on: boolean) {
		hostages = on ? [...hostages, seat] : hostages.filter((s) => s !== seat);
	}
</script>

{#if showing && mine}
	<!-- Held up to one other player: the whole screen is the card or its colour. -->
	<WordGameScreen testid="two-rooms" phase="showing" {pills}>
		<div class="card">
			<CardFace card={mine.card} team={mine.team} colourOnly={showing === 'colour'} big />
		</div>
		<div class="actions">
			<Button variant="accent" onclick={() => (showing = undefined)}>{t('two-rooms.hide')}</Button>
		</div>
	</WordGameScreen>
{:else if table.phase === 'done'}
	<WordGameScreen testid="two-rooms" phase="done" {pills}>
		<TwoRoomsResult {table} />
		{#if hosting}
			<div class="actions">
				<Button variant="accent" icon="add" onclick={onnewgame}>{t('two-rooms.newGame')}</Button>
			</div>
		{/if}
	</WordGameScreen>
{:else}
	<WordGameScreen testid="two-rooms" phase={table.phase} {pills}>
		{#if table.phase === 'round' || table.phase === 'ready'}
			<WordClock {clock} ontimeup={() => act({ type: 'time-up' })} testid="two-rooms-clock" />
		{/if}

		{#if table.phase === 'swap'}
			{#each [0, 1] as const as r (r)}
				<p class="lead">{t('two-rooms.sends', { number: r + 1 })}</p>
				<p class="who" data-testid="two-rooms-sends-{r + 1}">
					{#each table.picks?.[r] ?? [] as seat (seat)}<PlayerBadge
							name={table.names[seat]}
						/>{/each}
				</p>
			{/each}
		{:else}
			<PageSection title={t('two-rooms.room', { number: room + 1 })} level={3}>
				<ul class="names" data-testid="two-rooms-room">
					{#each members as seat (seat)}
						<li>
							<PlayerBadge name={table.names[seat]} />
							{#if seat === leader}<span class="mark">{t('two-rooms.leader')}</span>{/if}
							{#if table.phase === 'round' && pointing(seat)}
								<span class="count">{t('two-rooms.pointing', { count: pointing(seat) })}</span>
							{/if}
						</li>
					{/each}
				</ul>
			</PageSection>
		{/if}

		{#if mine && leader === null && table.phase !== 'swap' && table.phase !== 'predict'}
			<!-- Another player names the room's first leader; nobody names themselves. -->
			<Select
				label={t('two-rooms.chooseLeader')}
				value=""
				options={seatOptions(others)}
				onChange={(v) => v !== '' && act({ type: 'appoint', seat: Number(v) })}
				testid="two-rooms-appoint"
			/>
		{:else if mine && table.phase === 'round' && clock.since !== undefined}
			<Select
				label={t('two-rooms.newLeader')}
				value={table.points[mine.seat] === null ? '' : String(table.points[mine.seat])}
				options={seatOptions(others)}
				onChange={(v) => act({ type: 'point', seat: v === '' ? null : Number(v) })}
				testid="two-rooms-point"
			/>
		{/if}

		{#if table.phase === 'pick'}
			{#if leading && !mine?.picks}
				<p class="who">{t('two-rooms.pickHostages', { count: table.hostages[room] })}</p>
				<div class="pick" data-testid="two-rooms-pick">
					{#each others as seat (seat)}
						<Toggle
							label={table.names[seat]}
							checked={hostages.includes(seat)}
							onChange={(on) => pick(seat, on)}
						/>
					{/each}
				</div>
			{:else if leader === null}
				<p class="lead">{t('two-rooms.noLeader')}</p>
			{:else if !mine?.picks}
				<p class="lead">{t('two-rooms.picking', { name: nameOf(leader) })}</p>
			{:else}
				<p class="lead">{t('two-rooms.sends', { number: room + 1 })}</p>
				<p class="who">
					{#each mine.picks as seat (seat)}<PlayerBadge name={table.names[seat]} />{/each}
				</p>
			{/if}
		{:else if table.phase === 'predict'}
			{#if mine?.predicts && !mine.prediction}
				<p class="who">{t('two-rooms.predict')}</p>
				<ChoiceGroup
					label={t('two-rooms.predict')}
					hideLabel
					value={answer}
					options={(['blue', 'red', 'none'] as const).map((v) => ({
						value: v,
						label: predictionName(v)
					}))}
					onChange={(v) => (answer = v)}
				/>
			{:else}
				<p class="lead">{t('two-rooms.predicting')}</p>
			{/if}
		{:else if table.phase === 'swap' && leading && mine && table.sent[mine.room]}
			<p class="lead">
				{t('two-rooms.waitingFor', { name: nameOf(table.leaders[(1 - room) as RoomIndex]) })}
			</p>
		{/if}

		{#if mine && table.phase !== 'predict'}
			<div class="card">
				<HoldToSee label={t('two-rooms.holdCard')} bind:held testid="two-rooms-hold">
					<CardFace card={mine.card} team={mine.team} />
				</HoldToSee>
			</div>
		{/if}

		<div class="actions" class:two={table.phase === 'round' && !!mine}>
			{#if table.phase === 'ready' && hosting}
				<Button variant="accent" onclick={() => act({ type: 'begin' })}
					>{t('two-rooms.begin')}</Button
				>
			{:else if table.phase === 'round' && mine}
				<Button disabled={!table.colourShare} onclick={() => (showing = 'colour')}
					>{t('two-rooms.showColour')}</Button
				>
				<Button variant="accent" onclick={() => (showing = 'card')}
					>{t('two-rooms.showCard')}</Button
				>
			{:else if table.phase === 'pick' && leading && !mine?.picks}
				<Button
					variant="accent"
					disabled={hostages.length !== table.hostages[room]}
					onclick={() => act({ type: 'hostages', seats: hostages })}
					>{t('two-rooms.sendHostages')}</Button
				>
			{:else if table.phase === 'swap' && leading && mine && !table.sent[mine.room]}
				<Button variant="accent" onclick={() => act({ type: 'send' })}>{t('two-rooms.swap')}</Button
				>
			{:else if table.phase === 'predict' && mine?.predicts && !mine.prediction}
				<Button variant="accent" onclick={() => act({ type: 'predict', team: answer })}
					>{t('two-rooms.lockIn')}</Button
				>
			{/if}
		</div>
	</WordGameScreen>
{/if}

<style>
	.card {
		display: grid;
		place-items: center;
		min-height: 30dvh;
	}
	.names {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.names li {
		display: inline-flex;
		gap: var(--space-1);
		align-items: center;
	}
	.mark {
		font-size: 0.8rem;
		color: var(--accent);
	}
	.count {
		font-size: 0.8rem;
		color: var(--on-surface-muted);
	}
	.pick {
		display: grid;
		gap: var(--space-1);
	}
	.who {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
