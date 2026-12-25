<script lang="ts">
	import type { Character, CharacterId } from '#lib/core/data/index.ts';
	import type { Seat } from '#lib/core/model/index.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import {
		looseReminders,
		type ReminderId,
		type ReminderInstance,
		type SeatId
	} from '#lib/core/model/index.ts';
	import { heldAbilitiesOf } from '#lib/core/rules/abilities/gained-abilities.ts';
	import { seatStats } from '#lib/core/model/player-stats.ts';
	import { madAsOf } from '#lib/core/rules/abilities/mad-as.ts';
	import { pretendTeam } from '#lib/core/rules/abilities/pretend.ts';
	import { votesWithoutToken } from '#lib/core/rules/day/voting.ts';
	import CharacterToken from '#lib/features/characters/CharacterToken.svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { RoomMap } from '#lib/ui/seating/room-map.ts';
	import type { SeatPoint } from '#lib/ui/seating/seat-layout.ts';
	import BoardReminderChip from '#lib/features/board/BoardReminderChip.svelte';
	import { reminderPlacing, seatIssues } from './board.ts';
	import { seatLabel } from '#lib/features/game/seat-label.ts';
	import { placedLook } from '#lib/features/board/reminders.ts';
	import ReminderTethers from '#lib/features/board/ReminderTethers.svelte';
	import { reminderStacks } from '#lib/features/board/board-stacks.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { boardLooks } from '#lib/features/board/board-looks.svelte.ts';
	import type { Grimoire } from './grimoire.svelte.ts';
	import type { NightWalk } from '#lib/features/grimoire/night/night-walk.svelte.ts';
	import type { ReminderDragging } from '#lib/features/board/reminder-drag.svelte.ts';
	import type { SeatArranging } from '#lib/features/board/seat-arranging.svelte.ts';
	import type { SeatHints } from '#lib/features/grimoire/seats/seat-hints.svelte.ts';
	import type { SeatPick } from './board.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SeatMarksSheet from '#lib/features/grimoire/seats/SeatMarksSheet.svelte';
	import SeatIssuesSheet from '#lib/features/grimoire/seats/SeatIssuesSheet.svelte';
	import StatsPopover from '#lib/features/grimoire/seats/StatsPopover.svelte';
	import SeatToken from '#lib/features/grimoire/seats/SeatToken.svelte';
	import RoomMapLayer from '#lib/features/board/RoomMapLayer.svelte';
	import {
		remindersBeside,
		trueCharacterMarks
	} from '#lib/features/grimoire/seats/true-character-marks.ts';

	type SeatPart = 'note' | 'nominate' | 'avatar';

	/**
	 * The ring on the board: each seat's token, its reminders with their tethers, the reminders
	 * that belong to no one, and the spots where a new seat can go. Where each sits is worked out
	 * by the board; this draws them and hands taps and drags back.
	 */
	interface Props {
		grimoire: Grimoire;
		/** Each seat's place, in seating order (percent of the board). */
		shown: readonly SeatPoint[];
		/** Each seat's reminders' places, in seating order. */
		fan: readonly SeatPoint[][];
		size: number;
		chip: number;
		boardSize: { width: number; height: number };
		/** The room as it is drawn on this board. */
		map: RoomMap;
		seatArr: SeatArranging;
		remDrag: ReminderDragging;
		hints: SeatHints;
		nw: NightWalk;
		watching: boolean;
		/** Characters this game allows off the script. */
		offScriptOk: ReadonlySet<CharacterId>;
		nightNumbers?: { first: Map<CharacterId, number>; other: Map<CharacterId, number> };
		nominations: (seatId: SeatId) => { made?: boolean; received: boolean } | undefined;
		heldSeat: SeatId | undefined;
		/** A Fabled or Loric's reminder, while it is dragged. */
		heldDrag: ReminderInstance | undefined;
		/** The board token in hand, drawn over the tokens beside it. */
		heldReminder?: ReminderId;
		/** `pending`: the names already placed at that spot and not added yet (late players). */
		placeSpots: readonly {
			position: number;
			at: SeatPoint;
			label: string;
			pending?: readonly string[];
		}[];
		onPlace: (position: number) => void;
		onSeat: (seatId: SeatId, part?: SeatPart) => void;
		onReminder: (seatId: SeatId, reminderId: ReminderId) => void;
		onLooseReminder: (reminderId: ReminderId) => void;
		/**
		 * The board is asking for a seat (BankAsk: the day's Execution, the check of the deal):
		 * the seats picked so far are marked, those in `glow` glow, and a tap anywhere on a seat
		 * picks it.
		 */
		pick?: SeatPick;
	}

	let {
		grimoire,
		shown,
		fan,
		size,
		chip,
		boardSize,
		map,
		seatArr,
		remDrag,
		hints,
		nw,
		watching,
		offScriptOk,
		nightNumbers,
		nominations,
		heldSeat,
		heldDrag,
		heldReminder,
		placeSpots,
		onPlace,
		onSeat,
		onReminder,
		onLooseReminder,
		pick
	}: Props = $props();

	const game = $derived(grimoire.game);
	const characters = $derived(grimoire.open.characters);
	const seats = $derived(game.seating.map((id) => game.seats[id]));
	/**
	 * The abilities each seat holds without their tokens (the Boffin's good character), in
	 * seating order: in the seat's bottom-right pill, or Vanilla, beside the seat as the wiki
	 * runs it (Board looks).
	 */
	const vanilla = $derived(boardLooks.current.abilityLook === 'vanilla');
	const held = $derived(
		seats.map((seat) =>
			heldAbilitiesOf(game, seat.seatId, characters).flatMap(({ characterId, works }) => {
				const as = characters.get(characterId);
				return as ? [{ character: as, works }] : [];
			})
		)
	);
	/**
	 * Each seat's "Is The …" reminders sit in its pill, not beside it, unless the big token shows
	 * reminders only (Theme › Board, Big token shows). With 'truth' the big token is who the
	 * player really is and the pill shows what they believe, marked ?; with 'believed' the big
	 * token is the one they were given and the pill shows who they really are, marked = (Trevor,
	 * 2026-11-03; 2026-10-31, small token Option A).
	 */
	const bigToken = $derived(boardLooks.current.bigToken);
	/** The seat whose small tokens are said in words (SeatMarksSheet), by seating index. */
	let marksOf = $state<number | undefined>();
	/** The sheet's title, as the seat sheet's: the player's name, or "Seat N". */
	const marksSeat = $derived(marksOf === undefined ? undefined : seats[marksOf]);
	const marksTitle = $derived(
		marksSeat ? (marksSeat.playerName ?? t('common.seat', { number: (marksOf ?? 0) + 1 })) : ''
	);
	/** What is wrong with each seat (the top-middle mark), and the seat whose issues are open. */
	const issues = $derived(
		seats.map((seat) => seatIssues(seat, game.script, characters, offScriptOk))
	);
	let issuesOf = $state<number | undefined>();
	const issuesSeat = $derived(issuesOf === undefined ? undefined : seats[issuesOf]);
	const issuesTitle = $derived(
		issuesSeat ? (issuesSeat.playerName ?? t('common.seat', { number: (issuesOf ?? 0) + 1 })) : ''
	);
	/** The seat whose stats are being changed, opened by pressing them. */
	let statsAt = $state.raw<{ seatId: SeatId; anchor: HTMLElement }>();
	const truthsInPill = $derived(bigToken !== 'reminders');
	/**
	 * Each seat's reminders as stacks (board-stacks.ts): a run's tokens, and with "Stack
	 * duplicate reminders" the same reminder twice, are one token with a count. `beside` is each
	 * stack's top, the one a tap or drag takes.
	 */
	const stacks = $derived(
		seats.map((seat) =>
			reminderStacks(
				remindersBeside(seat, characters, bigToken),
				(id) => characters.get(id),
				preferences.current.assistance.stackReminders
			)
		)
	);
	const beside = $derived(stacks.map((row) => row.map((stack) => stack.at(-1)!)));
	/** Who each seat of the Storyteller's fake evil team pretends to be (M26), in the pill. */
	const pretends = $derived(
		new Map(pretendTeam(game, characters).map((p) => [p.seatId, characters.get(p.characterId)]))
	);
	const truths = $derived(
		seats.map((seat) => (truthsInPill ? trueCharacterMarks(seat, characters) : []))
	);
	/**
	 * Whom each player is mad as (`madAs`, M36), marked ! in the pill while it shows truths (not
	 * with Reminders only, where the tokens say it).
	 */
	const madAs = $derived(
		seats.map((seat) =>
			truthsInPill
				? madAsOf(game, seat.seatId, characters).flatMap((m) => {
						const character = characters.get(m.characterId);
						// A tap opens the token when it is on this seat (not the Pixie's, on the Townsfolk).
						const own = seat.reminders.some((r) => r.reminderId === m.reminderId);
						return character ? [{ character, ...(own ? { reminderId: m.reminderId } : {}) }] : [];
					})
				: []
		)
	);
	/** Where the dragged reminder sits in a seat's row, when it is that seat's. */
	function liftedIndex(row: readonly { reminderId: string }[]): number | undefined {
		const k = row.findIndex((r) => r.reminderId === remDrag.drag?.reminderId);
		return k < 0 ? undefined : k;
	}
	/** The big token: who the player really is, with 'truth', else the token they were given. */
	function bigTokenOf(seat: Seat, i: number): Character | undefined {
		const truly = bigToken === 'truth' ? truths[i][0] : undefined;
		if (truly) return truly.character;
		return seat.characterId ? characters.get(seat.characterId) : undefined;
	}
	/** With 'truth': what the player believes they are (their token), marked ? in the pill. */
	function believesOf(seat: Seat, i: number) {
		const truly = bigToken === 'truth' ? truths[i][0] : undefined;
		const token = seat.characterId ? characters.get(seat.characterId) : undefined;
		return truly && token ? { character: token, reminderId: truly.reminder.reminderId } : undefined;
	}
