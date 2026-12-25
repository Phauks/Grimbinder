<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import StepFoot from './StepFoot.svelte';
	import StepHead from './StepHead.svelte';
	import AbilityText from '#lib/features/characters/AbilityText.svelte';
	import SeatBadge from '#lib/features/board/SeatBadge.svelte';
	import { sideSwipe } from './side-swipe.ts';
	import StepPiece from './StepPiece.svelte';
	import NightAlerts from './NightAlerts.svelte';
	import StepAfflictions from './StepAfflictions.svelte';
	import StepIfChosen from './StepIfChosen.svelte';
	import ChangeCharacterStep from './ChangeCharacterStep.svelte';
	import StorytellerAbilityStep from './StorytellerAbilityStep.svelte';
	import GainedAbilityStep from './GainedAbilityStep.svelte';
	import MadAsStep from './MadAsStep.svelte';
	import InfoNumberToken from './InfoNumberToken.svelte';
	import HeldInfo, { recordHeldNumber } from './HeldInfo.svelte';
	import JinxChoiceStep from './JinxChoiceStep.svelte';
	import CountdownStep from './CountdownStep.svelte';
	import ChosenKillStep from './ChosenKillStep.svelte';
	import TallyKillStep from './TallyKillStep.svelte';
	import NoAttackStep from './NoAttackStep.svelte';
	import NightSuggested from './NightSuggested.svelte';
	import StorytellerVisit from '#lib/features/grimoire/StorytellerVisit.svelte';
	import NightShownTo from './NightShownTo.svelte';
	import NightYesNo from './NightYesNo.svelte';
	import TravellerAlignment from '#lib/features/grimoire/seats/TravellerAlignment.svelte';
	import SetupAlignmentStep from './SetupAlignmentStep.svelte';
	import TravellerJoins from '#lib/features/grimoire/seats/TravellerJoins.svelte';
	import type { CharacterId } from '#lib/core/data/index.ts';
	import { gameNightNumber } from '#lib/core/rules/game-phase.ts';
	import { believesDemon } from '#lib/core/rules/night/evil-info.ts';
	import { falseInfoSource } from '#lib/core/rules/night/info/reliability.ts';
	import {
		TRAVELLER_ALIGNMENT_STEP,
		TRAVELLER_JOINS_STEP
	} from '#lib/core/rules/setup/traveller-alignment.ts';
	import { seesGrimoire } from '#lib/core/rules/night/sees-grimoire.ts';
	import { alignmentOf, type SeatId } from '#lib/core/model/index.ts';
	import type { InfoChoice, InfoPicker } from '#lib/core/rules/night/info/picker.ts';
	import type { Night } from '#lib/core/model/overrides.ts';
	import type { NightStep } from '#lib/core/rules/night/night-order.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { askedPlayers } from '#lib/core/rules/night/asked-players.ts';
	import AskTokens from './AskTokens.svelte';
	import StepReminderRow from './StepReminderRow.svelte';
	import type { PaneTokenDrag } from '#lib/features/grimoire/hosting/pane-tokens.ts';
	import { gameRuleset, typePlural } from '#lib/features/reference/game-words.svelte.ts';
	import NightTextLines from '#lib/features/reference/NightTextLines.svelte';
	import {
		nightTextStepLines,
		rowsOnLines,
		stepNightText
	} from '#lib/core/rules/night/night-text.ts';
	import EvilInfoCards from '#lib/features/show/EvilInfoCards.svelte';
	import StepInfoTokens from '#lib/features/info-tokens/StepInfoTokens.svelte';
	import {
		cardsOnLines,
		stepInfoCards,
		stepNumberCard,
		withChosen,
		blankCard,
		blankCharacters,
		type FilledInfoToken
	} from '#lib/core/rules/night/info-token-characters.ts';
	import { trueCharacter } from '#lib/core/model/index.ts';
	import { infoTokensNamedIn, type InfoToken } from '#lib/core/data/info-tokens.ts';
	import ShowToPlayer from '#lib/features/show/ShowToPlayer.svelte';
	import type { ComponentProps } from 'svelte';
	import StepWalkNotes from './StepWalkNotes.svelte';
	import type { ShownInfoCard } from '#lib/features/show/shown.ts';
	import ShowToPlayerButton from '#lib/features/show/ShowToPlayerButton.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { seatMisfits } from '#lib/features/grimoire/board.ts';
	import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
	import { cardLabel, givesNumber, seatName, stepName } from './night-steps.ts';
	import { stepHolders } from '#lib/core/rules/night/board-steps.ts';
	import { reminderCopies, stepTokenCharacter, tokenRows } from '#lib/features/board/reminders.ts';
	import SeatChooser from '#lib/features/grimoire/seats/SeatChooser.svelte';
	import ReminderMoveConfirm from '#lib/features/grimoire/reminders/ReminderMoveConfirm.svelte';
	import { shownCommands } from './record-shown.ts';
	import StepJinxes from './StepJinxes.svelte';
	import StepTalk from './StepTalk.svelte';
	import StepSendNames from './StepSendNames.svelte';
	import { provideNightSend, type SendCards } from '#lib/features/show/night-send.svelte.ts';
	import StepCardSend from './StepCardSend.svelte';
	import SendToPlayer from '#lib/features/show/SendToPlayer.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * One night step, filled in with help (Trevor, 2026-10-16): TPI's text, who has the
	 * character, its reminders to place or move onto a chosen seat, and Show to player. It is
	 * the Night tab of the board's pane (Trevor, 2026-11-16), beside the board, so a token
	 * placed from it goes straight onto a seat; Previous and Next at the pane's foot.
	 */
	interface Props {
		grimoire: Grimoire;
		step: NightStep | undefined;
		night: Night;
		/**
		 * Info tokens, for the steps that show the player something; with a token, opened
		 * straight at that card (one the step's text names, Trevor 2026-10-19), with the
		 * characters the step's rules fill in; with `send` its cards go there, not on this screen.
		 */
		onInfoTokens: (token?: InfoToken, filled?: FilledInfoToken, send?: SendCards) => void;
		/** Demon info with no bluffs yet: open the Demon bluffs sheet. */
		onChooseBluffs?: () => void;
		/** A Traveller's alignment by draw. */
		onDraw: (seatId: string) => void;
		/** Tonight's steps, to move to the one before or after without ticking anything. */
		steps?: readonly NightStep[];
		onStep?: (step: NightStep) => void;
		/** A player who looks at the Grimoire (the Spy, the Widow): the board, shown clean. */
		onShowGrimoire?: () => void;
		/**
		 * A reminder put on, or moved to, a seat tapped on the board (Trevor, 2026-11-06), the
		 * step closed meanwhile; false for the list of players instead.
		 */
		onPlace?: (
			reminder: { characterId: CharacterId; label: string },
			at?: { reminderId: string; seatId: SeatId }
		) => boolean;
		/** A reminder's token dragged from the step onto the board, beside it (pane-tokens.ts). */
		onDrag?: PaneTokenDrag;
		/** Back to the board, for something shown over it (a phone's pane covers the board). */
		onClose?: () => void;
		/** Tonight's Next (NightWalk.next); without it Next only moves. */
		onNext?: () => void;
		/** Tonight's End night, in Next's place on the last step (StepFoot). */
		onEndNight?: () => void;
		/** What special rules say about tonight's step, beside the board (no strip there). */
		walkNotes?: ComponentProps<typeof StepWalkNotes>;
		/** Closes the step to tonight's checklist. */
		onList?: () => void;
	}

	let {
		grimoire,
		step,
		night,
		onInfoTokens,
		onChooseBluffs,
		onDraw,
		steps = [],
		onStep,
		onShowGrimoire,
		onPlace,
		onDrag,
		onClose,
		onNext,
		onEndNight,
		walkNotes,
		onList
	}: Props = $props();

	// Previous and Next inside the step, by icon or a sideways swipe (Trevor, 2026-10-17).
	const index = $derived(step ? steps.findIndex((s) => s.id === step.id) : -1);
	function go(by: number) {
		const next = steps[index + by];
		if (index >= 0 && next) onStep?.(next);
	}
	const swipe = sideSwipe(go);

	const game = $derived(grimoire.game);
	const characters = $derived(grimoire.open.characters);
	const holders = $derived(step ? stepHolders(game, step, characters) : []);
	const send = provideNightSend(() => ({
		open: grimoire.open,
		step,
		holders,
		tonight: !!onNext && !grimoire.open.viewOnly
	}));
	const believers = $derived(holders.filter((s) => believesDemon(game, s, characters)));
	/**
	 * The character's own reminder tokens, one row per copy the game has (the Mathematician's
	 * five "Abnormal", Trevor 2026-10-17), each placed or moved on its own.
	 */
	const total = $derived(reminderCopies(game, characters, grimoire.copies, grimoire.bankCopies));
	/** Whose tokens the step places: a gained ability's, not its holder's (M50). */
	const tokensOf = $derived(step ? stepTokenCharacter(step, characters) : undefined);
	const rows = $derived(
		// A jinx's night choice places none of its character's reminders (JinxChoiceStep).
		tokensOf && !step?.jinxChoice ? tokenRows(game, tokensOf, total) : []
	);
	/** The players asked whom they choose, and the row their Ask sits above (AskTokens). */
	const asks = $derived.by(() => {
		if (!send.on || !tokensOf || rows.length === 0) return [];
		const { id } = tokensOf;
		return send.holders.flatMap((seatId) => {
			const asked = askedPlayers(game, seatId, id, night, characters);
			const row = asked && rows.find((r) => r.label === asked.tokens[0]);
			return row ? [{ seatId, asked, above: row.key }] : [];
		});
	});

	let moveConfirm = $state<ReturnType<typeof ReminderMoveConfirm>>();
	let choosing = $state<{ label: string; at?: { reminderId: string } } | undefined>();
	let chooserOpen = $state(false);

	/**
	 * A card that shows the true character of a player the Storyteller taps first (the
	 * Dreamer's, Trevor 2026-10-24): which player is asked here, then the card opens.
	 */
	let asking = $state<{ token: InfoToken; filled: FilledInfoToken; to?: SendCards } | undefined>();
	let askOpen = $state(false);
	// eslint-disable-next-line grim/names-as-badges -- the dialog's spoken name; its heading shows the badge
	const askTitle = $derived(`${step?.character?.name ?? ''} chose`);
	function chooseCard(token: InfoToken, filled?: FilledInfoToken) {
		if (filled?.chosenAt === undefined) return onInfoTokens(token, filled, send.taken());
		asking = { token, filled, to: send.taken() };
		askOpen = true;
	}
	/**
	 * The player was chosen: the card opens with their character in its place. `shownAs` is the
	 * character a Valid Information row shows them as (the Recluse as a Minion); else their own.
	 */
	function chosen(seatId: SeatId, shownAs?: CharacterId) {
		askOpen = false;
		const ask = asking;
		const id = shownAs ?? trueCharacter(game, seatId, characters);
		const character = id ? characters.get(id) : undefined;
		if (!ask) return;
		// Under the Vortox the waking Townsfolk's card must not show the true character.
		const type = step?.character?.type;
		const mustBeFalse = type !== undefined && falseInfoSource(game, characters, type) !== undefined;
		onInfoTokens(
			ask.token,
			character ? withChosen(ask.filled, character, mustBeFalse, gameRuleset()) : ask.filled,
			ask.to
		);
	}
	/**
	 * The seats the token being put doesn't fit, faded in the list (Trevor, 2026-10-27: only
	 * valid picks, e.g. only Minions for the Preacher).
	 */
	const misfits = $derived.by(() => {
		const id = tokensOf?.id;
		if (!choosing || !id) return undefined;
		return seatMisfits(
			game,
			{ characterId: id, label: choosing.label },
			characters,
			grimoire.pastPicks
		);
	});
	function choose(label: string, at?: { reminderId: string; seatId: SeatId }) {
		const id = tokensOf?.id;
		if (id && onPlace?.({ characterId: id, label }, at)) return;
		choosing = { label, at };
		chooserOpen = true;
	}
	function put(seatId: SeatId) {
		chooserOpen = false;
		if (choosing) putOn(choosing.label, choosing.at, seatId);
		choosing = undefined;
	}
	/** One copy of `label` onto `seatId`: moved there if on the board, else placed. */
	function putOn(label: string, at: { reminderId: string } | undefined, seatId: SeatId) {
		const id = tokensOf?.id;
		if (!id) return;
		if (at) moveConfirm?.request(at.reminderId, seatId);
		else grimoire.run({ type: 'AddReminder', seatId, reminder: { characterId: id, label } });
	}

	/** The characters this step changed players into tonight (ChangeCharacterStep), the latest last. */
	let stepChanges = $state<readonly CharacterId[]>([]);
	$effect.pre(() => {
		void step?.id;
		stepChanges = [];
	});
	/**
	 * The step's text as numbered lines (Trevor, 2026-11-06), every step alike: Minion info,
	 * Demon info, Dusk and Dawn are "treated like character" (`step-parts.test.ts`).
	 */
	const textLines = $derived(step ? stepNightText(step, night) : undefined);
	/** Minion info and Demon info: their cards are the lines after their text. */
	const evilStep = $derived(
		step?.id === 'minioninfo' || step?.id === 'demoninfo' ? step.id : undefined
	);
	/** The info token cards the step offers (`stepInfoCards`). */
	const stepCards = $derived(
		step?.character
			? stepInfoCards(
					step.character,
					step.reminder,
					{ prepValues: game.prepValues, game, characters, changed: stepChanges },
					step.infoTokenCharacters
				)
			: []
	);
	/**
	 * A step that gives a number offers its number card (Trevor, 2026-10-18), starting at the
	 * suggested number when the game knows one: the character's own (the Duchess's, Trevor
	 * 2026-12-16), else "Your number is".
	 */
	const numberStep = $derived(!!step && givesNumber(step));
	const numberToken = $derived(stepNumberCard(stepCards));
	const numberCard = $derived(numberToken.text);
	const numberMax = $derived(
		numberToken.asks?.value?.kind === 'number' ? numberToken.asks.value.max : undefined
	);
	/** The step's cards, each on the line naming it; its number card has its own row below. */
	const placedCards = $derived(
		cardsOnLines(
			textLines ? nightTextStepLines(textLines) : [],
			numberStep ? stepCards.filter((c) => c.token !== numberToken) : stepCards
		)
	);
	/** Each row under the line naming its token; the rest under Reminders (M75). */
	/** Valid Information sits on the first line of a step with text, not Minion or Demon info's. */
	const infoOnLine = $derived(!!textLines && !evilStep);
	const rowsPlaced = $derived(rowsOnLines(textLines, rows));
	/** The lines whose card was shown at this step, drawn as marked; forgotten on a new step. */
	let shownLines = $state<readonly number[]>([]);
	$effect.pre(() => {
		void step?.id;
		shownLines = [];
		send.named = true;
	});
	/** "You are", when the step's text names it. */
	const youAreCard = $derived(infoTokensNamedIn(step?.reminder).find((t) => t.id === 'you-are'));

	/**
	 * The step's card filled in from the player chosen, if it has one (the Dreamer's "This
	 * player is"): a Valid Information row's Show to player opens it for that row's player, so
	 * the other token is picked too, never the one character alone.
	 */
	const chosenCard = $derived(stepCards.find((c) => c.filled?.chosenAt !== undefined));
	/**
	 * The chosen card blank, for "Any other" while the information may be false; a step with
	 * no such card shows a blank card of characters (`blankCharacters`).
	 */
	const blank = $derived(
		chosenCard?.filled && { ...chosenCard, filled: blankCard(chosenCard.filled) }
	);
	function showChosen(seatId: SeatId, shownAs: CharacterId) {
		if (!chosenCard?.filled) return;
		asking = { token: chosenCard.token, filled: chosenCard.filled, to: send.taken() };
		chosen(seatId, shownAs);
	}
	let showOpen = $state(false);
	/** Shown: the step's character, or a suggested answer's (the Undertaker's). */
	let shownId = $state<CharacterId | undefined>();
	/** A card from Minion info or Demon info, shown instead of the step's character. */
	let shownCard = $state<ShownInfoCard | undefined>();
	const shownCharacter = $derived(
		shownId ? characters.get(shownId) : (step?.character ?? undefined)
	);

	/** Over the open step: on this screen, or on the player's own when Send opened it. */
	function present(card: ShownInfoCard) {
		const to = send.taken();
		if (to) return to([card]);
		shownId = undefined;
		shownCard = card;
		showOpen = true;
	}
	function presentCharacter(id: CharacterId) {
		const to = send.taken();
		const character = characters.get(id);
		if (to) return character && to([{ characters: [{ character }] }]);
		shownCard = undefined;
		shownId = id;
		showOpen = true;
	}

	let number = $state(0);
	$effect.pre(() => {
		const answer = step?.info?.kind === 'answer' ? step.info.answers[0] : undefined;
		number = answer?.kind === 'number' ? answer.value : 0;
	});
	/** A row of Valid Information shown to the player is recorded (`record-shown.ts`). */
	function record(picker: InfoPicker, choice: InfoChoice) {
		if (grimoire.open.viewOnly) return;
		for (const command of shownCommands(game, characters, picker, choice)) grimoire.run(command);
	}
	/** The Yes/No info token, only its answer, as the Info tokens sheet shows it. */
	const showAnswer = (answer: string) => present({ detail: answer });
	function showNumber(n: number) {
		recordHeldNumber(grimoire, step, holders, n); // Kept for tomorrow under One Day More.
		present({ title: numberCard, detail: String(n) });
	}
