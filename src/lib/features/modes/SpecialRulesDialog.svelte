<script lang="ts">
	import type { Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import AbilityText from '#lib/features/characters/AbilityText.svelte';
	import {
		combineRules,
		type GameMode,
		type RuleConflict,
		type SpecialRule,
		type StackedPick,
		STANDARD,
		switched,
		type SwitchChoices
	} from '#lib/core/modes/index.ts';
	import type { Character, CharacterId } from '#lib/core/data/index.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { keepSearchKind } from '#lib/features/workshop/search-kind.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
	import { customRules, findRule } from './custom-rules.svelte.ts';
	import { allModes, customModes, findMode } from './custom-modes.svelte.ts';
	import { heldModes, heldRules } from './held-picks.ts';
	import { betaName, forGame } from './game-fit.ts';
	import ModeInspectDialog from './ModeInspectDialog.svelte';
	import { shownAbout } from './shown-about.ts';
	import SpecialRuleRow from './SpecialRuleRow.svelte';
	import { conflictText, matchingRules } from './rule-search.ts';

	/**
	 * A game's special rules, on Character selection (Trevor, 2026-10-29; New game's until then.
	 * 2026-10-18: rules stack on a game mode, modes don't mix): one switch per rule, on in the
	 * order chosen. Two that set the same part differently are listed as conflicts; they warn,
	 * never stop the game starting. Each rule shows its description under its switch (Trevor,
	 * 2026-10-19), or the author's own rule text until he has approved one; everything else is
	 * behind Inspect. A rule's own switches sit under it in the list, usable while it is on
	 * (Trevor, 2026-10-31: no "In this game" restating them, it only duplicated the list and
	 * moved things about).
	 * Design: /mnt/project-files/world-cup-rules/format-design.md.
	 * On New game the same dialog picks the game modes too, as "Modes and rules" (Trevor,
	 * 2026-12-17: one framework, "allow stacking rules until there is potential unavoidable
	 * overlap, and show storytellers the conflicts"; one button, one dialog, picked as option A):
	 * the first mode picked is the game's, every other stacks on it like a rule.
	 * Below them, the optional rules of the characters on the script (Trevor, 2026-10-30: an
	 * official character's optional rule is its own functionality, not a special rule), each
	 * a switch beside the character's badge, whose page has the rule's wiki text.
	 * The rules inside the script come first, on until switched off (Trevor, 2026-12-22).
	 * The app has no rules of its own (Trevor, 2026-12-23: "Workshop only, once published"), and
	 * no game modes but Standard (2026-12-25: "Game modes should be their own workshop item"), so
	 * each list holds what's on this device, each with Share and Delete, and Find in Workshop
	 * beneath it.
	 */
	interface Props {
		open: boolean;
		/** The game's mode: the first picked, else Standard. */
		mode: GameMode;
		/** The game modes stacked on it, in the order picked. */
		modes?: readonly GameMode[];
		/**
		 * New game's picks of game modes, in order: given, the dialog lists every mode for the
		 * game to switch on or off, and is titled Modes and rules.
		 */
		modePicks?: { ids: readonly string[]; onChange: (ids: string[]) => void };
		/** The game being set up: only rules written for it are listed (game-fit.ts). */
		ruleset: Ruleset;
		/**
		 * The rules the script brings, on with it (Trevor picked "On with the script",
		 * 2026-12-22): their own section, first, and in no other.
		 */
		fromScript?: readonly SpecialRule[];
		/**
		 * The Script builder's: the script's own rules to write, at the top of From this script.
		 * The rules on are then the script's to bring, and there is no game with optional rules.
		 */
		scriptText?: Snippet;
		/** The chosen rules' ids, in the order chosen. */
		ruleIds: readonly string[];
		onChange: (ids: string[]) => void;
		/** The Storyteller's choices for rules' own switches (core/modes/switches.ts). */
		choices: SwitchChoices;
		onSwitch: (choices: SwitchChoices) => void;
		/** Import, which takes a mode or rule by link, file or JSON. */
		onadd: () => void;
		/** The characters with an optional rule, each on or off for this game. */
		optionalRules?: readonly {
			characterId: CharacterId;
			character?: Character;
			on: boolean;
			text?: string;
		}[];
		onOptionalRule?: (characterId: CharacterId, on: boolean) => void;
	}

	let {
		open = $bindable(),
		mode,
		modes = [],
		modePicks,
		ruleset,
		fromScript = [],
		scriptText,
		ruleIds,
		onChange,
		choices,
		onSwitch,
		onadd,
		optionalRules = [],
		onOptionalRule
	}: Props = $props();

	const ruleOf = (id: string) => fromScript.find((r) => r.id === id) ?? findRule(id);
	const chosen = $derived(ruleIds.flatMap((id) => ruleOf(id) ?? []));
	const conflicts = $derived(combineRules(mode, [...modes, ...chosen]).conflicts);
	let inspecting = $state<GameMode | SpecialRule | undefined>();
	let inspectOpen = $state(false);
	let deleting = $state<StackedPick | undefined>();
	let deleteOpen = $state(false);
	let sharing = $state<StackedPick | undefined>();
	let shareOpen = $state(false);

	let term = $state('');
	/** The app's own or this device's rules, less those listed as the script's. */
	const listed = (rules: readonly SpecialRule[]) =>
		forGame(rules, ruleset).filter((r) => !fromScript.some((s) => s.id === r.id));
	const shownFromScript = $derived(matchingRules(fromScript, term));
	// With those a game of one's own comes with, which are its author's to change, not this list's.
	const shownHeld = $derived(matchingRules(listed(heldRules()), term));
	const shownCustom = $derived(matchingRules(listed(customRules.list), term));
	const listedOn = $derived(
		listed([...heldRules(), ...customRules.list]).filter((r) => ruleIds.includes(r.id)).length
	);

	/** The Workshop's special rules or game modes, in Search. */
	function find(kind: 'special-rule' | 'game-mode') {
		keepSearchKind(kind);
		open = false;
		void goto(resolve('/scripts'));
	}
	/**
	 * Every game mode for the game but Standard, which is what no mode means; a picked one stays,
	 * marked, when the game changes under it (as the drop-down kept it).
	 */
	const shownModes = $derived(
		modePicks
			? matchingRules(
					[...allModes(), ...heldModes()].filter(
						(m) =>
							m.id !== STANDARD.id &&
							(modePicks.ids.includes(m.id) || forGame([m], ruleset).length > 0)
					),
					term
				)
			: []
	);
	const customMode = (m: GameMode) => customModes.list.some((c) => c.id === m.id);

	/** A conflict's side: a game mode, or a rule (switchable here). */
	const sideOf = (id: string): GameMode | SpecialRule =>
		id === mode.id ? mode : (modes.find((m) => m.id === id) ?? ruleOf(id) ?? findMode(id) ?? mode);
	const conflictWords = (c: RuleConflict) => conflictText(c, (id) => sideOf(id).name);
	const description = (m: GameMode | SpecialRule) =>
		shownAbout(m) ?? m.setup.text?.join(' ') ?? t('common.none');

	const turned = (ids: readonly string[], id: string, on: boolean) =>
		on ? [...ids.filter((x) => x !== id), id] : ids.filter((x) => x !== id);
	function toggle(id: string, on: boolean) {
		onChange(turned(ruleIds, id, on));
	}
	function inspect(m: GameMode | SpecialRule) {
		inspecting = m.kind === 'special-rule' ? switched(m, choices) : m;
		inspectOpen = true;
	}
</script>

{#snippet modeRow(m: GameMode)}
	<div class="row">
		<Toggle
			label={betaName(m, ruleset)}
			description={description(m)}
			checked={modePicks?.ids.includes(m.id) ?? false}
			onChange={(on) => modePicks?.onChange(turned(modePicks.ids, m.id, on))}
		/>
		<IconButton
			icon="info"
			label={t('modes.inspect', { name: m.name })}
			onclick={() => inspect(m)}
		/>
		{#if customMode(m)}
			<IconButton
				icon="share"
				label={t('modes.shareFile', { name: m.name })}
				onclick={() => {
					sharing = m;
					shareOpen = true;
				}}
			/>
			<DeleteButton
				label={t('modes.add.delete', { name: m.name })}
				onclick={() => {
					deleting = m;
					deleteOpen = true;
				}}
			/>
		{/if}
	</div>
{/snippet}

{#snippet ruleRow(rule: SpecialRule, custom: boolean, listed: boolean)}
	<SpecialRuleRow
		{rule}
		{ruleset}
		checked={ruleIds.includes(rule.id)}
		onToggle={(on) => toggle(rule.id, on)}
		oninspect={() => inspect(rule)}
		onshare={custom
			? () => {
					sharing = rule;
					shareOpen = true;
				}
			: undefined}
		ondelete={custom
			? () => {
					deleting = rule;
					deleteOpen = true;
				}
			: undefined}
		choices={listed ? choices : undefined}
		{onSwitch}
	/>
{/snippet}

<Dialog
	bind:open
	title={modePicks ? t('modes.modesAndRules') : t('modes.specialRulesTitle')}
	size="full"
>
	{#snippet headActions()}
		<IconButton icon="add" label={t('scripts.import.title')} onclick={onadd} />
	{/snippet}
	<div class="rules">
		<SearchField
			bind:value={term}
			label={modePicks ? t('modes.searchModesAndRules') : t('modes.searchRules')}
		/>
		<section aria-labelledby="script-rules-title">
			<h3 id="script-rules-title">
				{t('modes.fromScript')}
				{#if !scriptText}
					<CountBadge count={fromScript.filter((r) => ruleIds.includes(r.id)).length} />
				{/if}
			</h3>
			{@render scriptText?.()}
			<ul role="list" class="rule-list" data-testid="script-rules">
				{#each shownFromScript as rule (rule.id)}
					<li>{@render ruleRow(rule, false, true)}</li>
				{:else}
					{#if !scriptText}<NoneState as="li" icon="search" text={t('none.matches')} />{/if}
				{/each}
			</ul>
		</section>
		{#if !scriptText}
			<section aria-labelledby="optional-rules-title">
				<h3 id="optional-rules-title">
					{t('modes.optionalRules')}
					<CountBadge count={optionalRules.filter((r) => r.on).length} />
				</h3>
				<ul role="list" class="in-game" data-testid="optional-rules">
					{#each optionalRules as rule (rule.characterId)}
						{@const name = rule.character?.name ?? rule.characterId}
						<li class="optional">
							{#if rule.character}
								{@const character = rule.character}
								<CharacterPiece template="row" {character} info
									>{#snippet abilityText()}<AbilityText
											text={character.ability}
											names={[character.name]}
										/>{/snippet}</CharacterPiece
								>
							{:else}
								<CharacterPiece template="badge" characterId={rule.characterId} />
							{/if}
							<div class="row own">
								<p class="rule">
									{rule.text ?? t('modes.optionalRule')}
								</p>
								<Toggle
									label={t('modes.optionalRuleOf', { name })}
									hideLabel
									checked={rule.on}
									disabled={!onOptionalRule}
									onChange={(on) => onOptionalRule?.(rule.characterId, on)}
								/>
							</div>
						</li>
					{:else}
						<NoneState as="li" icon="specialRule" text={t('none.rules')} />
					{/each}
				</ul>
			</section>
		{/if}
		<!-- Conflicts first (Trevor, 2026-10-22: "move conflicts to the top"), each with both
		sides' descriptions, Inspect and switch, so it can be settled here. -->
		<section aria-labelledby="rule-conflicts-title">
			<h3 id="rule-conflicts-title">{t('modes.conflicts')}</h3>
			{#if conflicts.length}
				<ul role="list" class="conflicts" data-testid="rule-conflicts">
					{#each conflicts as c (`${c.ids.join(' ')} ${c.part ?? ''}`)}
						<li class="conflict">
							<p class="why">{conflictWords(c)}</p>
							{#each c.ids.map(sideOf) as side (side.id)}
								<div class="side">
									{#if side.kind === 'special-rule'}
										{@render ruleRow(side, false, false)}
									{:else if modePicks && side.id !== STANDARD.id}
										{@render modeRow(side)}
									{:else}
										<div class="row">
											<span class="mode-name">{t('modes.conflictMode', { name: side.name })}</span>
											<IconButton
												icon="info"
												label={t('modes.inspect', { name: side.name })}
												onclick={() => inspect(side)}
											/>
										</div>
										<p class="description">{description(side)}</p>
									{/if}
								</div>
							{/each}
						</li>
					{/each}
				</ul>
			{:else}
				<NoneState testid="rule-conflicts" icon="warning" text={t('none.conflicts')} />
			{/if}
		</section>
		{#if modePicks}
			<!-- This device's, which can be shared or deleted, and those a game of one's own has. -->
			<section aria-labelledby="mode-list-title">
				<h3 id="mode-list-title">
					{t('modes.modesList')}
					<CountBadge count={modePicks.ids.length} />
				</h3>
				<ul role="list" class="rule-list" data-testid="game-modes">
					{#each shownModes as m (m.id)}
						<li>{@render modeRow(m)}</li>
					{:else}
						<NoneState
							as="li"
							icon={term ? 'search' : 'buildMode'}
							text={t(term ? 'none.matches' : 'none.modes')}
						/>
					{/each}
				</ul>
				<div class="find">
					<Button icon="search" onclick={() => find('game-mode')}
						>{t('info-tokens.setsFind')}</Button
					>
				</div>
			</section>
		{/if}
		<!-- One list (Trevor, 2026-12-23: the app's own rules went to the Workshop): those a game of
			one's own comes with, then this device's, which can be shared or deleted. -->
		<section aria-labelledby="rule-list-title">
			<h3 id="rule-list-title">
				{t('modes.allRules')}
				<CountBadge count={listedOn} />
			</h3>
			<ul role="list" class="rule-list" data-testid="special-rules">
				{#each shownHeld as rule (rule.id)}
					<li>{@render ruleRow(rule, false, true)}</li>
				{/each}
				{#each shownCustom as rule (rule.id)}
					<li>{@render ruleRow(rule, true, true)}</li>
				{/each}
				{#if !shownHeld.length && !shownCustom.length}
					<NoneState
						as="li"
						icon={term ? 'search' : 'specialRule'}
						text={t(term ? 'none.matches' : 'none.specialRules')}
					/>
				{/if}
			</ul>
			<div class="find">
				<Button icon="search" onclick={() => find('special-rule')}
					>{t('info-tokens.setsFind')}</Button
				>
			</div>
		</section>
	</div>
</Dialog>

{#if inspecting}
	<ModeInspectDialog bind:open={inspectOpen} mode={inspecting} />
{/if}
<LazyDialog load={() => import('./ShareModeDialog.svelte')} bind:open={shareOpen} mode={sharing} />
<ConfirmDialog
	bind:open={deleteOpen}
	title={t('modes.deleteRuleConfirm', { name: deleting?.name ?? '' })}
	danger
	onConfirm={() => {
		const gone = deleting;
		if (!gone) return;
		if (gone.kind === 'special-rule') {
			customRules.remove(gone.id);
			onChange(ruleIds.filter((x) => x !== gone.id));
		} else {
			customModes.remove(gone.id);
			modePicks?.onChange(modePicks.ids.filter((x) => x !== gone.id));
		}
	}}
/>

<style>
	.rules {
		display: grid;
		align-content: start;
		gap: var(--space-4);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.find {
		margin-top: var(--space-2);
	}
	.rule-list {
		display: grid;
	}
	/* A line between rules (Trevor, 2026-10-22: "better delineation between rules"). */
	.rule-list > li + li {
		border-top: 1px solid var(--border);
	}
	.rule-list > li {
		padding-block: var(--space-1);
	}
	/* The switch takes the row, its description beside it; Inspect and Delete on the name line. */
	.row {
		display: flex;
		align-items: flex-start;
		gap: var(--space-1);
	}
	.row > :global(:first-child) {
		flex: 1;
		min-width: 0;
	}
	/* A character's row, then its optional rule and switch beneath (Trevor, 2026-10-31). */
	.optional {
		display: grid;
		gap: var(--space-1);
		padding-block: var(--space-1);
	}
	.rule {
		margin: 0;
	}
	/* A rule's own switch, indented under its description. */
	.own {
		padding-inline-start: var(--space-4);
	}
	.in-game {
		display: grid;
	}
	.in-game > li + li {
		border-top: 1px solid var(--border);
	}
	h3 {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	/* The description under its switch, quieter, always there so nothing moves. */
	.description {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	h3 {
		margin: 0 0 var(--space-1);
		font-size: 1.05rem;
	}
	.conflicts {
		display: grid;
		gap: var(--space-3);
	}
	/* One conflict: why, in plain words, then each side with its own controls. */
	.conflict {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--evil);
		border-radius: var(--radius-sm);
	}
	.why {
		margin: 0;
		color: var(--evil-text);
	}
	.side {
		display: grid;
	}
	.mode-name {
		font-family: var(--font-control);
	}
</style>