</script>

<!-- Each seat's line to its reminders, by the Storyteller's "Reminder lines" choice (Trevor,
     2026-10-29); none for loose reminders. While one is dragged, every other line stays
     (Trevor, 2026-11-18). -->
<!-- The room map, under everything else on the ring (plan M105). -->
<RoomMapLayer
	{map}
	board={boardSize}
	seats={seats.length}
	room={seatArr.arranging && !watching ? seatArr.room : undefined}
	hold={seatArr.arranging || watching ? undefined : seatArr.room}
	target={seatArr.spotTarget}
	{size}
/>
<ReminderTethers
	seats={seats.map((seat, i) => ({
		at: shown[i],
		spots: fan[i] ?? [],
		held: heldSeat === seat.seatId,
		lifted: liftedIndex(beside[i])
	}))}
	board={boardSize}
	{size}
	{chip}
	mode={boardLooks.current.reminderLines}
/>

{#each seats as seat, i (seat.seatId)}
	{@const at = shown[i]}
	<div
		class="slot"
		class:dragging={seatArr.drag?.seatId === seat.seatId}
		class:front={seatArr.front === seat.seatId}
		style:left="{at.x}%"
		style:top="{at.y}%"
		onpointerdown={(event) => seatArr.dragStart(event, seat.seatId, at)}
		onpointermove={(event) => seatArr.dragMove(event)}
		onpointerup={(event) => seatArr.dragEnd(event)}
		onpointercancel={() => seatArr.dragCancel()}
		onkeydown={(event) => seatArr.nudge(event, seat.seatId, at)}
		role="presentation"
	>
		<SeatToken
			{seat}
			number={i + 1}
			character={bigTokenOf(seat, i)}
			believes={believesOf(seat, i)}
			madAs={madAs[i]}
			{size}
			nightNumbers={nightNumbers && seat.characterId
				? {
						first: nightNumbers.first.get(seat.characterId),
						other: nightNumbers.other.get(seat.characterId)
					}
				: undefined}
			issues={issues[i]}
			nominations={nominations(seat.seatId)}
			stats={seatStats(game, seat)}
			tokenFreeVotes={votesWithoutToken(game, seat.seatId, characters)}
			heldAbilities={vanilla ? [] : held[i]}
			trueCharacters={bigToken === 'believed' ? truths[i] : []}
			pretends={pretends.get(seat.seatId)}
			dropTarget={seatArr.reorderTarget === seat.seatId ||
				(remDrag.drag !== undefined &&
					remDrag.drag.target === seat.seatId &&
					remDrag.drag.from !== seat.seatId) ||
				hints.tray.target === seat.seatId ||
				!!pick?.picked.includes(seat.seatId)}
			dragFrom={remDrag.drag !== undefined && remDrag.drag.from === seat.seatId}
			misfit={hints.misfits.has(seat.seatId)}
			role={pick
				? pick.glow?.includes(seat.seatId)
					? 'target'
					: undefined
				: hints.role(seat.seatId)}
			onTap={(part) =>
				!seatArr.arranging &&
				(pick
					? pick.onPick(seat.seatId)
					: part === 'marks'
						? (marksOf = i)
						: part === 'issues'
							? (issuesOf = i)
							: onSeat(seat.seatId, part))}
			onStats={pick || watching || seatArr.arranging
				? undefined
				: (anchor) => (statsAt = { seatId: seat.seatId, anchor })}
			onHold={seatArr.arranging || watching ? undefined : (on) => on && seatArr.held(seat.seatId)}
			onGhostVote={() =>
				!seatArr.arranging &&
				!watching &&
				grimoire.run({
					type: seat.ghostVoteUsed ? 'RestoreGhostVote' : 'SpendGhostVote',
					seatId: seat.seatId
				})}
		/>
	</div>
{/each}

{#each seats as seat, i (seat.seatId)}
	{#if beside[i].length > 0}
		{@const at = fan[i]}
		{#each beside[i] as reminder, k (reminder.reminderId)}
			{@const dragged = remDrag.drag?.reminderId === reminder.reminderId}
			<BoardReminderChip
				look={placedLook(reminder, characters)}
				count={stacks[i][k].length}
				at={dragged ? remDrag.drag!.at : at[k]}
				{...reminderPlacing(game, reminder, characters)}
				size={chip}
				disabled={seatArr.arranging}
				seatNumber={i + 1}
				ariaSeat={seatLabel(game, seat.seatId)}
				onHeldSeat={heldSeat === seat.seatId}
				dragging={dragged}
				inHand={heldReminder === reminder.reminderId}
				extra={hints.extras.has(reminder.reminderId)}
				now={nw.isStepReminder(reminder)}
				onTap={() => onReminder(seat.seatId, reminder.reminderId)}
				onDrag={watching
					? undefined
					: (x, y, end) => remDrag.move(reminder.reminderId, seat.seatId, x, y, end)}
				onCancel={() => remDrag.cancel()}
			/>
		{/each}
	{/if}
{/each}

<!-- Vanilla: each held ability's token beside its seat, after the seat's reminders (the
     board's fan leaves it a place). Tapping it opens the seat, where the ability is changed. -->
{#if vanilla}
	{#each seats as seat, i (seat.seatId)}
		{#each held[i] as { character: as, works }, j (as.id)}
			{@const spot = fan[i]?.[beside[i].length + j] ?? shown[i]}
			<button
				type="button"
				class="held-token"
				data-testid="held-token"
				data-seat={i + 1}
				data-off={works ? undefined : ''}
				style:left="{spot.x}%"
				style:top="{spot.y}%"
				title={works ? `Holds the ${as.name} ability` : `Holds the ${as.name} ability (not now)`}
				disabled={seatArr.arranging || watching}
				onclick={() => onSeat(seat.seatId)}><CharacterToken character={as} size={chip} /></button
			>
		{/each}
	{/each}
{/if}

<!-- Reminders that belong to no one, where they were put down (Trevor, 2026-10-17): only an
     older build made them (Trevor, 2026-10-31: no "Stay where dropped"), marked until each goes on
     a seat. -->
{#each looseReminders(game) as reminder, k (reminder.reminderId)}
	{@const dragged = remDrag.drag?.reminderId === reminder.reminderId}
	<BoardReminderChip
		look={placedLook(reminder, characters)}
		at={dragged
			? remDrag.drag!.at
			: (grimoire.reminderSpots[reminder.reminderId] ?? { x: 12 + 8 * (k % 4), y: 80 })}
		{...reminderPlacing(game, reminder, characters)}
		size={chip}
		disabled={seatArr.arranging}
		loose
		dragging={dragged}
		inHand={heldReminder === reminder.reminderId}
		extra={hints.extras.has(reminder.reminderId)}
		unassigned
		now={nw.isStepReminder(reminder)}
		onTap={() => onLooseReminder(reminder.reminderId)}
		onDrag={watching
			? undefined
			: (x, y, end) => remDrag.move(reminder.reminderId, undefined, x, y, end)}
		onCancel={() => remDrag.cancel()}
	/>
{/each}
<!-- A Fabled or Loric's reminder follows the finger while it is dragged. -->
{#if heldDrag}
	<BoardReminderChip
		look={placedLook(heldDrag, characters)}
		at={remDrag.drag!.at}
		size={chip}
		disabled
		dragging
		ghost
		onTap={() => {}}
	/>
{/if}

{#each placeSpots as spot (spot.position)}
	<button
		type="button"
		class="place-spot"
		style:left="{spot.at.x}%"
		style:top="{spot.at.y}%"
		aria-label={spot.label}
		onclick={() => onPlace(spot.position)}><Icon name="add" /></button
	>
	{#if spot.pending?.length}
		<span
			class="place-pending"
			data-testid="place-pending"
			style:left="{spot.at.x}%"
			style:top="{spot.at.y}%"
			>{#each spot.pending as name, i (i)}<PlayerBadge {name} />{/each}</span
		>
	{/if}
{/each}

<!-- A seat's small tokens in words, opened by tapping its pill (Trevor, 2026-11-03). -->
{#if marksOf !== undefined && seats[marksOf]}
	{@const seat = seats[marksOf]}
	{@const k = marksOf}
	<SeatMarksSheet
		bind:open={() => marksOf !== undefined, (open) => !open && (marksOf = undefined)}
		title={marksTitle}
		abilities={vanilla ? [] : held[k]}
		custom={seat.customAbilities ?? []}
		truths={bigToken === 'believed'
			? truths[k].map(({ reminder, character }) => ({ character, reminderId: reminder.reminderId }))
			: []}
		believes={believesOf(seat, k)}
		madAs={madAs[k]}
		pretends={pretends.get(seat.seatId)}
		onReminder={(reminderId) => onReminder(seat.seatId, reminderId)}
	/>
{/if}

<!-- A player's stats, opened by pressing the numbers under their name (Trevor, 2026-12-24). -->
<StatsPopover {grimoire} bind:at={statsAt} />

<!-- What is wrong with a seat, opened by tapping its warning mark (Trevor, 2026-11-15). -->
{#if issuesOf !== undefined && seats[issuesOf]}
	<SeatIssuesSheet
		bind:open={() => issuesOf !== undefined, (open) => !open && (issuesOf = undefined)}
		title={issuesTitle}
		issues={issues[issuesOf]}
		{characters}
	/>
{/if}

<style>
	.slot {
		position: absolute;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 0;
		height: 0;
	}
	:global(:is(.arranging, .loose)) .slot {
		cursor: grab;
	}
	/* Above the other seats, still under the reminders (later in the page). */
	.slot.front {
		z-index: var(--z-above);
	}
	.slot.dragging {
		z-index: var(--z-above-2);
		cursor: grabbing;
	}
	/* A held seat lifts and everything else on the board darkens (Trevor, 2026-10-26). */
	:global(.holding) .slot.dragging {
		scale: 1.12;
	}
	:global(.holding) .slot:not(.dragging),
	:global(.holding .tethers line:not(.held)) {
		opacity: 0.35;
		transition: opacity var(--duration-fast);
	}
	.held-token {
		position: absolute;
		z-index: var(--z-above);
		display: grid;
		place-items: center;
		min-width: var(--tap-target);
		min-height: var(--tap-target);
		padding: 0;
		translate: -50% -50%;
		border: 0;
		border-radius: 50%;
		background: none;
		cursor: pointer;
	}
	/* Not now: faded and struck through, as in the pill, so it never rests on colour alone. */
	.held-token[data-off] > :global(*) {
		opacity: 0.4;
	}
	.held-token[data-off]::before {
		content: '';
		position: absolute;
		z-index: var(--z-above);
		width: 90%;
		height: calc(0.15 * var(--u));
		background: var(--on-surface);
		rotate: -45deg;
	}
	:global(.holding) .held-token {
		opacity: 0.35;
	}
	.place-spot {
		position: absolute;
		z-index: var(--z-above-3);
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		translate: -50% -50%;
		border: 2px dashed var(--accent);
		border-radius: 50%;
		background: var(--surface-raised);
		color: var(--accent);
		cursor: pointer;
	}
	/* Who already goes there, just under the spot, so another late player can sit beside them. */
	.place-pending {
		position: absolute;
		z-index: var(--z-above-3);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-1);
		translate: -50% calc(var(--tap-target) / 2 + var(--space-1));
		pointer-events: none;
	}
	.place-spot:hover {
		background: var(--surface-selected);
	}
</style>
