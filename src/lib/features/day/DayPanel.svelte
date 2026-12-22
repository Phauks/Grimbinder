<script lang="ts">
	import { dayTokens } from './day-tokens.ts';
	import AbilityText from '#lib/features/characters/AbilityText.svelte';
	import type { CharacterId, ReminderLabel } from '#lib/core/data/index.ts';
	import { alignmentOf, ruleCharacterIds, type SeatId } from '#lib/core/model/index.ts';
	import { blockThreshold } from '#lib/core/rules/day/voting.ts';
	import {
		dayMarkOf,
		dayMarkSeats,
		dayMarkValue,
		marksInPlay,
		markToken
	} from '#lib/core/rules/day/day-marks.ts';
	import {
		dayReminders,
		dayStateFromGame,
		daySentence,
		type DayReminder
	} from '#lib/core/rules/day/day-reminders.ts';
	import { quietStartRule } from '#lib/core/rules/day/quiet-start.ts';
	import { type DayMark } from '#lib/core/data/parts/day-mark.ts';
	import { dayClaim, dayUseOf } from '#lib/core/rules/day/day-claims.ts';
	import { ruleCharacterUse } from '#lib/core/rules/game-end/contest.ts';
	import { madnessOffer, type MadnessOffer } from '#lib/core/rules/day/madness.ts';
	import { prepValueCharacter } from '#lib/core/rules/setup/setup-reminders.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import JinxMark from '#lib/features/characters/JinxMark.svelte';
	import { officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { gameJinxes } from '#lib/features/game/game-jinxes.ts';
	import { jinxesOnStep } from '#lib/core/rules/jinxes/jinxes.ts';
	import { provideCharacters } from '#lib/features/characters/character-context.ts';
	import ReminderToken from '#lib/features/characters/ReminderToken.svelte';
	import SeatBadge from '#lib/features/board/SeatBadge.svelte';
	import Sentence from '#lib/features/characters/Sentence.svelte';
	import { slot } from '#lib/features/characters/slots.ts';
	import { explainBlock } from '#lib/features/glossary/glossary.svelte.ts';
	import GlossaryText from '#lib/features/glossary/GlossaryText.svelte';
	import type { Assistance } from '#lib/ui/assistance.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import DayTimer from './DayTimer.svelte';
	import DayAnnouncements from './DayAnnouncements.svelte';
	import { CLAIM_KEYS, type DayPort, type NoteClaim } from './day-port.ts';
	import NoteSheet, { type NoteTarget } from './NoteSheet.svelte';
	import MadnessDeathDialog from './MadnessDeathDialog.svelte';
	import PrepValueDialog from './PrepValueDialog.svelte';
	import DayUseDialog from './DayUseDialog.svelte';
	import RuleDayControl, { hasRuleDayControl } from './RuleDayControl.svelte';
	import FinalDay, { hasFinalDay } from './FinalDay.svelte';
	import RuleCharacterUse from './RuleCharacterUse.svelte';
	import JinxStopChips, { jinxStopRows } from './JinxStopChips.svelte';
	import BorrowedAbilityRows from './BorrowedAbilityRows.svelte';
	import { pinnedRow } from '#lib/ui/layout/pinned.ts';

	interface Props {
		game: DayPort;
		assistance: Assistance;
		/** Shows a Night order button (the day spike); the grimoire has its own. */
		onOpenNight?: () => void;
		/** Opens the Savant information sheet for a seat (the grimoire's); none in the spike. */
		onSavant?: (seatId: SeatId) => void;
		/** A mad player broke madness that executes (L84): the grimoire's Execution asks, with them
		 * chosen and executed by `cause`. Without it, they are executed here. */
		onExecute?: (seatId: SeatId, cause: CharacterId) => void;
		/** Back to town on the timer (the grimoire's, Trevor 2026-11-01); none in the spike. */
		town?: { can: boolean; called: boolean };
		/** Shows the day timer; the board beside the Storyteller's pane has its own. */
		timer?: boolean;
	}

	// No Undo or History here (Trevor, 2026-10-16): each day action is one History entry.
	let { game, assistance, onOpenNight, onSavant, onExecute, town, timer = true }: Props = $props();
	// Every badge on the day screen names the script's own characters, homebrew included.
	provideCharacters(() => game.characters);
	const tokens = dayTokens();

	const g = $derived(game.game);
	const seats = $derived(g.seating.map((id) => g.seats[id]));
	/**
	 * Today's yes-or-no facts a character learns at night (its `dayMark` rule): whether the
	 * Demon voted for the Flowergirl (Trevor, 2026-10-19: "we need quick action in day for
	 * that"), whether a Minion nominated for the Town Crier (Trevor, 2026-10-24). One tap on
	 * the character's own row (L43), confirmed, and its tokens swap on the board. Today's mark
	 * is the day log's, so it starts unset each new day and History can undo it.
	 */
	const marks = $derived(marksInPlay(g, game.characters));
	/** A quiet start to each day in play (M15b: the Buddhist), counted down on the timer. */
	const quiet = $derived(quietStartRule(g, game.characters));
	/**
	 * Jinxes between characters in play, as a mark on each one's band that opens their text
	 * (L107; https://wiki.bloodontheclocktower.com/Djinn): on the band, so no row moves.
	 */
	const inPlayJinxes = $derived(gameJinxes(g, officialData.current));
	const jinxesOf = (id: CharacterId) => jinxesOnStep(inPlayJinxes.jinxes, id, inPlayJinxes.inPlay);

	// ── Confirming a change: what it is now, and what it will be ──
	// TPI's reminder token text (game data, not interface text).
	const NO_ABILITY = 'No Ability';
	// The texts hold slots (slots.ts): `character`, `reminder` and `seat` show as badges.
	interface Pending {
		/** The dialog's own title (its action). */
		action: string;
		title: string;
		now: string;
		after: string;
		characterId: CharacterId;
		seatId: SeatId;
		/** The reminder tokens the `now` and `after` slots show; No Ability by default. */
		tokens?: { now?: ReminderLabel; after?: ReminderLabel };
		run: () => void;
	}
	let pending = $state<Pending>();
	let pendingOpen = $state(false);

	function ask(change: Pending) {
		pending = change;
		pendingOpen = true;
	}

	function confirmPending() {
		pending?.run();
	}

	let dayUse = $state<DayUseDialog>();
	function askUsed(seatId: SeatId, characterId: CharacterId) {
		// Who it was used on, when its rules ask (Trevor, 2026-10-30).
		const rule = dayUseOf(game.game, characterId, game.characters);
		if (rule) {
			dayUse?.ask({ seatId, characterId, rule });
			return;
		}
		const who = slot('who');
		const token = game.characters.get(characterId)?.reminders.includes(NO_ABILITY);
		ask({
			action: t('day.markUsed'),
			title: t('day.markUsedTitle', { who }),
			now: t('day.markUsedNow', { who }),
			after: token
				? t('day.markUsedAfterToken', { who, reminder: slot('reminder') })
				: t('day.markUsedAfter', { who }),
			characterId,
			seatId,
			run: () => game.run({ type: 'UseAbility', seatId, characterId })
		});
	}

	/** A rule character's row any living player may use (the Doomsayer), or a contest's. */
	function anyoneOf(reminder: DayReminder): CharacterId | undefined {
		const id = reminder.characterId;
		const head = reminder.segments[0];
		if (!id || head?.kind !== 'character' || head.ref.seatId) return undefined;
		return ruleCharacterUse(g, id, game.characters) && ruleCharacterIds(g).includes(id)
			? id
			: undefined;
	}
	/** Its player chosen (AnyoneUseButton): DayUseDialog asks who dies. */
	function anyoneChose(characterId: CharacterId, seatId: SeatId) {
		const rule = dayUseOf(game.game, characterId, game.characters);
		if (rule) dayUse?.ask({ seatId, characterId, rule });
	}

	/**
	 * Unmarks a used ability (Trevor: "need to be able to undo something being marked as
	 * used"): removes today's use, which also takes back the No Ability reminder it placed,
	 * or else the No Ability reminder itself. Confirmed like marking it (Trevor, 2026-10-17:
	 * "require confirmation on the undoing").
	 */
	function askUnmarkUsed(seatId: SeatId, characterId: CharacterId) {
		const who = slot('who');
		const label = spentOf(characterId);
		const token = g.seats[seatId].reminders.find(
			(r) => r.characterId === characterId && r.label === label
		);
		ask({
			action: t('day.unmarkUsed'),
			title: t('day.unmarkUsedTitle', { who }),
			now: token
				? t('day.unmarkUsedNowToken', { who, reminder: slot('reminder') })
				: t('day.markUsedAfter', { who }),
			after: t('day.markUsedNow', { who }),
			characterId,
			seatId,
			tokens: { now: label },
			run: () => unmarkUsed(seatId, characterId)
		});
	}

	function unmarkUsed(seatId: SeatId, characterId: CharacterId) {
		const entry = g.today.entries.findLast(
			(e) => e.kind === 'ability' && e.seatId === seatId && e.characterId === characterId
		);
		if (entry) {
			game.run({ type: 'RemoveDayEntry', entryId: entry.entryId });
			return;
		}
		const label = spentOf(characterId);
		const token = g.seats[seatId].reminders.find(
			(r) => r.characterId === characterId && r.label === label
		);
		if (token) game.run({ type: 'RemoveReminder', reminderId: token.reminderId });
	}

	/** Marks one of today's facts after a confirm showing the token it swaps (Trevor, 2026-10-24). */
	function askMark(mark: DayMark, value: boolean) {
		const first = dayMarkSeats(g, game.characters, mark)[0];
		if (!first) return;
		const { seatId, characterId, rule } = first;
		const who = slot('who');
		const now = markToken(rule, dayMarkValue(g, mark));
		const after = markToken(rule, value);
		ask({
			action: t(`day.mark.${mark}`),
			title: t(value ? `day.markYes.${mark}` : `day.markNo.${mark}`),
			now: now ? t('day.markHas', { who, reminder: slot('now') }) : t('day.markUnset'),
			after: t('day.markHas', { who, reminder: slot('after') }),
			characterId,
			seatId,
			tokens: { now, after },
			run: () => game.run({ type: 'SetDayMark', mark, value })
		});
	}

	// ── Pre-day reminders: a line used today keeps its row and says so (rules `used`) ──
	const reminders = $derived(
		dayReminders(dayStateFromGame(g, (id) => game.characters.get(id), undefined, game.characters))
	);
	/** Stopped by a jinx's partner, on the stopped character's first row (the riot, L112). */
	const stopRows = $derived(jinxStopRows(reminders, g, game.characters));

	function used(seatId: SeatId, characterId: CharacterId): boolean {
		return (
			g.today.entries.some(
				(e) => e.kind === 'ability' && e.seatId === seatId && e.characterId === characterId
			) ||
			g.seats[seatId].reminders.some(
				(r) => r.characterId === characterId && r.label === spentOf(characterId)
			)
		);
	}

	/** The token that marks an ability used: "No Ability", or its own (the Golem's). */
	const spentOf = (characterId: CharacterId) =>
		dayUseOf(game.game, characterId, game.characters)?.spentToken ?? NO_ABILITY;
	/**
	 * Used, for a day ability whose use is about a player (`dayUse`: the Slayer's shot, the
	 * Psychopath's daily kill, the Klutz's choice once dead; Trevor, 2026-10-30). One that only
	 * places its No Ability token (the Artist, Fisherman, Fool) has none: its reminder row places
	 * it (Trevor, 2026-11-18: "considering all of the used or not use the tokens of the character,
	 * I don't think we need the button", option A).
	 */
	const usedButton = (characterId: CharacterId) =>
		dayUseOf(game.game, characterId, game.characters) !== undefined;

	function hasNote(target: NoteTarget): boolean {
		return g.today.entries.some(
			(e) => e.kind === 'note' && e.characterId === target.characterId && e.seatId === target.seatId
		);
	}

	let noteOpen = $state(false);
	let noteTarget = $state<NoteTarget>();
	function openNote(target: NoteTarget) {
		noteTarget = target;
		noteOpen = true;
	}
	/** Votes for the first nominee, from who is alive now (core `blockThreshold`). */
	const block = $derived(blockThreshold(g, game.characters));
	// ── A player's day button, on their ability row ──
	/** The claim a character's player makes in town, from its rules block (L56). */
	const claimOf = (characterId: CharacterId | undefined) =>
		characterId === undefined ? undefined : dayClaim(game.game, characterId, game.characters);
	/**
	 * Used for a once-per-game day ability; for a player's claim in town, Guesses (the
	 * Juggler) or Statement (the Gossip) while "Log player claims" is on.
	 */
	const noteClaim = (characterId: CharacterId | undefined) => {
		const claim = claimOf(characterId);
		return assistance.playerClaims && claim !== undefined && claim !== 'statements'
			? (claim satisfies NoteClaim)
			: undefined;
	};
	const hasDayButton = (characterId: CharacterId | undefined) =>
		characterId !== undefined &&
		(hasRuleDayControl(game.game, characterId, game.characters) ||
			usedButton(characterId) ||
			noteClaim(characterId) !== undefined ||
			savantButton(characterId) ||
			markButton(characterId) !== undefined);
	/** A day mark's button on its character's row, while its setting is on (L43). */
	const markButton = (characterId: CharacterId | undefined) =>
		assistance.demonVotedButton ? dayMarkOf(g, characterId, game.characters)?.mark : undefined;
	/**
	 * The Savant's information for today, recommended until it is set (Trevor, 2026-10-20: L5):
	 * with "Suggest Savant information" on, where the grimoire can open its sheet.
	 */
	const savantButton = (characterId: CharacterId | undefined) =>
		claimOf(characterId) === 'statements' && assistance.savantInfo && onSavant !== undefined;
	/** The first pre-day reminder row headed by each seat's own character carries its button. */
	const buttonRows = $derived.by(() => {
		const rows: Record<string, SeatId> = {};
		const taken: SeatId[] = [];
		for (const group of reminders.groups) {
			for (const reminder of group.reminders) {
				const head = reminder.segments[0];
				const seatId = head?.kind === 'character' ? head.ref.seatId : undefined;
				if (!seatId || taken.includes(seatId)) continue;
				if (g.seats[seatId]?.characterId !== reminder.characterId) continue;
				if (!hasDayButton(reminder.characterId)) continue;
				rows[reminder.key] = seatId;
				taken.push(seatId);
			}
		}
		return rows;
	});
	// ── Breaking madness (L84) ──
	/** A madness row's offer for its mad player: its target, else the last player it names. */
	function madnessOf(reminder: DayReminder): MadnessOffer | undefined {
		if (reminder.group !== 'madness' || !reminder.characterId) return undefined;
		let seatId: SeatId | undefined = reminder.target;
		if (!seatId)
			for (const segment of reminder.segments)
				if (segment.kind === 'character' && segment.ref.seatId) seatId = segment.ref.seatId;
		return seatId ? madnessOffer(g, reminder.characterId, seatId, game.characters) : undefined;
	}
	let madnessOpen = $state(false);

	// A value the Storyteller decides, shown in a reminder (the Amnesiac's ability).
	let valueOpen = $state(false);
	let valueFor = $state<{ characterId: CharacterId; key: string }>();
	function editValue(characterId: CharacterId, key: string) {
		valueFor = { characterId, key };
		valueOpen = true;
	}
	let madness = $state<MadnessOffer>();
	function breakMadness(offer: MadnessOffer) {
		if (offer.breaking === 'death') {
			madness = offer;
			madnessOpen = true;
		} else if (onExecute) onExecute(offer.seatId, offer.characterId);
		else game.run({ type: 'Execute', seatId: offer.seatId, cause: offer.characterId });
	}

	/** Seats with a day button but no reminder row today, listed on their own under Abilities. */
	const unlisted = $derived(
		assistance.preDayReminders
			? seats.filter(
					(s) => hasDayButton(s.characterId) && !Object.values(buttonRows).includes(s.seatId)
				)
			: []
	);
</script>

<!-- A player's day button at their ability row's end (Trevor, 2026-10-19, option B): Used, or
     Guesses for the Juggler, whose guesses feed his night answer. -->
{#snippet dayEnd(characterId: CharacterId | undefined, seatId: SeatId)}
	{#if hasDayButton(characterId)}
		<span class="day-end">{@render dayButton(characterId, seatId)}</span>
	{/if}
{/snippet}

<!-- Use on a rule character's row that any living player may use, or its contest. -->
{#snippet anyoneEnd(characterId: CharacterId)}
	<span class="day-end"
		><RuleCharacterUse {game} {characterId} onChoose={(s) => anyoneChose(characterId, s)} /></span
	>
{/snippet}

<!-- Broke madness on a madness row, where no day button is (L84). -->
{#snippet madnessEnd(offer: MadnessOffer)}
	<span class="day-end"
		><Chip
			data-testid="broke-madness"
			aria-label={t('day.brokeMadnessLabel', { who: game.seatName(offer.seatId) })}
			onclick={() => breakMadness(offer)}>{t('day.brokeMadness')}</Chip
		></span
	>
{/snippet}

{#snippet dayButton(characterId: CharacterId | undefined, seatId: SeatId)}
	<!-- eslint-disable grim/names-as-badges -- accessible names (aria-label) only -->
	{@const who = t('day.who', {
		character: game.characterName(characterId),
		seat: game.seatName(seatId)
	})}
	<!-- eslint-enable grim/names-as-badges -->
	{#if characterId && hasRuleDayControl(game.game, characterId, game.characters)}
		<RuleDayControl {game} {characterId} {seatId} {who} />
	{:else if characterId && usedButton(characterId)}
		{@const isUsed = used(seatId, characterId)}
		<Chip
			pressed={isUsed}
			aria-label={t('day.usedLabel', { who })}
			onclick={() => (isUsed ? askUnmarkUsed(seatId, characterId) : askUsed(seatId, characterId))}
		>
			<span class="tick" data-on={isUsed || undefined}><Icon name="check" /></span>{t('day.used')}
		</Chip>
	{:else if characterId && noteClaim(characterId)}
		{@const claim = noteClaim(characterId)}
		<Chip
			marked={hasNote({ characterId, seatId })}
			data-testid="claim"
			aria-label={t(CLAIM_KEYS[claim!].label, { who })}
			onclick={() => openNote({ characterId, seatId })}
		>
			{t(CLAIM_KEYS[claim!].name)}
		</Chip>
	{:else if markButton(characterId)}
		{@const mark = markButton(characterId)!}
		{@const on = dayMarkValue(g, mark) === true}
		<Chip pressed={on} data-testid={mark} onclick={() => askMark(mark, !on)}>
			<span class="tick" data-on={on || undefined}><Icon name="check" /></span>{t(
				`day.mark.${mark}`
			)}
		</Chip>
	{:else if characterId && savantButton(characterId)}
		{@const set = hasNote({ characterId, seatId })}
		<!-- Not set yet: recommended, in the accent colour. -->
		<Chip
			marked={set}
			class={set ? undefined : 'recommend'}
			data-testid="savant-info"
			aria-label={t('day.savantInfoLabel', { who })}
			onclick={() => onSavant?.(seatId)}
		>
			{t('day.savantInfo')}
		</Chip>
	{/if}
{/snippet}

<div class="panel">
	<!-- Pinned as the day scrolls (Trevor, 2026-10-17), headers under it; a wide day's left column.
	     The counts sit above the Game pane's tabs (DayCounts, Trevor 2026-11-17). -->
	{#if timer || onOpenNight}<div class="toolbar" data-testid="day-toolbar" {@attach pinnedRow}>
			{#if timer}<DayTimer alive={block.alive} {quiet} {town} />{/if}
			{#if onOpenNight}
				<Button icon="night" onclick={onOpenNight}>{t('day.nightOrder')}</Button>
			{/if}
		</div>{/if}
	<!-- Beside the toolbar on a wide screen (Trevor, 2026-10-23: L45), under it on a phone. -->
	<div class="sections">
		<DayAnnouncements {game} />
		<!-- Each day mark's switch, when its button isn't on the character's row. -->
		{#if !assistance.demonVotedButton}
			{#each marks as mark (mark)}
				<div class="demon-voted">
					<Toggle
						label={t(`day.mark.${mark}`)}
						checked={dayMarkValue(g, mark) === true}
						onChange={(checked) => askMark(mark, checked)}
					/>
				</div>
			{/each}
		{/if}
		{#if assistance.preDayReminders}
			<!-- Each group its own filled band, as the night's (Trevor, 2026-10-17; 2026-11-17). -->
			{#each reminders.groups as group (group.group)}
				<Collapsible
					title={group.title}
					storageKey={`day.group.${group.group}`}
					count={group.reminders.length}
				>
					<ul class="reminders rows">
						{#each group.reminders as reminder (reminder.key)}
							{@const head =
								reminder.segments[0]?.kind === 'character' ? reminder.segments[0] : undefined}
							<!-- The heading is the character; the rest is a written sentence (Trevor, 2026-10-18). -->
							{@const line = daySentence(head ? reminder.segments.slice(1) : reminder.segments)}
							{@const explained = explainBlock(
								line.segments.map((s) => (s.kind === 'text' ? s.text : ''))
							)}
							{@const character = head ? game.characters.get(head.ref.characterId) : undefined}
							{@const mad = buttonRows[reminder.key] ? undefined : madnessOf(reminder)}
							<li data-character={reminder.characterId}>
								{#if character}
									<!-- As the script draws it (Trevor, 2026-10-28), what is known under it. -->
									<CharacterPiece
										template="row"
										{character}
										info
										alignment={head?.ref.seatId ? g.seats[head.ref.seatId]?.alignment : undefined}
										playerName={head?.ref.seatId ? game.seatName(head.ref.seatId) : undefined}
									>
										{#snippet tags()}{@render jinxMark(character.id)}{/snippet}
										{#snippet abilityText()}<AbilityText text={character.ability} />{/snippet}
										<span class="state-line"
											>{@render sentence()}{#if buttonRows[reminder.key]}{@render dayEnd(
													reminder.characterId,
													buttonRows[reminder.key]
												)}{:else if mad}{@render madnessEnd(
													mad
												)}{:else if anyoneOf(reminder)}{@render anyoneEnd(
													anyoneOf(reminder)!
												)}{:else if stopRows[reminder.key]}<span class="day-end"
													><JinxStopChips
														{game}
														owner={character.id}
														stoppers={stopRows[reminder.key]}
													/></span
												>{:else if hasFinalDay(g, reminder.characterId, game.characters)}<span
													class="day-end"><FinalDay {game} /></span
												>{/if}</span
										>
										<BorrowedAbilityRows {game} seatId={head?.ref.seatId} />
										{@render tokens?.(character.id)}
									</CharacterPiece>
								{:else}
									<CharacterPiece template="entry" characterId={head?.ref.characterId}>
										{#snippet controls()}{@const seatId =
												buttonRows[reminder.key]}{#if seatId}{@render dayButton(
													reminder.characterId,
													seatId
												)}{:else if mad}{@render madnessEnd(mad)}{/if}{/snippet}
										{@render sentence()}
									</CharacterPiece>
								{/if}
								{#snippet sentence()}
									<span class="sentence" data-testid="day-state">
										{#each line.segments as segment, i (i)}
											{@const stop = line.stop && i === line.segments.length - 1}
											{#if segment.kind === 'character'}
												{@const at = segment.ref.seatId}
												<span class="glued"
													><CharacterPiece
														template="badge"
														characterId={segment.ref.characterId}
														alignment={at ? g.seats[at]?.alignment : undefined}
														playerName={at ? game.seatName(at) : undefined}
													/>{#if stop}.{/if}</span
												>
											{:else if segment.kind === 'value'}
												<!-- A value the Storyteller decides (the Yaggababble's phrase): tap to write it. -->
												<span
													><button
														type="button"
														class="prep-value"
														data-testid="prep-value"
														onclick={() => editValue(segment.characterId, segment.key)}
														>{#if segment.value && prepValueCharacter(segment.characterId, segment.key, game.characters)}{@render badge(
																segment.value,
																false
															)}{:else}({segment.value ?? segment.placeholder}){/if}</button
													>{#if stop}.{/if}</span
												>
											{:else}
												<span><GlossaryText segments={explained[i] ?? []} /></span>
											{/if}
										{/each}
									</span>
								{/snippet}
							</li>
						{/each}
					</ul>
				</Collapsible>
			{/each}
		{/if}
		{#if !assistance.preDayReminders || unlisted.length > 0}
			{@const listed = assistance.preDayReminders ? unlisted : seats.filter((s) => s.characterId)}
			<Collapsible title={t('day.abilities')} storageKey="day.abilities" count={listed.length}>
				<ul class="reminders rows">
					{#each listed as seat (seat.seatId)}
						{@const character = seat.characterId
							? game.characters.get(seat.characterId)
							: undefined}
						<li data-character={seat.characterId}>
							{#if character}
								<!-- As the reminders above: ring, band, ability, then the button. -->
								<CharacterPiece
									template="row"
									{character}
									info
									alignment={seat.alignment}
									playerName={game.seatName(seat.seatId)}
								>
									{#snippet tags()}{@render jinxMark(character.id)}{/snippet}
									{#snippet abilityText()}<AbilityText text={character.ability} />{/snippet}
									{#if hasDayButton(seat.characterId)}<span class="state-line"
											>{@render dayEnd(seat.characterId, seat.seatId)}</span
										>{/if}
									<BorrowedAbilityRows {game} seatId={seat.seatId} />
								</CharacterPiece>
							{/if}
						</li>
					{/each}
				</ul>
			</Collapsible>
		{/if}
	</div>
</div>

<NoteSheet bind:open={noteOpen} {game} target={noteTarget} />
<MadnessDeathDialog bind:open={madnessOpen} {game} offer={madness} />
<PrepValueDialog
	bind:open={valueOpen}
	{game}
	characterId={valueFor?.characterId}
	valueKey={valueFor?.key}
/>
<DayUseDialog bind:this={dayUse} {game} />

<!-- A character's jinxes with characters in play, on its band (JinxMark). -->
{#snippet jinxMark(id: CharacterId)}
	{@const own = jinxesOf(id)}
	{#if own.length > 0}<JinxMark characterId={id} jinxes={own} characters={game.characters} />{/if}
{/snippet}

<!-- A character as a badge; false inside a button, so it does not open the character. -->
{#snippet badge(id: CharacterId | undefined, interactive = true)}{#if id}<CharacterPiece
			template="badge"
			characterId={id}
			character={game.characters.get(id)}
			{interactive}
		/>{/if}{/snippet}
{#snippet pendingSlot(name: string)}{#if name === 'who'}{#if pending}<SeatBadge
				game={game.game}
				seatId={pending.seatId}
				characterId={pending.characterId}
				interactive={false}
			/>{/if}{:else if name === 'seat'}{#if pending}<SeatBadge
				game={game.game}
				seatId={pending.seatId}
			/>{/if}{:else if name === 'reminder' || name === 'now' || name === 'after'}<ReminderToken
			label={pending?.tokens?.[name === 'reminder' ? 'now' : name] ?? NO_ABILITY}
			character={pending ? game.characters.get(pending.characterId) : undefined}
			alignment={pending ? alignmentOf(game.game, pending.seatId) : undefined}
		/>{:else}{@render badge(pending?.characterId)}{/if}{/snippet}

<ConfirmDialog bind:open={pendingOpen} title={pending?.action ?? ''} onConfirm={confirmPending}>
	{#snippet heading()}
		<Sentence text={pending?.title ?? ''} fill={pendingSlot} />
	{/snippet}
	{#if pending}
		<p class="state">
			<span class="state-label">{t('day.now')}</span><Sentence
				text={pending.now}
				fill={pendingSlot}
			/>
		</p>
		<p class="state">
			<span class="state-label">{t('day.after')}</span><Sentence
				text={pending.after}
				fill={pendingSlot}
			/>
		</p>
	{/if}
</ConfirmDialog>

<style>
	/* Not .sections: its bands space themselves as every pane's do (Trevor, 2026-11-18). */
	.panel {
		display: grid;
		gap: var(--space-5);
		align-items: start;
	}
	.toolbar {
		position: sticky;
		top: 0;
		z-index: var(--z-pinned-bar);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		padding-block: var(--space-1);
		background: var(--dialog-background, var(--surface));
	}
	.demon-voted {
		min-width: calc(12 * var(--u));
	}
	.reminders {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* Laid out like a jinx (CharacterEntry): the ability, then the state and actions. */
	.reminders li :global(.body) {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
	/* While a section scrolls, its header stays just under the toolbar (Trevor, 2026-10-17). */
	.sections > :global(.collapsible > .head) {
		position: sticky;
		/* Tucked 1px under the toolbar, so no scrolled content shows between them (Trevor). */
		top: calc(var(--pin-top, 0rem) - 1px); /* px-ok: hairline overlap */
		z-index: var(--z-pinned);
		background: var(--dialog-background, var(--surface));
	}
	.glued {
		display: inline-flex;
		align-items: center;
	}
	.sentence {
		font-family: var(--font-ability);
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
	}
	.day-end {
		display: flex;
		align-items: center;
		margin-inline-start: auto;
	}
	/*
	 * Under the ability, a strip with what is known and the day's button as its square end,
	 * split off by a line (Trevor, 2026-10-24: option A). A long button ("Minion nominated")
	 * drops under the state on a narrow phone with large text, rather than widening the row.
	 */
	.state-line {
		display: flex;
		flex-wrap: wrap;
		align-items: stretch;
		gap: 0 var(--space-2);
		min-height: var(--tap-target);
		margin-top: var(--space-1);
		padding-inline-start: var(--space-2);
		border-radius: var(--radius-md);
		/* A see-through tint of the text (the hover tint), so the list's edge still shows. */
		background: var(--surface-hover);
		overflow: hidden;
	}
	/* Beside the button wherever a few words fit, so the strip stays one row in a narrow pane. */
	.state-line .sentence {
		flex: 1 1 6rem;
		align-self: center;
		padding-block: var(--space-1);
	}
	.state-line .day-end {
		align-items: stretch;
	}
	.state-line .day-end :global(.chip) {
		border: 0;
		border-inline-start: var(--card-border);
		border-radius: 0;
		padding-inline: var(--space-2);
		font-size: 0.85rem;
	}
	/*
	 * Character rows read as one list split by dividers, not boxes with the background showing
	 * between them (Trevor, 2026-10-23: L44), and with no box around them, as the script's.
	 */
	.rows > li {
		padding-block: var(--space-2);
	}
	.rows > li + li {
		border-top: var(--card-border);
	}
	/* The tick is always laid out, so pressing Used never changes the chip's width. */
	.tick {
		display: inline-grid;
		visibility: hidden;
	}
	.tick[data-on] {
		visibility: visible;
	}
	.day-end :global(.recommend) {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--on-accent);
	}
	.state {
		margin: 0 0 var(--space-2);
	}
	.state-label {
		display: inline-block;
		min-width: calc(4 * var(--u));
		margin-right: var(--space-2);
		font-weight: 700;
	}
	/*
	 * A wide day in two columns (Trevor, 2026-10-23: L45): the timer, counts and Night order
	 * stay put on the left while the day's sections scroll on the right.
	 */
	@container day (min-width: 60rem) {
		.panel {
			grid-template-columns: minmax(22rem, 1fr) minmax(0, 2fr);
		}
	}
	/* Reads as the sentence's own words, underlined as something to tap. */
	.prep-value {
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-decoration: underline dotted;
		cursor: pointer;
	}
</style>
