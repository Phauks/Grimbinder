<script lang="ts">
	import { isExiled } from '#lib/core/model/late-players.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import AbilityText from '#lib/features/characters/AbilityText.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CharacterHistoryDialog from '#lib/features/grimoire/CharacterHistoryDialog.svelte';
	import GainAbilityDialog from '#lib/features/grimoire/GainAbilityDialog.svelte';
	import { allowedOffScriptIn, playedRules } from '#lib/features/modes/game-mode.ts';
	import { noPlayerSeats, seatMayVote, speakingLeft } from '#lib/core/modes/index.ts';
	import type { SpokeHow } from '#lib/core/model/index.ts';
	import NominationChooser from '#lib/features/grimoire/NominationChooser.svelte';
	import { seatCharacterLine, seatName } from '#lib/features/game/seat-label.ts';
	import type { Character, CharacterId } from '#lib/core/data/index.ts';
	import type { ReminderId, SeatId } from '#lib/core/model/index.ts';
	import ShowToPlayer from '#lib/features/show/ShowToPlayer.svelte';
	import { characterJinxes } from '#lib/features/game/game-jinxes.ts';
	import { officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { abilityGivers } from '#lib/core/rules/abilities/gained-abilities.ts';
	import { abilityState } from '#lib/core/rules/abilities/ability.ts';
	import { borrowedAbilitiesOf } from '#lib/core/rules/abilities/borrowed-abilities.ts';
	import { madAsOf } from '#lib/core/rules/abilities/mad-as.ts';
	import {
		mayNominate,
		seatNominations,
		type NominationPair
	} from '#lib/core/rules/day/nominations.ts';
	import { deadVote, votesWithoutToken } from '#lib/core/rules/day/voting.ts';
	import { type ImpairmentReason } from '#lib/core/data/parts/impairs.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import MarkedCharacterRows, {
		type Relation
	} from '#lib/features/characters/MarkedCharacterRows.svelte';
	import CharacterDialog from '#lib/features/characters/CharacterDialog.svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { causeLabel, isOrphan, reminderPlacing } from '#lib/features/grimoire/board.ts';
	import StatRows from './StatRows.svelte';
	import SeatStatus from './SeatStatus.svelte';
	import SeatMenu from './SeatMenu.svelte';
	import SeatCharacterFlow from './SeatCharacterFlow.svelte';
	import SeatBadge from '#lib/features/board/SeatBadge.svelte';
	import TableCheck from '#lib/features/grimoire/TableCheck.svelte';
	import ChangeList from '#lib/ui/primitives/ChangeList.svelte';
	import SeatNameField from './SeatNameField.svelte';
	import SeatNameSuggestions from './SeatNameSuggestions.svelte';
	import { SeatNameEdit } from './seat-name-edit.svelte.ts';
	import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
	import { seatChanges } from '#lib/features/grimoire/history.ts';
	import DeadBadge from '#lib/ui/seating/DeadBadge.svelte';
	import { boardLooks } from '#lib/features/board/board-looks.svelte.ts';
	import { placedLook, tokenLabel } from '#lib/features/board/reminders.ts';
	import BoardReminder from '#lib/features/board/BoardReminder.svelte';
	import ReminderTokenRow from '#lib/features/board/ReminderTokenRow.svelte';
	import SavantSheet from '#lib/features/savant/SavantSheet.svelte';
	import NoteSheet from '#lib/features/day/NoteSheet.svelte';
	import { LiveDay } from '#lib/features/day/live-day.svelte.ts';
	import { dayClaim } from '#lib/core/rules/day/day-claims.ts';
	import { pretendChoices, pretendTeamSource } from '#lib/core/rules/abilities/pretend.ts';
	import { takesVoteTokens } from '#lib/core/rules/day/vote-weights.ts';
	import VoteTokens from '#lib/features/grimoire/VoteTokens.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { nominationsTracked } from '#lib/features/nomination-vote/phone-votes.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { playersDialog } from '#lib/features/room/players-dialog.svelte.ts';

	const call = gameCallOf();
	interface Props {
		open: boolean;
		grimoire: Grimoire;
		seatId: SeatId | undefined;
		/** It is the day, so players may be nominated (Trevor, 2026-12-23). */
		byDay: boolean;
		/** Opens the alignment draw for a seat, kept by the board (Trevor, 2026-10-19). */
		onDraw?: (seatId: SeatId) => void;
		/** Edits this player's notes, which live in the board's Notes sheet. */
		onNotes?: (seatId: SeatId) => void;
		/** One of the seat's reminders tapped: its own dialog (ReminderDialog, the board's). */
		onReminder?: (reminderId: ReminderId) => void;
		/** A nomination was recorded or changed: special rules may act on it (NominationAsk). */
		onNominated?: (nomination: NominationPair) => void;
		/**
		 * Executed from a living seat's status during the day: the same as the day's Execution
		 * (Trevor, 2026-10-23), so the board asks and ends the day. False when it isn't the day
		 * and the board left it to the seat, which logs the execution only.
		 */
		onExecute?: (seatId: SeatId) => boolean;
	}

	let {
		open = $bindable(),
		grimoire,
		seatId,
		byDay,
		onDraw,
		onNotes,
		onReminder,
		onNominated,
		onExecute
	}: Props = $props();

	const game = $derived(grimoire.game);
	/** Characters a special rule put in play from off the script, not flagged (+1). */
	const offScriptOk = $derived(allowedOffScriptIn(game));
	/**
	 * A rule's seat no one plays (The Ballad of Seat 7): any seat may be it (Trevor,
	 * 2026-11-12), marked from its ⋯, and the Storyteller notes when they speak for it.
	 */
	const seatsRule = $derived(
		playedRules(game).find((r) => r.setup.seats?.kind === 'storyteller-seat')?.setup.seats
	);
	const noPlayer = $derived(
		!!seatId && !!seatsRule && noPlayerSeats(game, seatsRule).includes(seatId)
	);
	const speakWays = $derived<('once' | SpokeHow)[]>(
		seatsRule?.speaks === 'private-and-public'
			? ['private', 'public']
			: seatsRule?.speaks === 'once-per-game'
				? ['once']
				: []
	);
	const speakLeft = $derived(seatId && noPlayer ? speakingLeft(game, seatId, seatsRule) : []);
	function setNoPlayer(on: boolean) {
		if (!seatId) return;
		// One seat at a time (the rule's count): marking this one unmarks the rest.
		if (on && seatsRule?.count === 1)
			for (const other of noPlayerSeats(game, seatsRule))
				if (other !== seatId && game.seats[other]?.noPlayer)
					grimoire.run({ type: 'SetNoPlayer', seatId: other, noPlayer: false });
		grimoire.run({ type: 'SetNoPlayer', seatId, noPlayer: on });
	}
	const votes = $derived(seatsRule?.votes === 'once-per-day');
	const mayVote = $derived(!!seatId && noPlayer && seatMayVote(game, seatId, seatsRule));
	function voteFor() {
		if (seatId) grimoire.run({ type: 'VoteForSeat', seatId });
	}
	function speak(how: 'once' | SpokeHow) {
		if (seatId) grimoire.run({ type: 'SpeakForSeat', seatId, ...(how === 'once' ? {} : { how }) });
	}
	const characters = $derived(grimoire.open.characters);
	const seat = $derived(seatId === undefined ? undefined : game.seats[seatId]);
	const number = $derived(seatId === undefined ? 0 : game.seating.indexOf(seatId) + 1);
	const character = $derived(seat?.characterId ? characters.get(seat.characterId) : undefined);
	/** Exiled rather than executed, as the game treats its late players. */
	const exiled = $derived(seatId !== undefined && isExiled(game, seatId, characters));
	const title = $derived(seat ? (seat.playerName ?? t('common.seat', { number })) : '');
	/** Custom tokens can look alike, so the type shows too (Trevor, 2026-10-22, plan L26). */
	const metaLine = $derived(seatCharacterLine(character?.type, seat?.alignment, number));

	// ── Name, edited in the header ──
	const nameEdit = new SeatNameEdit({
		grimoire: () => grimoire,
		seatId: () => seatId,
		open: () => open
	});

	// ── What the rules say about this seat, in one line ──
	const ability = $derived(seatId ? abilityState(game, seatId, characters) : undefined);
	const really = $derived(
		ability?.characterId && ability.characterId !== seat?.characterId
			? characters.get(ability.characterId)
			: undefined
	);
	/**
	 * Who else this player is tied to, as character rows under their own, as day view shows
	 * them (Trevor, 2026-11-06): who they really are, whom they are mad as, and the abilities
	 * they have besides their own.
	 */
	const related = $derived.by(() => {
		if (!seatId) return [];
		const rows: { character: Character; relation: Relation; faded?: boolean }[] = [];
		if (really) rows.push({ character: really, relation: 'is' });
		for (const m of madAsOf(game, seatId, characters)) {
			const mad = characters.get(m.characterId);
			if (mad) rows.push({ character: mad, relation: 'mad' });
		}
		for (const b of borrowedAbilitiesOf(game, seatId, characters)) {
			const held = characters.get(b.characterId);
			if (held) rows.push({ character: held, relation: 'holds', faded: !b.works });
		}
		return rows;
	});
	const impairmentWords: Record<ImpairmentReason, string> = {
		drunk: 'Drunk',
		poisoned: 'Poisoned',
		'no-ability': 'No ability'
	};
	/** Words, then a character as a badge, then more words ("Drunk (" [Vortox] ")"). */
	type LinePart = { text: string; characterId?: CharacterId; after?: string };
	const abilityLine = $derived.by((): LinePart[] => {
		if (!seat || !character) return [{ text: 'None' }];
		const parts: LinePart[] = [];
		if (isOrphan(seat, game.script, characters, offScriptOk))
			parts.push({ text: 'Not on the script' });
		// Only what the sheet shows nowhere else (Trevor, 2026-10-18): a reminder on this seat
		// is in Reminders below, and death is in Status.
		const onSeat = new Set(seat.reminders.map((r) => r.reminderId));
		for (const impairment of ability?.impairments ?? []) {
			const from = impairment.source.reminderId;
			if (from && onSeat.has(from)) continue;
			const words = impairmentWords[impairment.reason];
			const by = impairment.source.characterId;
			parts.push(
				characters.has(by) ? { text: `${words} (`, characterId: by, after: ')' } : { text: words }
			);
		}
		// An ability works unless something says otherwise (Trevor, 2026-10-16): the line stays
		// reserved but empty.
		return parts;
	});
	const stateWarn = $derived(abilityLine.length > 0 && abilityLine[0].text !== 'None');

	// ── Character ──
	let flow = $state<ReturnType<typeof SeatCharacterFlow>>();
	let detailsOpen = $state(false);

	// ── Changes to who this seat is during the game (Trevor, 2026-10-16) ──
	const changes = $derived(
		seatId
			? seatChanges(grimoire.open.session.log.entries, grimoire.open.session.log.cursor, seatId)
			: []
	);
	let changesOpen = $state(false);
	let giveOpen = $state(false);

	// One held without a token (the Boffin's on the Demon), by another's `givesAbility`.
	const holdsAbility = $derived(
		seatId !== undefined && abilityGivers(game, seatId, characters).length > 0
	);

	// ── Status: Alive, or dead with its cause, in one drop-down (Trevor, 2026-11-02) ──
	const statusText = $derived(
		seat?.dead
			? `Dead: ${causeLabel(seat.deathCause, characters, exiled)}`
			: seat?.notInPlay
				? t('common.notInPlay')
				: 'Alive'
	);

	// ── Reminders and seats ──
	/** Which of the seat's nominations is being chosen (Track nominations). */
	let nominating = $state<{ seatId: SeatId; side: 'made' | 'received' }>();
	const nominations = $derived(
		seatId === undefined ? { allMade: [] } : seatNominations(game, seatId)
	);
	/**
	 * Dead but voting with no vote token (the Banshee killed by the Demon, `afterDeath`): no
	 * ghost vote to spend, so the row says how many votes they have instead.
	 */
	const tokenFreeVotes = $derived(
		seatId === undefined ? undefined : votesWithoutToken(game, seatId, characters)
	);
	/**
	 * Nobody nominates out of the day, nor the dead unless their character says so; a row already
	 * set stays editable, to put the day's record right.
	 */
	const canNominate = $derived(
		seatId !== undefined && (!!nominations.made || (byDay && mayNominate(game, seatId, characters)))
	);
	let menuOpen = $state(false);
	let removeOpen = $state(false);
	let showOpen = $state(false);
	let savantOpen = $state(false);
	/** The Savant's information generator (L2), for a Savant seat while its switch is on. */
	const savant = $derived(
		seat?.characterId !== undefined &&
			dayClaim(game, seat.characterId, characters) === 'statements' &&
			preferences.current.assistance.savantInfo
	);
	/** A player's claim in town (L56): Guesses or Statement, as on their day row. */
	const claim = $derived.by(() => {
		const id = seat?.characterId;
		const c = id ? dayClaim(game, id, grimoire.open.characters) : undefined;
		return preferences.current.assistance.playerClaims && c !== undefined && c !== 'statements'
			? c
			: undefined;
	});
	let claimOpen = $state(false);
	// A seat still choosing its Traveller on a phone: its empty token shows that choice.
	// A seat added mid-game, not in play with no character yet (Trevor, 2026-11-02): its empty
	// token asks "Add as a Traveller?", picked here or sent to the phone seated there.
	const arriving = $derived(!!seat?.notInPlay && !seat.characterId);
	const choosing = $derived(
		seatId !== undefined && !!roomHost().travellerPick?.seats.some((s) => s.seatId === seatId)
	);
	const day = $derived(new LiveDay(grimoire.open));
	// ── The fake evil team (M26), while a character that allows it is in play (the Atheist) ──
	const FAKE_NONE = 'none';
	const fakes = $derived(
		pretendTeamSource(game, characters)
			? [
					{ value: FAKE_NONE, label: 'None' },
					...pretendChoices(game, characters).map((id) => ({
						value: id,
						// eslint-disable-next-line grim/names-as-badges -- the option's accessible name and typeahead text; it shows as the badge (the fakeOption snippet)
						label: characters.get(id)?.name ?? id
					}))
				]
			: undefined
	);
