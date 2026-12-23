<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { ruleCharacterIds } from '#lib/core/model/selectors.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import AbilityText from '#lib/features/characters/AbilityText.svelte';
	import type { Character, CharacterId } from '#lib/core/data/index.ts';
	import { rulesOf } from '#lib/core/data/rules-of.ts';
	import { ruleReminders, type ReminderId } from '#lib/core/model/index.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import CharacterDialog from '#lib/features/characters/CharacterDialog.svelte';
	import BoardReminder from '#lib/features/board/BoardReminder.svelte';
	import ReminderTokenRow from '#lib/features/board/ReminderTokenRow.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { reminderPlacing } from './board.ts';
	import CharacterPicker from '#lib/features/grimoire/seats/CharacterPicker.svelte';
	import type { Grimoire } from './grimoire.svelte.ts';
	import { placedLook } from '#lib/features/board/reminders.ts';
	import { kindOf, ruleKinds, type RuleKind } from './rule-stacks.ts';
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import { typeWord } from '#lib/core/data/ruleset/ports.ts';
	import InGameSpecialRules from '#lib/features/modes/InGameSpecialRules.svelte';

	/**
	 * Fabled and Loric are rules of the game, not seats (Trevor, 2026-10-17): the dialogs the
	 * board's rule tokens open. Adding one, one's entry with its reminders, all of them at once
	 * from the corner stack, and removing one. The tokens themselves stay on the board, where
	 * their reminders are dragged. An ability the Storyteller holds (the Plague Doctor's
	 * Minion) opens here too, to change or remove it.
	 */
	interface Props {
		grimoire: Grimoire;
		/** A spectator reads, never changes. */
		watching?: boolean;
		/** Opens one of a rule character's reminders. */
		onReminder: (reminderId: ReminderId) => void;
	}

	let { grimoire, watching = false, onReminder }: Props = $props();

	const game = $derived(grimoire.game);
	const characters = $derived(grimoire.open.characters);
	const ruleset = $derived(rulesetOf(game.script));
	/** The game's rule characters' types: Clocktower's Fabled and Loric, none in Werewolf. */
	const ruleTypes = $derived(ruleKinds(ruleset));

	let ruleOpen = $state(false);
	let ruleShown = $state<CharacterId | undefined>();
	let ruleShownOpen = $state(false);
	/** One corner stack's Fabled or Loric at once. */
	let rulesGroupOpen = $state(false);
	let rulesGroupKind = $state<RuleKind | undefined>();
	const rulesGroupType = $derived(rulesGroupKind ?? ruleTypes[0]);
	const rulesGroup = $derived(
		ruleCharacterIds(game).filter((id) => kindOf(id, characters, ruleset) === rulesGroupType)
	);
	const removeRuleLabel = (name: string) => `Remove ${name} from the game`;
	let ruleRemoveOpen = $state(false);
	const ruleShownCharacter = $derived(ruleShown ? characters.get(ruleShown) : undefined);
	// Tapping a Fabled or Loric token opens its entry, as a seat's token does (Trevor, 2026-10-18).
	let ruleDetails = $state<Character | undefined>();
	let ruleDetailsOpen = $state(false);

	/** Picks a rule to add: a Fabled or Loric, or a special rule. */
	export function add(): void {
		ruleOpen = true;
	}

	/** One Fabled or Loric's entry, with its reminders. */
	export function show(id: CharacterId): void {
		ruleShown = id;
		ruleShownOpen = true;
	}

	/** One stack's Fabled or Loric at once. */
	export function showAll(kind?: RuleKind): void {
		rulesGroupKind = kind;
		rulesGroupOpen = true;
	}

	// An ability the Storyteller holds, by the character that gave it.
	let abilityVia = $state<CharacterId | undefined>();
	let abilityOpen = $state(false);
	let abilityPickOpen = $state(false);
	let abilityRemoveOpen = $state(false);
	const abilityHeld = $derived(
		game.storytellerAbilities?.find((a) => a.via === abilityVia)?.characterId
	);
	const abilityCharacter = $derived(abilityHeld ? characters.get(abilityHeld) : undefined);
	const abilityTypes = $derived(
		(abilityVia && rulesOf(abilityVia, characters)?.givesAbility?.types) || []
	);

	/** An ability the Storyteller holds, given by `via`. */
	export function showAbility(via: CharacterId): void {
		abilityVia = via;
		abilityOpen = true;
	}

	function setAbility(characterId: CharacterId | undefined) {
		abilityPickOpen = false;
		if (characterId === undefined) abilityOpen = false;
		if (abilityVia) grimoire.run({ type: 'SetStorytellerAbility', via: abilityVia, characterId });
	}

	/** A character's details, as its token opens them. */
	export function details(character: Character): void {
		ruleDetails = character;
		ruleDetailsOpen = true;
	}
</script>

