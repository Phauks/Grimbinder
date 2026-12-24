<!--
	Choosing who a seat is, for the seat sheet: the character picker and the confirmations a
	change asks for, a Traveller's alignment, an alignment change from ⋯, and an ability held
	without a token (the Boffin's, on the Demon).
-->
<script lang="ts">
	import { hostPicksTeam } from '#lib/core/model/late-players.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { Alignment, CharacterId } from '#lib/core/data/index.ts';
	import { charactersInPlay, trueCharacter, type SeatId } from '#lib/core/model/index.ts';
	import {
		alignmentLabel,
		startsOn,
		typeText,
		winningTeamIds
	} from '#lib/features/reference/game-words.svelte.ts';
	import { rulesOf } from '#lib/core/data/rules-of.ts';
	import { abilityGivers } from '#lib/core/rules/abilities/gained-abilities.ts';
	import { barredAbilities, jinxedPartners } from '#lib/core/rules/jinxes/jinxes.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import BoardReminder from '#lib/features/board/BoardReminder.svelte';
	import AlignmentPill from '#lib/features/board/AlignmentPill.svelte';
	import CharacterPicker from '#lib/features/grimoire/seats/CharacterPicker.svelte';
	import JinxedPick from '#lib/features/grimoire/night/JinxedPick.svelte';
	import SeatBadge from '#lib/features/board/SeatBadge.svelte';
	import TableCheck from '#lib/features/grimoire/TableCheck.svelte';
	import {
		reminderPlacing,
		recommendedTravellers,
		seatTypes
	} from '#lib/features/grimoire/board.ts';
	import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
	import { placedLook } from '#lib/features/board/reminders.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChangeList from '#lib/ui/primitives/ChangeList.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';

	interface Props {
		grimoire: Grimoire;
		seatId: SeatId | undefined;
		/** Opens the alignment draw for a seat, kept by the board (Trevor, 2026-10-19). */
		onDraw?: (seatId: SeatId) => void;
	}

	let { grimoire, seatId, onDraw }: Props = $props();

	const game = $derived(grimoire.game);
	const characters = $derived(grimoire.open.characters);
	const seat = $derived(seatId === undefined ? undefined : game.seats[seatId]);
	const number = $derived(seatId === undefined ? 0 : game.seating.indexOf(seatId) + 1);
	const character = $derived(seat?.characterId ? characters.get(seat.characterId) : undefined);
	const title = $derived(seat ? (seat.playerName ?? t('common.seat', { number })) : '');

	/** The teams a seat may be on: those that win as a team, and the one its character starts on. */
	const teams = $derived.by(() => {
		const own = character && startsOn(character);
		return winningTeamIds(own ? [own] : []);
	});

	let pickerOpen = $state(false);
	let alignmentFor = $state<CharacterId | undefined>();
	let alignmentOpen = $state(false);
	/** A character change waiting for its confirmation (the seat already had one). */
	let changeTo = $state<CharacterId | undefined>();
	let changeOpen = $state(false);
	let clearOpen = $state(false);
	let heldOpen = $state(false);

	/** Opens the character picker. */
	export function choose() {
		pickerOpen = true;
	}
	/** Opens the picker for an ability held without a token (the Boffin's, on the Demon). */
	export function chooseHeld() {
		heldOpen = true;
	}
	/** Changes the seat's alignment (the ⋯ menu). */
	export function chooseAlignment() {
		alignmentFor = undefined;
		alignmentOpen = true;
	}

	let jinxed = $state<JinxedPick>();
	function pick(id: CharacterId) {
		pickerOpen = false;
		if (!seatId || id === seat?.characterId) return;
		// A jinx may say it can't be in play with a character in play: ask first.
		if (jinxed) jinxed.pick(seatId, id, () => picked(id));
		else picked(id);
	}
	function picked(id: CharacterId) {
		if (seat?.characterId) {
			changeTo = id;
			changeOpen = true;
			return;
		}
		assign(id);
	}

	/**
	 * The previous character's reminders, wherever they are, that a change of character
	 * takes off the board (Trevor, 2026-10-16), unless another seat still has that character.
	 */
	const dropped = $derived.by(() => {
		const old = seat?.characterId;
		if (!old || !seatId) return [];
		const still = game.seating.some((id) => id !== seatId && game.seats[id].characterId === old);
		if (still) return [];
		return game.seating.flatMap((id) =>
			game.seats[id].reminders
				.filter((r) => r.characterId === old)
				.map((reminder) => ({ seatId: id, reminder }))
		);
	});
	function confirmChange() {
		changeOpen = false;
		const to = changeTo;
		changeTo = undefined;
		if (!to) return;
		for (const { reminder } of dropped)
			grimoire.run({ type: 'RemoveReminder', reminderId: reminder.reminderId });
		assign(to);
	}

	function assign(id: CharacterId) {
		if (!seatId) return;
		const chosen = characters.get(id);
		// A Traveller needs its alignment chosen, unless the seat already has one.
		if (hostPicksTeam(game, seat, chosen?.type) && seat?.alignment === undefined) {
			alignmentFor = id;
			alignmentOpen = true;
			return;
		}
		grimoire.run({ type: 'AssignCharacter', seatId, characterId: id });
	}

	/** Finishes assigning a Traveller, or changes the seat's alignment from the … menu. */
	function pickAlignment(alignment: Alignment | undefined) {
		alignmentOpen = false;
		if (seatId && alignmentFor)
			grimoire.run({ type: 'AssignCharacter', seatId, characterId: alignmentFor, alignment });
		else if (seatId && alignment && alignment !== seat?.alignment)
			grimoire.run({ type: 'SetAlignment', seatId, alignment });
		alignmentFor = undefined;
	}

	/** Assigns the Traveller with no alignment yet, then opens the draw for the seat. */
	function drawAlignment() {
		const id = seatId;
		pickAlignment(undefined);
		if (id) onDraw?.(id);
	}

	// ── An ability held without a token ──
	// Another character's `givesAbility` gives this player an ability: the Boffin's
	// not-in-play good character on the Demon (https://wiki.bloodontheclocktower.com/Boffin).
	const giver = $derived.by(() => {
		const id = seatId === undefined ? undefined : abilityGivers(game, seatId, characters)[0];
		const rule = id ? rulesOf(id, characters)?.givesAbility : undefined;
		return id && rule ? { id, rule } : undefined;
	});
	const held = $derived(
		seat?.abilities?.find((a) => giver !== undefined && a.via === giver.id)?.characterId
	);
	// Not in play (`notInPlay`), and none a jinx bars (the Boffin's Demon cannot have the
	// Drunk ability, https://wiki.bloodontheclocktower.com/Boffin#Related_Jinxes).
	const heldExclude = $derived.by(() => {
		if (!giver) return [];
		const barred = barredAbilities(giver.id, game.script, characters);
		if (!giver.rule.notInPlay) return barred.filter((id) => id !== held);
		// A jinx may allow one in play, with a spare token (the Boffin's Village Idiot).
		const spare = jinxedPartners(giver.id, 'spareToken', game.script, characters);
		const tokens = charactersInPlay(game);
		const truly = game.seating.flatMap((s) => trueCharacter(game, s, characters) ?? []);
		const inPlay = [...tokens, ...truly].filter((id) => !spare.includes(id));
		return [...new Set([...inPlay, ...barred])].filter((id) => id !== held);
	});
	function hold(characterId: CharacterId | undefined) {
		heldOpen = false;
		if (seatId && giver)
			grimoire.run({ type: 'SetHeldAbility', seatId, via: giver.id, characterId });
	}
</script>

<CharacterPicker
	bind:open={heldOpen}
	title={`Ability ${title} holds`}
	{characters}
	script={game.script}
	types={giver?.rule.types ?? []}
	current={held}
	exclude={heldExclude}
	onPick={hold}
	onNone={held ? () => hold(undefined) : undefined}
/>

<CharacterPicker
	bind:open={pickerOpen}
	title={`Character for ${title}`}
	{characters}
	script={game.script}
	types={seatTypes(game.script)}
	recommended={recommendedTravellers(game.script, characters)}
	faded={(c) => jinxed?.note(seatId, c)}
	current={seat?.characterId}
	onPick={pick}
	onNone={seat?.characterId
		? () => {
				pickerOpen = false;
				clearOpen = true;
			}
		: undefined}
/>

<JinxedPick bind:this={jinxed} {game} {characters} />

<!-- Every change of state says what it is now and what it becomes (Trevor, 2026-10-16). -->
<ConfirmDialog bind:open={changeOpen} title="Change character?" onConfirm={confirmChange}>
	{#if seat?.characterId && changeTo}
		<ChangeList>
			<dt>Player</dt>
			<dd>
				{#if seatId}<SeatBadge {game} {seatId} />{/if}
			</dd>
			<dt>Current role</dt>
			<dd>
				<CharacterPiece
					template="badge"
					characterId={seat.characterId}
					{character}
					alignment={seat.alignment}
				/>
			</dd>
			<dt>New role</dt>
			<dd>
				<CharacterPiece
					template="badge"
					characterId={changeTo}
					character={characters.get(changeTo)}
				/>
			</dd>
		</ChangeList>
		<p class="note">
			Reminders on this player will remain in place. Reminders from the previous character will be
			removed.
		</p>
		<h3>Removed</h3>
		{#if dropped.length === 0}
			<NoneState icon="reminder" text={t('none.reminders')} />
		{:else}
			<ul class="dropped" data-testid="dropped-reminders">
				{#each dropped as { seatId: on, reminder } (reminder.reminderId)}
					<li>
						<!-- The token itself, as on the board (Trevor, 2026-10-30). -->
						<BoardReminder
							{...placedLook(reminder, characters)}
							{...reminderPlacing(game, reminder, characters)}
						/>
						<span>on <SeatBadge {game} {characters} seatId={on} /></span>
					</li>
				{/each}
			</ul>
		{/if}
	{/if}
</ConfirmDialog>

<ConfirmDialog
	bind:open={clearOpen}
	title="Remove character?"
	danger
	onConfirm={() => seatId && grimoire.run({ type: 'ClearCharacter', seatId })}
>
	<ChangeList>
		<dt>Now</dt>
		<dd><SeatBadge {game} {characters} {seatId} /></dd>
		<dt>Becomes</dt>
		<dd><strong>{title}</strong>, no character</dd>
	</ChangeList>
	{#if clearOpen && seatId}<TableCheck {game} {characters} kind="remove-character" {seatId} />{/if}
</ConfirmDialog>

<Dialog
	bind:open={alignmentOpen}
	title="Alignment"
	description={alignmentFor ? typeText('{traveller_many} can be good or evil.') : undefined}
>
	{#if alignmentFor}
		<div class="choices">
			<Button onclick={() => pickAlignment('good')}>Good</Button>
			<Button onclick={() => pickAlignment('evil')}>Evil</Button>
			<!-- The Traveller draws it from face-down tokens (Trevor, 2026-10-19). -->
			{#if onDraw}<Button onclick={drawAlignment}>Draw</Button>{/if}
			<!-- Often chosen later: the night order asks for it first (Trevor, 2026-10-16). -->
			<Button variant="quiet" onclick={() => pickAlignment(undefined)}>Decide later</Button>
		</div>
	{:else if teams.length > 2}
		<!-- More than two teams: each other team is a button (Trevor, 2026-12-22). -->
		<ChangeList>
			<dt>Now</dt>
			<dd>
				<SeatBadge {game} {characters} {seatId} /> is <AlignmentPill alignment={seat?.alignment} />
			</dd>
			<dt>Becomes</dt>
			<dd class="choices becomes">
				{#each teams.filter((team) => team !== seat?.alignment) as team (team)}
					<Button onclick={() => pickAlignment(team)}><AlignmentPill alignment={team} /></Button>
				{/each}
			</dd>
		</ChangeList>
	{:else}
		{@const next = seat?.alignment === 'evil' ? 'good' : 'evil'}
		<ChangeList>
			<dt>Now</dt>
			<dd>
				<SeatBadge {game} {characters} {seatId} /> is <AlignmentPill alignment={seat?.alignment} />
			</dd>
			<dt>Becomes</dt>
			<dd>
				{#if seat?.alignment === undefined}<AlignmentPill alignment="good" /> or <AlignmentPill
						alignment="evil"
					/>{:else}<AlignmentPill alignment={next} />{/if}
			</dd>
		</ChangeList>
		<div class="choices">
			{#if seat?.alignment === undefined}
				<Button onclick={() => pickAlignment('good')}>{alignmentLabel('good')}</Button>
				<Button onclick={() => pickAlignment('evil')}>{alignmentLabel('evil')}</Button>
			{:else}
				<ModalActions
					onCancel={() => (alignmentOpen = false)}
					onConfirm={() => pickAlignment(next)}
				/>
			{/if}
		</div>
	{/if}
</Dialog>

<style>
	.note {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	h3 {
		margin: var(--space-2) 0 0;
		font-size: 0.95rem;
		color: inherit;
	}
	.dropped,
	.dropped li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1);
	}
	/* Room under each token for its words' band. */
	.dropped {
		gap: var(--space-3);
		margin: 0;
		padding: 0 0 var(--space-2);
		list-style: none;
	}
	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-top: var(--space-3);
	}
	.choices.becomes {
		margin-top: 0;
	}
</style>
