<script lang="ts">
	import type { CharacterId } from '#lib/core/data/index.ts';
	import type { DayUse } from '#lib/core/data/character-rules.ts';
	import { alignmentOf, type SeatId } from '#lib/core/model/index.ts';
	import {
		dayUseAnswer,
		dayUseDeath,
		dayUseSuggestion,
		isDayUseAlly
	} from '#lib/core/rules/day/day-claims.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import ReminderToken from '#lib/features/characters/ReminderToken.svelte';
	import Sentence from '#lib/features/characters/Sentence.svelte';
	import { slot } from '#lib/features/characters/slots.ts';
	import SeatChooser from '#lib/features/grimoire/seats/SeatChooser.svelte';
	import ChangeList from '#lib/ui/primitives/ChangeList.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import SeatBadge from '#lib/features/board/SeatBadge.svelte';
	import type { DayPort } from './day-port.ts';
	import { ruleSources } from '#lib/core/rules/rule-sources.ts';
	import { delaysDayInfo, infoDelayOf } from '#lib/core/rules/night/info/held-info.ts';
	import { playedRules } from '#lib/features/modes/game-mode.ts';

	/**
	 * Marking a day ability used asks who it was used on (Trevor, 2026-10-30): the player the
	 * Slayer chose, the Virgin's nominator, the nominee the Judge ruled on (`dayUse` in its
	 * rules block). When today's nominations already name them, the confirm opens with them
	 * filled in; otherwise the seats come first. Either way the player can be changed, or left
	 * as None, before Confirm (warn, never lock).
	 *
	 * An ability that kills the player straight away (`dayUse.kills`: the Slayer, Psychopath,
	 * Gangster, Gunslinger, Golem) adds Dies, switched on when its `deathCause` says the player
	 * dies (`dayUseDeath`), off when it can't kill them or the Storyteller must decide (a
	 * Recluse shot by the Slayer, a poisoned Slayer). Confirm then marks them dead by it.
	 *
	 * An ability that answers (`dayUse.answer`: the Puzzlemaster's guess) adds what to tell its
	 * player about the player picked (`dayUseAnswer`): the Demon for a right guess, anyone but
	 * the Demon for a wrong one.
	 *
	 * An ability that kills an ally (`dayUse.who: 'ally'`: the Doomsayer, used by any living
	 * player) offers every seat, its own player's included, with those who aren't a living
	 * player of their alignment faded (`isDayUseAlly`); the Storyteller picks.
	 *
	 * An ability that calls a vote instead (`dayUse.vote`: the Cult Leader's cult vote,
	 * https://wiki.bloodontheclocktower.com/Cult_Leader) asks no player: the confirm opens
	 * straight away with whether the vote passed, off to start with. A passed cult vote is a
	 * game end the End game prompt offers (`cult-joined`), never automatic.
	 */
	interface Props {
		game: DayPort;
	}

	let { game }: Props = $props();

	interface Use {
		seatId: SeatId;
		characterId: CharacterId;
		rule: DayUse;
	}
	// TPI's reminder token text (game data, not interface text).
	const NO_ABILITY = 'No Ability';

	let use = $state<Use>();
	let on = $state<SeatId>();
	let dies = $state(false);
	let passed = $state(false);
	/** The token that marks it used: "No Ability", or its own (the Golem's May Not Nominate). */
	const spent = $derived(use?.rule.spentToken ?? NO_ABILITY);
	let chooserOpen = $state(false);
	let confirmOpen = $state(false);
	/** For an `ally` use: the seats that are not a living player of its player's alignment. */
	const misfits = $derived.by(() => {
		const u = use;
		if (u?.rule.who !== 'ally') return undefined;
		return new Set(game.game.seating.filter((s) => !isDayUseAlly(game.game, u.seatId, s)));
	});

	/** Starts asking for one seat's ability. */
	export function ask(next: Use) {
		use = next;
		passed = false;
		const who = next.rule.who;
		pick(who ? dayUseSuggestion(game.game, next.seatId, who) : undefined);
		if (on || !who) confirmOpen = true;
		else chooserOpen = true;
	}

	function pick(seatId: SeatId | undefined) {
		on = seatId;
		dies =
			use?.rule.kills === true &&
			seatId !== undefined &&
			dayUseDeath(game.game, use.characterId, seatId, game.characters) === 'dies';
	}

	function chose(seatId: SeatId | undefined) {
		pick(seatId);
		chooserOpen = false;
		confirmOpen = true;
	}

	function change() {
		confirmOpen = false;
		chooserOpen = true;
	}

	function confirm() {
		if (!use) return;
		const { seatId, characterId } = use;
		game.run({
			type: 'UseAbility',
			seatId,
			characterId,
			...(on ? { on } : {}),
			...(use.rule.vote ? { passed } : {})
		});
		if (on && dies && use.rule.kills)
			game.run({ type: 'SetDead', seatId: on, dead: true, cause: characterId });
	}

	const who = slot('who');
	const answer = $derived(
		use && on
			? dayUseAnswer(game.game, use.seatId, use.characterId, on, game.characters)
			: undefined
	);
	/**
	 * One Day More's Signal Failure (`infoDelay`): the answer is worked out now and given
	 * tomorrow, so the confirm says when to tell it.
	 */
	const kept = $derived.by(() => {
		if (!use || !answer) return false;
		const delay = infoDelayOf(ruleSources(game.game, game.characters, playedRules(game.game)));
		return delaysDayInfo(game.game, use.characterId, game.characters, delay);
	});
	const token = $derived(
		use ? game.characters.get(use.characterId)?.reminders.includes(spent) : false
	);