</script>

{#snippet evilCards(id: 'minioninfo' | 'demoninfo')}
	<EvilInfoCards
		{game}
		{characters}
		step={id}
		{textLines}
		name={step ? stepName(step) : undefined}
		onShow={present}
		onChooseBluffs={() => {
			onClose?.();
			onChooseBluffs?.();
		}}
	/>
{/snippet}

<!-- The night, not the step: the step's row beneath already names it (Trevor, 2026-11-06). -->
{#snippet reminderRow({
	label,
	at,
	copy,
	key
}: (typeof rows)[number])}{#each asks.filter((a) => a.above === key) as { seatId, asked } (seatId)}<AskTokens
			{seatId}
			{asked}
			{rows}
			onplace={(token) => putOn(token.label, token.at, token.seatId)}
		/>{/each}<StepReminderRow
		{game}
		{characters}
		character={tokensOf}
		{label}
		{at}
		log={grimoire.open.session.log}
		{copy}
		onagain={(seatId) => putOn(label, at, seatId)}
		onchoose={() => choose(label, at)}
		onreturn={(id) => moveConfirm?.requestReturn(id)}
		ondrag={onDrag &&
			tokensOf &&
			((x, y, end) => onDrag({ characterId: tokensOf.id, label }, at, x, y, end))}
	/>{/snippet}

<!-- data-walk: tonight's walk-through, as the strip is (the tests step through either). -->
<section
	class="night-step"
	aria-label={night === 'first' ? 'First night' : 'Other nights'}
	data-walk={onNext ? '' : undefined}
	data-step={onNext ? index + 1 : undefined}
	data-steps={onNext ? steps.length : undefined}
>
	{#if step}<span class="visually-hidden" aria-hidden="true" data-walk-name>{stepName(step)}</span
		>{/if}
	<StepHead
		{night}
		noShow={!step?.character}
		tonight={onNext && gameNightNumber(game)}
		{onList}
		onShow={() => {
			shownCard = undefined;
			shownId = undefined;
			showOpen = true;
		}}
	/>
	{#if walkNotes}<StepWalkNotes {...walkNotes} />{/if}
	<!-- The step scrolls on its own under its header. -->
	<div
		class="scroll"
		{@attach moreGlow}
		role="group"
		aria-label="Night step"
		data-step-name={step ? stepName(step) : undefined}
		onpointerdown={swipe.start}
		onpointerup={swipe.end}
		onpointercancel={swipe.cancel}
	>
		{#if step}
			<!-- A step heads with the standard row, as every list of characters shows it (Trevor,
			     2026-11-02): icon in its ring, the name band with who wakes, a character's whole
			     ability beneath. Dusk, Dawn and the info steps are the same row with their picture
			     (Trevor, 2026-11-05). -->
			{@const one = !step.storytellerAbility && holders.length === 1 ? holders[0] : undefined}
			{#snippet seats()}{#each holders as s (s)}<SeatBadge {game} seatId={s} />{/each}{/snippet}
			<div class="row-head">
				<StepPiece
					{step}
					template={step.character ? 'row' : 'name'}
					info
					alignment={one && step.character ? alignmentOf(game, one) : undefined}
					playerName={one ? seatName(game, one) : undefined}
				>
					{#snippet tags()}
						<!-- An ability the Storyteller holds wakes nobody: the Storyteller acts. -->
						{#if step.storytellerAbility}<span class="who" data-testid="step-who"
								>{t('day.storyteller')}</span
							>{/if}
					{/snippet}
					<!-- Several players under the band, on every kind of step alike, so the band keeps
					     its name (Trevor, 2026-11-06: Minion info "conform totally" with a character). -->
					{#if !step.storytellerAbility && holders.length > 1}<span
							class="who"
							data-testid="step-who">{@render seats()}</span
						>{/if}
					{#snippet abilityText()}{#if step.character}<span data-testid="step-ability"
								><AbilityText text={step.character.ability} names={[step.character.name]} /></span
							>{/if}{/snippet}
				</StepPiece>
			</div>
			<!-- Tonight's only, and not for an ability the Storyteller holds, which wakes nobody. -->
			{#if onNext && !step.storytellerAbility}<StepTalk
					{holders}
					together={step.id === 'minioninfo'}
				/>
				{#if step.info || numberStep || asks.length > 0 || placedCards.rest.length + placedCards.onLine.flat().length > 0}<StepSendNames
					/>{/if}{/if}
			<!-- What to do comes before any information (Trevor, 2026-10-20). Every step's text
			     is its Steps, Dusk, Dawn and the info steps too (Trevor, 2026-11-06: "treated
			     like character with the night order steps and eyes"); Minion info's and Demon
			     info's cards are its next lines, each with the same eye. -->
			<!-- Valid Information: on the first line (Trevor, 2026-11-09), else after the Steps. -->
			{#snippet validInfo()}
				<HeldInfo {grimoire} {step} seats={holders} onShowAnswer={showAnswer} />
				<!-- The Cerenovus's chosen character, marked ! by the mad player (madAs, M36). -->
				<MadAsStep {grimoire} {step} />
				<NightSuggested
					{grimoire}
					{step}
					onShowNumber={numberStep ? showNumber : undefined}
					onShowAnswer={showAnswer}
					onRecord={record}
					onShowChosen={chosenCard ? showChosen : undefined}
					onShowBlank={(count) => {
						const card = blank ?? blankCharacters(count);
						onInfoTokens(card.token, card.filled, send.taken());
					}}
					onShow={presentCharacter}
					onShowCharacters={(set) => {
						// Every token on one card, as the Godfather is shown its Outsiders; with none,
						// the card says so ("No Outsiders", Trevor 2026-10-28).
						present(
							set.value.length === 0
								? { title: `No ${typePlural(set.type)}` }
								: {
										characters: set.value.flatMap((id) => {
											const character = characters.get(id);
											return character ? [{ character }] : [];
										})
									}
						);
					}}
				/>
				<NightShownTo {grimoire} {step} onShowCard={present} />
				<NightYesNo
					{grimoire}
					{step}
					onShowAnswer={showAnswer}
					onRecord={record}
					pickOnBoard={!!onDrag}
				/>
			{/snippet}
			<!-- Who is drunk or poisoned, as its own section (Trevor, 2026-10-17), above the Steps:
			     it is weighed before the step is run (Trevor, 2026-11-17). -->
			<StepAfflictions {grimoire} {step} />
			{#if textLines}
				<h3>Steps</h3>
				<!-- Minion info's and Demon info's cards sit on the lines that say to show them, as a
				     character's info tokens do (EvilInfoCards draws the same NightTextLines). -->
				{#if evilStep}{@render evilCards(evilStep)}{:else}
					<NightTextLines
						steps={textLines}
						character={step.character}
						name={stepName(step)}
						alignment={one && step.character ? alignmentOf(game, one) : undefined}
						marked={(i) => shownLines.includes(i)}
					>
						{#snippet lineExtra(i)}{#each placedCards.onLine[i] ?? [] as card, c (c)}<StepCardSend
									{card}
									what="line:{i}:{c}"
									onchoose={chooseCard}
								/>{/each}{#if i === 0 && infoOnLine}<span class="line-info"
									>{@render validInfo()}</span
								>{/if}{#if rowsPlaced.onLine[i]}<span
									class="line-reminders"
									data-testid="line-reminders"
									>{#each rowsPlaced.onLine[i] as row (row.key)}{@render reminderRow(
											row
										)}{/each}</span
								>{/if}{/snippet}
						{#snippet lineEnd(
							i
						)}{#each placedCards.onLine[i] ?? [] as card, c (c)}<ShowToPlayerButton
									alone
									what="line:{i}:{c}"
									aria-label={cardLabel(card, characters)}
									onclick={() => {
										if (!shownLines.includes(i)) shownLines = [...shownLines, i];
										chooseCard(card.token, card.filled);
									}}
								/>{/each}{/snippet}
					</NightTextLines>
				{/if}
			{/if}
			<!-- The board itself, for as long as they need (Trevor, 2026-10-30); the step closes
			     under it and comes back with its X. -->
			{#if step.character && onShowGrimoire && seesGrimoire(step.character)}
				<Button
					variant="quiet"
					icon="showToPlayer"
					onclick={() => {
						onClose?.();
						onShowGrimoire();
					}}>{t('day.showBoard')}</Button
				>
				<div class="send-grimoire">
					<SendToPlayer what="grimoire" onsend={({ key }) => send.grimoire(key)} />
				</div>
			{/if}
			<JinxChoiceStep {grimoire} {step} />
			<NightAlerts {grimoire} {step} withoutImpaired />
			<StepIfChosen {grimoire} {step} />
			<StepJinxes {grimoire} {step} />
			{#if step.id === TRAVELLER_JOINS_STEP}
				<TravellerJoins {grimoire} travellers={step.travellers ?? []} />
			{/if}
			{#if step.id === TRAVELLER_ALIGNMENT_STEP}
				<TravellerAlignment
					{grimoire}
					travellers={step.travellers ?? []}
					onDraw={(seatId) => {
						onClose?.();
						onDraw(seatId);
					}}
				/>
			{/if}
			<!-- Two Storytellers (the Knaves): whom each waking player went to for their info. -->
			{#if step.info?.kind === 'answer' || step.info?.kind === 'picker'}
				{#each holders as seatId (seatId)}
					<StorytellerVisit
						{game}
						{characters}
						{seatId}
						seatLabel={// eslint-disable-next-line grim/names-as-badges -- the group's accessible name only
						seatName(game, seatId)}
						run={(command) => grimoire.run(command)}
					/>
				{/each}
			{/if}
			{#if step.setupAlignments}
				<SetupAlignmentStep {grimoire} onShow={present} />
			{/if}
			{#if !infoOnLine}{@render validInfo()}{/if}
			{#if step.character}
				<!-- Over the open step, as with a suggestion's Show to player. -->
				<ChangeCharacterStep
					{grimoire}
					{step}
					onChanges={(ids) => (stepChanges = ids)}
					onShow={(id) => {
						// With "You are" when the step's text names it: the player learns their new
						// character (the Pit-Hag's "Show the *YOU ARE* token & their new character token").
						const character = characters.get(id);
						if (youAreCard && character)
							present({ title: youAreCard.text, characters: [{ character }] });
						else presentCharacter(id);
					}}
				/>
				<StorytellerAbilityStep {grimoire} {step} onShow={presentCharacter} />
				<!-- The Philosopher's chosen good character (gainedFrom.choose). -->
				<GainedAbilityStep {grimoire} {step} />
				<!-- The Courtier's Drunk 1, 2, 3: moved on each other night, as its text says. -->
				{#if night === 'other'}<CountdownStep {grimoire} {step} />{/if}
				<!-- The Ojo's named character, the Al-Hadikhia's live or die. -->
				<ChosenKillStep {grimoire} {step} />
				<!-- The Yaggababble's phrase count from the day just ended. -->
				<TallyKillStep {grimoire} {step} />
				<!-- M15a: the Toymaker's No attack, on the Demon's step. -->
				<NoAttackStep {grimoire} {step} />
			{/if}
			{#if numberStep}
				<InfoNumberToken
					bind:number
					card={numberCard}
					max={numberMax ?? Math.max(game.seating.length, 1)}
					onShow={showNumber}
				/>
			{/if}
			<!-- Every card Minion info or Demon info can show (Trevor, 2026-10-18), in its Steps;
			     on its own only when the step has no text. -->
			{#if evilStep && !textLines}{@render evilCards(evilStep)}{/if}
			<!-- A player who believes they are the Demon is shown a fake world (Trevor, 2026-10-29). -->
			{#each believers as seatId (seatId)}
				<EvilInfoCards
					{game}
					{characters}
					step="believer"
					believer={seatId}
					{night}
					onShow={present}
					onChooseBluffs={() => {
						onClose?.();
						onChooseBluffs?.();
					}}
					onFakeChange={(info) => grimoire.run({ type: 'SetFakeEvilInfo', seatId, info })}
				/>
			{/each}
			<!-- The info tokens the text names, ready to show (Trevor, 2026-10-19). Over the open
			     step, which stays open under the sheet, as with onShow above. -->
			<StepInfoTokens cards={placedCards.rest} {characters} onchoose={chooseCard} />
			{#each placedCards.rest as card, c (c)}<StepCardSend
					{card}
					what="rest:{c}"
					onchoose={chooseCard}
				/>{/each}
			{#if rowsPlaced.rest.length > 0}
				<h3>Reminders</h3>
				<ul class="reminders">
					{#each rowsPlaced.rest as row (row.key)}
						<li>{@render reminderRow(row)}</li>
					{/each}
				</ul>
			{/if}
		{/if}
	</div>
	{#if steps.length > 0}<StepFoot {steps} {index} {go} {onNext} {onEndNight} />{/if}
</section>

<ShowToPlayer
	bind:open={showOpen}
	characters={shownCharacter ? [{ character: shownCharacter }] : []}
	cards={shownCard && [shownCard]}
/>

<SeatChooser
	bind:open={chooserOpen}
	title={choosing ? `Put ${choosing.label} on` : 'Put on'}
	{game}
	{characters}
	{misfits}
	onChoose={put}
/>

<SeatChooser bind:open={askOpen} title={askTitle} {game} {characters} onChoose={chosen}>
	{#snippet heading()}
		{#if step?.character}<CharacterPiece
				template="badge"
				characterId={step.character.id}
				character={step.character}
				interactive={false}
			/>{/if} chose
	{/snippet}
</SeatChooser>

<ReminderMoveConfirm bind:this={moveConfirm} {grimoire} />

<style>
	.night-step {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
	}
	.scroll {
		flex: 1;
		min-height: 0;
		/* The pane's inset inside the scroll box (StorytellerPane). */
		padding-inline: var(--pane-gutter, 0rem);
		overflow-y: auto;
		/* Room kept for the scrollbar, so nothing moves as it comes and goes (Trevor, 2026-11-17). */
		scrollbar-gutter: stable;
		overscroll-behavior: contain;
	}
	.who {
		margin: 0;
		color: var(--on-surface-muted);
	}
	/* Several waking players, under the band: they wrap onto more lines rather than run off
	   the right edge (Trevor, 2026-11-08), as the Minions card in the Steps does. */
	span.who {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		min-width: 0;
	}
	.row-head {
		margin-bottom: var(--space-1);
	}
	h3 {
		margin: var(--space-2) 0 var(--space-1);
		font-size: 1rem;
	}
	/* Room under each token for its words' band, and beside it for words wider than it. */
	.reminders {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.reminders li {
		padding: 0 0 var(--space-2) var(--space-2);
	}
	/* Under the line that names the token, in the step's own words' column (M75). */
	.line-info {
		display: block;
		font-family: var(--font-body);
	}
	.send-grimoire {
		margin-top: var(--space-2);
	}
	.line-reminders {
		display: grid;
		/* Never wider than the step: a row's seat name shortens instead (Trevor, 2026-11-12). */
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
		padding-top: var(--space-2);
	}
</style>