<!-- A Fabled or Loric's reminders in its dialog; a tap opens one. -->
{#snippet heldList(id: CharacterId)}
	<!-- Nothing, not even an empty row's room, when it holds none (Trevor, 2026-10-31: "hella
	     blank space"); placed ones under a Reminders header (Trevor, 2026-10-18). -->
	{#if ruleReminders(game, id).length > 0}
		<h3 class="held-head">Reminders</h3>
		<!-- The tokens themselves, as on the board (Trevor, 2026-10-30). -->
		<div class="held-list" role="group" aria-label="Reminders">
			<ReminderTokenRow inline>
				{#each ruleReminders(game, id) as reminder (reminder.reminderId)}
					<BoardReminder
						{...placedLook(reminder, characters)}
						{...reminderPlacing(game, reminder, characters)}
						ariaLabel={reminder.label}
						onTap={() => onReminder(reminder.reminderId)}
					/>
				{/each}
			</ReminderTokenRow>
		</div>
	{/if}
{/snippet}

<!-- One Add rule for every rule (M103, Trevor 2026-12-19 picked A): the game's rule
     characters (Fabled and Loric), then its special rules as switches. -->
<CharacterPicker
	bind:open={ruleOpen}
	title={t('modes.addRule')}
	{characters}
	script={game.script}
	types={ruleTypes}
	alwaysAll
	onPick={(characterId) => {
		ruleOpen = false;
		grimoire.run({ type: 'AddRuleCharacter', characterId });
	}}
>
	{#snippet after(query: string)}
		<InGameSpecialRules {game} {ruleset} {query} run={(command) => grimoire.run(command)} />
	{/snippet}
</CharacterPicker>

<!-- eslint-disable-next-line grim/names-as-badges -- the rule character's own details, under its token -->
<Dialog bind:open={ruleShownOpen} title={ruleShownCharacter?.name ?? ''}>
	{#if ruleShownCharacter}
		{@const shown = ruleShownCharacter}
		<CharacterPiece template="row" character={shown} info={details}>
			{#snippet abilityText()}<AbilityText text={shown.ability} names={[shown.name]} />{/snippet}
			{@render heldList(shown.id)}
		</CharacterPiece>
	{/if}
	{#snippet headActions()}
		<!-- Beside the close X (Trevor, 2026-10-17); a red trash icon, named for screen readers. -->
		<DeleteButton
			label="Remove from the game"
			disabled={watching}
			onclick={() => (ruleRemoveOpen = true)}
		/>
	{/snippet}
</Dialog>

{#if ruleDetails}<CharacterDialog bind:open={ruleDetailsOpen} character={ruleDetails} />{/if}

<!-- One stack's, each as every list draws a character (CharacterRow). -->
<Dialog
	bind:open={rulesGroupOpen}
	title={rulesGroupType ? typeWord(ruleset, rulesGroupType).many : ''}
>
	<ul class="rules-group">
		{#each rulesGroup as id (id)}
			{@const character = characters.get(id)}
			{#if character}
				<li>
					<CharacterPiece template="row" {character} info={details}>
						{#snippet controls()}
							<DeleteButton
								label={removeRuleLabel(character.name)}
								disabled={watching}
								onclick={() => {
									ruleShown = id;
									ruleRemoveOpen = true;
								}}
							/>
						{/snippet}
						{@render heldList(id)}
					</CharacterPiece>
				</li>
			{/if}
		{/each}
		{#if rulesGroup.length === 0}<NoneState
				as="li"
				icon="fabled"
				text={t('none.characters')}
			/>{/if}
	</ul>
</Dialog>

<Dialog bind:open={abilityOpen} title={t('day.hostAbility')}>
	{#if abilityCharacter}
		{@const held = abilityCharacter}
		<CharacterPiece template="row" character={held} info={details}>
			{#snippet abilityText()}<AbilityText text={held.ability} names={[held.name]} />{/snippet}
		</CharacterPiece>
		<div class="actions">
			<Button variant="quiet" disabled={watching} onclick={() => (abilityPickOpen = true)}
				>Change</Button
			>
		</div>
	{/if}
	{#snippet headActions()}
		<DeleteButton
			label={t('day.hostAbilityRemove')}
			disabled={watching}
			onclick={() => (abilityRemoveOpen = true)}
		/>
	{/snippet}
</Dialog>

<CharacterPicker
	bind:open={abilityPickOpen}
	title={t('day.hostAbility')}
	{characters}
	script={game.script}
	types={abilityTypes}
	current={abilityHeld}
	onPick={setAbility}
/>

<ConfirmDialog
	bind:open={abilityRemoveOpen}
	title={t('day.hostAbilityRemoveAsk')}
	danger
	onConfirm={() => setAbility(undefined)}
>
	{#if abilityHeld}
		<dl class="change">
			<dt>Now</dt>
			<dd>
				The Storyteller has <CharacterPiece
					template="badge"
					characterId={abilityHeld}
					character={abilityCharacter}
				/>
			</dd>
			<dt>Becomes</dt>
			<dd><NoneState inline /></dd>
		</dl>
	{/if}
</ConfirmDialog>

<ConfirmDialog
	bind:open={ruleRemoveOpen}
	title="Remove from the game?"
	danger
	onConfirm={() => {
		ruleShownOpen = false;
		if (ruleShown) grimoire.run({ type: 'RemoveRuleCharacter', characterId: ruleShown });
	}}
>
	{#if ruleShown}
		<dl class="change">
			<dt>Now</dt>
			<dd>
				<CharacterPiece template="badge" characterId={ruleShown} character={ruleShownCharacter} /> in
				play
			</dd>
			<dt>Becomes</dt>
			<dd>Not in play</dd>
		</dl>
	{/if}
</ConfirmDialog>

<style>
	.change {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--space-1) var(--space-3);
		margin: 0;
	}
	.change dt {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	.change dd {
		margin: 0;
	}
	.held-head {
		margin: var(--space-2) 0 0;
		font-size: 0.8rem;
		color: var(--on-surface-muted);
	}
	.held-list {
		margin-top: var(--space-2);
	}
	.actions {
		display: flex;
		justify-content: flex-end;
		margin-top: var(--space-3);
	}
	/* Rows as tall as their contents, however tall the sheet (Trevor, 2026-10-30). */
	.rules-group {
		display: grid;
		align-content: start;
		gap: var(--space-3);
		margin: 0 0 var(--space-3);
		padding: 0;
		list-style: none;
	}
</style>