</script>

<BottomSheet bind:open {title} description={t('common.seat', { number })}>
	<!-- Type, alignment and seat under the player's name; the character itself is the
	     standard row below (Trevor, 2026-10-31, mockup C). -->
	{#snippet subtitle()}
		<span class="meta" data-testid="seat-meta">{metaLine}</span>
	{/snippet}
	{#snippet lead()}
		{#if !character}<button
				type="button"
				class="lead-token"
				aria-label={choosing
					? t('room.travellers.title')
					: arriving
						? t('room.travellers.addAs')
						: 'Choose character'}
				onclick={() =>
					choosing
						? playersDialog.showTravellers()
						: arriving
							? playersDialog.showTravellers(seatId, () => flow?.choose())
							: flow?.choose()}><span class="no-token">{number}</span></button
			>{/if}
	{/snippet}
	{#snippet heading()}
		<SeatNameField edit={nameEdit} placeholder={t('common.seat', { number })} />
	{/snippet}
	{#snippet titleEnd()}
		<span class="ink"
			><IconButton
				icon="edit"
				label="Edit player name"
				disabled={nameEdit.editing}
				onclick={() => nameEdit.edit()}
			/></span
		>
	{/snippet}
	{#snippet actions()}
		<!-- Show to player sits beside ⋯ (Trevor, 2026-10-16); disabled until the seat has a character,
		     and for a seat no one plays (The Ballad of Seat 7: no one is told its character). -->
		<span class="ink"
			><IconButton
				icon="showToPlayer"
				label="Show to player"
				disabled={!character || noPlayer}
				onclick={() => {
					// The player view opens over the sheet, which stays open under it (Trevor,
					// 2026-10-17); the view is opaque, so the sheet never shows through.
					showOpen = true;
				}}
			/></span
		>
		<span class="ink"
			><IconButton icon="more" label="Seat actions" onclick={() => (menuOpen = true)} /></span
		>
	{/snippet}
	<!--
		Inside the sheet, so the sheet stays open under it (Trevor, 2026-10-17): a modal dialog
		drawn in the top layer, opaque, and the sheet does not count taps on it as outside.
	-->
	<ShowToPlayer
		bind:open={showOpen}
		characters={character
			? [
					{
						character,
						alignment: seat?.alignment,
						jinxes: showOpen ? characterJinxes(game, officialData.current, character.id) : [],
						jinxCharacters: characters
					}
				]
			: []}
	/>
	{#if seat && seatId}
		<div class="sheet">
			<SeatNameSuggestions edit={nameEdit} />
			<!-- The character's ability (TPI's text), always shown under the header. -->
			<div class="ability">
				{#if character}
					<!-- The character as the Script tab shows it; its ring opens the character's
					     page with this seat's number and alignment (Trevor, 2026-10-31). -->
					<CharacterPiece
						template="row"
						{character}
						alignment={seat.alignment}
						info={() => (detailsOpen = true)}
						>{#snippet abilityText()}<AbilityText
								text={character.ability}
								names={[character.name]}
							/>{/snippet}<MarkedCharacterRows rows={related} /></CharacterPiece
					>
				{:else}
					<p class="none">No character</p>
				{/if}
				<!-- One reserved line for what the rules say about this seat. -->
				<p class="state" class:warn={stateWarn}>
					{#if isOrphan(seat, game.script, characters, offScriptOk)}<Icon name="warning" />{/if}
					{#each abilityLine as part, i (i)}{#if i > 0}
							·
						{/if}{part.text}{#if part.characterId}<CharacterPiece
								template="badge"
								characterId={part.characterId}
								character={characters.get(part.characterId)}
							/>{/if}{part.after ?? ''}{/each}
				</p>
			</div>

			<div class="row">
				<SeatStatus {grimoire} {seatId} {statusText} sheetOpen={open} {onExecute} />
			</div>

			<!-- Always here, so nothing moves when the player dies (Trevor, 2026-10-17); never in a
			     game whose dead don't vote (Werewolf, Trevor 2026-12-17). -->
			{#if deadVote(game)}<div class="row">
					<span class="label" id={`ghost-${seat.seatId}`}>Ghost vote</span>
					<!-- One toggle, as wide as the buttons around it (Trevor, 2026-10-18): two states. -->
					<button
						type="button"
						class="value ghost"
						aria-labelledby={`ghost-${seat.seatId}`}
						aria-pressed={seat.dead && tokenFreeVotes === undefined
							? seat.ghostVoteUsed
							: undefined}
						disabled={!seat.dead || tokenFreeVotes !== undefined}
						onclick={() =>
							grimoire.run({
								type: seat.ghostVoteUsed ? 'RestoreGhostVote' : 'SpendGhostVote',
								seatId: seat.seatId
							})}
					>
						<!-- The board's badge (Trevor, 2026-10-19: one ghost vote look in and out of the sheet). -->
						<DeadBadge
							vote={tokenFreeVotes !== undefined
								? undefined
								: seat.ghostVoteUsed
									? 'used'
									: 'unused'}
							usedLook={boardLooks.current.usedGhostVote}
							testid="sheet-ghost-vote"
						/>
						<!-- As wide as "Not used", so toggling moves only the text (Trevor, 2026-10-19). Not
					     the longer "None while alive", which only shows while alive: reserving that
					     left "Not used" off centre in its button (Trevor, 2026-10-23). -->
						<span class="ghost-text" data-reserve="Not used"
							>{!seat.dead
								? 'None while alive'
								: tokenFreeVotes !== undefined
									? `${tokenFreeVotes} votes`
									: seat.ghostVoteUsed
										? 'Used'
										: 'Not used'}</span
						>
					</button>
				</div>{/if}

			<!-- The Beggar's vote tokens, and a dead player giving one (Trevor, 2026-11-03). -->
			{#if takesVoteTokens(game, seat.seatId, characters)}
				<div class="row">
					<span class="label">Vote tokens</span>
					<VoteTokens {grimoire} seatId={seat.seatId} />
				</div>
			{/if}

			<StatRows {grimoire} seatId={seat.seatId} />

			<!-- Who the Storyteller fakes this player as, any time in the game (Trevor, 2026-11-02),
			     on every seat while the game has the Atheist's fake evil team (M26). -->
			{#if fakes}
				<div class="row">
					<span class="label" id={`fake-${seat.seatId}`}>Fake</span>
					<span class="fake" data-testid="sheet-fake"
						><Select
							label="Fake"
							labelledBy={`fake-${seat.seatId}`}
							value={game.pretend?.[seat.seatId] ?? FAKE_NONE}
							options={fakes}
							onChange={(value) =>
								grimoire.run({
									type: 'SetPretend',
									seatId: seat.seatId,
									...(value === FAKE_NONE ? {} : { characterId: value })
								})}
						>
							{#snippet item(option)}{@render fakeOption(option)}{/snippet}
							{#snippet selected(option)}{@render fakeOption(option)}{/snippet}
						</Select></span
					>
				</div>
			{/if}

			<!-- Nomination tracking (Trevor, 2026-10-22: "if enabled, just add beneath dead vote the
			     same area there to track it"). Both rows always show while the setting is on. -->
			{#if nominationsTracked(game.gameId, call)}
				<div class="row">
					<span class="label" id={`nominated-${seat.seatId}`}>Nominated</span>
					<button
						type="button"
						class="value nomination"
						aria-labelledby={`nominated-${seat.seatId}`}
						data-testid="sheet-nominated"
						disabled={!canNominate}
						onclick={() => seatId !== undefined && (nominating = { seatId, side: 'made' })}
					>
						<Icon name="nominator" />
						<span
							>{#each nominations.allMade as n, i (i)}{i > 0 ? ', ' : ''}<SeatBadge
									interactive={false}
									{game}
									seatId={n.nominee}
								/>{:else}<NoneState inline />{/each}</span
						>
					</button>
				</div>
				<div class="row">
					<span class="label" id={`nominated-by-${seat.seatId}`}>Nominated by</span>
					<button
						type="button"
						class="value nomination"
						aria-labelledby={`nominated-by-${seat.seatId}`}
						data-testid="sheet-nominated-by"
						disabled={!byDay && !nominations.received}
						onclick={() => seatId !== undefined && (nominating = { seatId, side: 'received' })}
					>
						<Icon name="nominated" />
						<span
							>{#if nominations.received?.nominator}<SeatBadge
									interactive={false}
									{game}
									seatId={nominations.received.nominator}
								/>{:else if nominations.received}{t('nomination-vote.log.host')}{:else}<NoneState
									inline
								/>{/if}</span
						>
					</button>
				</div>
			{/if}

			<div class="row reminders-head">
				<!-- Added from the reminder bank only, by drag or tap (Trevor, 2026-10-29). -->
				<h3>Reminders</h3>
			</div>
			{#if seat.reminders.length === 0}
				<NoneState icon="reminder" text={t('none.reminders')} />
			{:else}
				<ReminderTokenRow>
					{#each seat.reminders as reminder (reminder.reminderId)}
						<!-- Just the token: tapping it opens its actions, delete among them (Trevor,
						     2026-10-19: no tick box, no owner, no ⋯; the icon says whose it is). -->
						<!-- The token as on the board, not its name (Trevor, 2026-10-30). -->
						<li>
							<BoardReminder
								{...placedLook(reminder, characters)}
								{...reminderPlacing(game, reminder, characters)}
								ariaLabel={`Actions for ${tokenLabel(reminder)}`}
								onTap={() => onReminder?.(reminder.reminderId)}
							/>
						</li>
					{/each}
				</ReminderTokenRow>
			{/if}
		</div>
	{/if}
</BottomSheet>

<SavantSheet bind:open={savantOpen} {grimoire} {seatId} />
{#if claim && seat?.characterId}
	<NoteSheet bind:open={claimOpen} game={day} target={{ characterId: seat.characterId, seatId }} />
{/if}

<SeatCharacterFlow bind:this={flow} {grimoire} {seatId} {onDraw} />

{#if character}<CharacterDialog
		bind:open={detailsOpen}
		{character}
		seat={{ number, alignment: seat?.alignment }}
	/>{/if}

<CharacterHistoryDialog bind:open={changesOpen} {grimoire} {seatId} />

<GainAbilityDialog bind:open={giveOpen} {grimoire} {seatId} {title} />

<!-- The seat's less frequent actions, in an overlay so the sheet stays short. -->
<SeatMenu
	bind:open={menuOpen}
	{title}
	playerName={seatId ? seatName(game, seatId) : undefined}
	{number}
	{seat}
	{character}
	{holdsAbility}
	{savant}
	{claim}
	noPlayerRule={!!seatsRule}
	{noPlayer}
	{speakWays}
	{speakLeft}
	onNoPlayer={setNoPlayer}
	onSpeak={speak}
	{votes}
	{mayVote}
	onVote={voteFor}
	hasChanges={changes.length > 0}
	onChangeCharacter={() => flow?.choose()}
	onHeld={() => flow?.chooseHeld()}
	onGive={() => (giveOpen = true)}
	onSavant={() => (savantOpen = true)}
	onClaim={() => (claimOpen = true)}
	onAlignment={() => flow?.chooseAlignment()}
	onNotes={() => {
		if (seatId) onNotes?.(seatId);
	}}
	onHistory={() => (changesOpen = true)}
	onRemove={() => (removeOpen = true)}
/>

<NominationChooser {grimoire} {characters} bind:asking={nominating} {onNominated} />

<ConfirmDialog
	bind:open={removeOpen}
	title={`Remove ${title}?`}
	danger
	onConfirm={() => {
		open = false;
		if (seatId) grimoire.removeSeat(seatId);
	}}
>
	<ChangeList>
		<dt>Now</dt>
		<dd>
			{game.seating.length} seats, with <SeatBadge {game} {characters} {seatId} /> in Seat {number}
		</dd>
		<dt>Becomes</dt>
		<dd>{game.seating.length - 1} seats</dd>
	</ChangeList>
	{#if removeOpen && seatId}<TableCheck {game} {characters} kind="remove-seat" {seatId} />{/if}
	<p class="note">
		The seat, its character and its reminders leave the grimoire. History can bring them back.
	</p>
</ConfirmDialog>

{#snippet fakeOption(option: { value: string; label: string })}
	<!-- eslint-disable-next-line grim/none-state -- a choice: no fake character. -->
	{#if option.value === FAKE_NONE}None{:else}<CharacterPiece
			template="badge"
			characterId={option.value}
			character={characters.get(option.value)}
			interactive={false}
		/>{/if}
{/snippet}

<style>
	.ink {
		display: contents;
	}
	.note {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	.lead-token {
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: none;
		cursor: pointer;
		display: grid;
		place-items: center;
		width: calc(3.75 * var(--u));
		height: calc(3.75 * var(--u));
	}
	.no-token {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		border: 2px dashed var(--border);
		border-radius: 50%;
		font: 600 1.1rem / 1 var(--font-control);
		color: var(--on-surface-muted);
	}
	.meta {
		display: block;
		font-size: 0.8rem;
	}
	.sheet {
		position: relative;
		display: grid;
		gap: var(--space-2);
		padding-bottom: var(--space-4);
	}
	.label {
		font-family: var(--font-control);
		font-size: 0.8rem;
		letter-spacing: 0.04em;
		color: var(--on-surface-muted);
	}
	/* Lines between the ability, the controls and the reminders (Trevor, 2026-10-17). */
	.ability {
		display: grid;
		gap: calc(0.125 * var(--u));
		padding-bottom: var(--space-2);
		border-bottom: 1px solid var(--border);
	}
	.reminders-head {
		padding-top: var(--space-2);
		border-top: 1px solid var(--border);
	}
	.ability p {
		margin: 0;
	}
	.state {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		min-height: 1.3em;
		overflow: hidden;
		font-size: 0.85rem;
		white-space: nowrap;
		text-overflow: ellipsis;
		color: var(--on-surface-muted);
		--icon-size: 1em;
	}
	.state.warn {
		color: var(--accent);
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		min-height: var(--tap-target);
	}
	.value {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-1);
		min-height: var(--tap-target);
		padding: 0 var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--button-radius);
		background: transparent;
		color: inherit;
		font: var(--button-font);
		font-size: 0.8rem;
		cursor: pointer;
	}
	/* The Fake drop-down, as wide as the toggles beside it. */
	.fake {
		min-width: calc(9 * var(--u));
	}
	.value:disabled {
		opacity: 0.45;
		cursor: default;
	}
	/* One width whatever they say (Trevor, 2026-10-16): Alive or the longest cause alike. */
	.value {
		width: min(70%, 16rem);
	}
	/* Used shows whatever has focus (Trevor, 2026-10-18). */
	.value.ghost {
		--badge-size: calc(1.6 * var(--u));
	}
	/* Used is grey, like the spent ghost on the badge (Trevor, 2026-10-19: not red). */
	.value.ghost[aria-pressed='true'] {
		border-color: var(--ghost-used-rim);
		background: var(--ghost-used-wash);
	}
	.nomination span {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* As wide as "Not used", the longer of a dead player's two, with the words centred in it
	   (Trevor, 2026-10-23: "Not used" sat to one side, in room kept for "None while alive").
	   Toggling still moves only the words. */
	.ghost-text {
		display: inline-grid;
		justify-items: center;
		text-align: center;
	}
	.ghost-text::before {
		content: attr(data-reserve);
		height: 0;
		overflow: hidden;
		visibility: hidden;
	}
	h3 {
		margin: var(--space-2) 0 0;
		font-size: 0.95rem;
		color: inherit;
	}
	.none {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