</script>

{#snippet fill(name: string)}{#if !use}{:else if name === 'who'}<SeatBadge
			game={game.game}
			seatId={use.seatId}
			characterId={use.characterId}
			interactive={false}
		/>{:else if name === 'seat'}<SeatBadge
			game={game.game}
			seatId={use.seatId}
		/>{:else if name === 'reminder'}<ReminderToken
			label={spent}
			character={game.characters.get(use.characterId)}
			alignment={alignmentOf(game.game, use.seatId)}
		/>{:else}<CharacterPiece
			template="badge"
			characterId={use.characterId}
			character={game.characters.get(use.characterId)}
			interactive={false}
		/>{/if}{/snippet}

<SeatChooser
	bind:open={chooserOpen}
	title={use?.rule.who ? t(`day.useWho.${use.rule.who}`, { who }) : ''}
	game={game.game}
	characters={game.characters}
	exclude={use?.rule.who === 'chosen' || use?.rule.who === 'ally' ? undefined : use?.seatId}
	{misfits}
	onChoose={chose}
	onNone={() => chose(undefined)}
>
	{#snippet heading()}
		{#if use?.rule.who}<Sentence text={t(`day.useWho.${use.rule.who}`, { who })} {fill} />{/if}
	{/snippet}
</SeatChooser>

<ConfirmDialog bind:open={confirmOpen} title={t('day.markUsed')} onConfirm={confirm}>
	{#snippet heading()}
		<Sentence text={t('day.markUsedTitle', { who })} {fill} />
	{/snippet}
	{#if use}
		<ChangeList testid="day-use">
			<dt>{t('day.now')}</dt>
			<dd><Sentence text={t('day.markUsedNow', { who })} {fill} /></dd>
			<dt>{t('day.after')}</dt>
			<dd>
				<Sentence
					text={token
						? t('day.markUsedAfterToken', { who, reminder: slot('reminder') })
						: t('day.markUsedAfter', { who })}
					{fill}
				/>
			</dd>
			{#if use.rule.who}
				{@const role = t(`day.useOn.${use.rule.who}`)}
				<dt>{role}</dt>
				<dd>
					<!-- eslint-disable grim/names-as-badges -- accessible name (aria-label) only -->
					<Chip
						data-testid="day-use-on"
						aria-label={t('day.useOnChange', {
							role,
							name: on ? game.seatName(on) : t('day.useOnNone')
						})}
						onclick={change}
						>{#if on}<SeatBadge game={game.game} seatId={on} interactive={false} />{:else}{t(
								'day.useOnNone'
							)}{/if}</Chip
					>
					<!-- eslint-enable grim/names-as-badges -->
				</dd>
			{/if}
			{#if use.rule.vote}
				<dt>{t(`day.useVote.${use.rule.vote}`)}</dt>
				<dd>
					<Toggle
						hideLabel
						label={t(`day.useVote.${use.rule.vote}`)}
						checked={passed}
						onChange={(value) => (passed = value)}
					/>
				</dd>
			{/if}
			{#if answer}
				<dt>{t('day.useAnswer')}</dt>
				<dd data-testid="day-use-answer" data-kind={answer.kind}>
					{#if answer.kind === 'right' || answer.kind === 'wrong'}
						{t(answer.kind === 'right' ? 'day.useAnswerRight' : 'day.useAnswerWrong')}
						{#each answer.demons as demon (demon)}<SeatBadge
								game={game.game}
								seatId={demon}
							/>{:else}{t('day.useOnNone')}{/each}
					{:else}
						{t(answer.kind === 'any' ? 'day.useAnswerAny' : 'day.useAnswerDead')}
					{/if}
				</dd>
				{#if kept}
					<dt>{t('day.useAnswerWhen')}</dt>
					<dd data-testid="day-use-kept">{t('day.useAnswerTomorrow')}</dd>
				{/if}
			{/if}
			{#if use.rule.kills && on}
				<dt>{t('day.useDies')}</dt>
				<dd>
					<!-- eslint-disable grim/names-as-badges -- hidden label (accessible name) only -->
					<Toggle
						hideLabel
						label={t('day.useDiesLabel', { name: game.seatName(on) })}
						checked={dies}
						onChange={(value) => (dies = value)}
					/>
					<!-- eslint-enable grim/names-as-badges -->
				</dd>
			{/if}
		</ChangeList>
	{/if}
</ConfirmDialog>
