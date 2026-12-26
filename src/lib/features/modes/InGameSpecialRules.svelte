<script lang="ts">
	import { untrack } from 'svelte';
	import type { Game } from '#lib/core/model/index.ts';
	import type { Command } from '#lib/core/engine/index.ts';
	import {
		choicesOf,
		combineRules,
		switched,
		type GameMode,
		type SpecialRule,
		type SwitchChoices
	} from '#lib/core/modes/index.ts';
	import { gameRuleOf } from '#lib/core/modes/kept-files.ts';
	import { scriptSpecialRules } from '#lib/core/modes/script-files.ts';
	import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { customRules, findRule } from './custom-rules.svelte.ts';
	import { findMode } from './custom-modes.svelte.ts';
	import { heldRules } from './held-picks.ts';
	import { forGame } from './game-fit.ts';
	import { modeOfRecord, readGameMode } from './game-mode-store.ts';
	import { specialRulesOf } from './game-mode.ts';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { conflictText, matchingRules } from './rule-search.ts';
	import SpecialRuleRow from './SpecialRuleRow.svelte';

	/**
	 * The special rules in the board's Add rule, under its Fabled and Loric (M103, Trevor
	 * 2026-12-19 picked one Add rule picker): every rule for the game as a switch, those in play
	 * switched on, so the same list adds and removes them mid-game. A rule's own switches change
	 * the copy the game keeps. A conflict warns under the rule, never stops it. A rule that only
	 * deals characters says so, since the game has been dealt.
	 */
	interface Props {
		game: Game;
		ruleset: Ruleset;
		/** The picker's search text. */
		query: string;
		run: (command: Command) => boolean;
	}

	let { game, ruleset, query, run }: Props = $props();

	const inPlay = $derived(specialRulesOf(game));
	const ids = $derived(inPlay.map((r) => r.id));
	// The rules for the game from this device, then any the game keeps that it hasn't (a room's).
	const fromScript = $derived(scriptSpecialRules(game.script.meta));
	const listed = $derived.by(() => {
		const mine = forGame([...heldRules(), ...customRules.list], ruleset);
		// The script's own that are off can go on too (Trevor, 2026-12-22).
		// The script's file before the kept copy, which has no switches left to flip.
		for (const rule of [...fromScript, ...inPlay])
			if (!mine.some((m) => m.id === rule.id)) mine.push(rule);
		return mine;
	});
	const shown = $derived(matchingRules(listed, query));

	/** The file a kept rule was switched from: this device's, else the script's. */
	const baseOf = (id: string) => findRule(id) ?? fromScript.find((r) => r.id === id);

	let choices = $state<SwitchChoices>({});
	$effect(() => {
		const kept = inPlay;
		untrack(() => (choices = choicesOf(kept, baseOf)));
	});

	const record = $derived(readGameMode(game.gameId));
	const mode = $derived(modeOfRecord(record));
	const conflicts = $derived(combineRules(mode, [...(record?.stacked ?? []), ...inPlay]).conflicts);
	const nameOf = (id: string) =>
		[mode, ...(record?.stacked ?? []), ...listed].find((m) => m.id === id)?.name ??
		findMode(id)?.name ??
		id;

	/** The file to keep: this device's copy when it has one, else the game's own. */
	const fileOf = (rule: SpecialRule) => findRule(rule.id) ?? rule;

	function turn(rule: SpecialRule, on: boolean) {
		if (on) run({ type: 'AddRule', rule: gameRuleOf(switched(fileOf(rule), choices)) });
		else run({ type: 'RemoveRule', ruleId: rule.id });
	}
	function setSwitches(rule: SpecialRule, next: SwitchChoices) {
		choices = next;
		if (ids.includes(rule.id))
			run({ type: 'AddRule', rule: gameRuleOf(switched(fileOf(rule), next)) });
	}

	let inspecting = $state<GameMode | SpecialRule | undefined>();
	let inspectOpen = $state(false);
</script>

<Collapsible
	title={t('modes.specialRules')}
	count={ids.length}
	countOpen
	level={3}
	storageKey="add-rule:special-rules"
	forceOpen={query.trim() !== ''}
	empty={shown.length === 0}
>
	{#if shown.length}
		<ul role="list" class="rule-list" data-testid="in-game-special-rules">
			{#each shown as rule (rule.id)}
				{@const clashes = conflicts.filter((c) => c.ids.includes(rule.id))}
				<li>
					<SpecialRuleRow
						{rule}
						{ruleset}
						checked={ids.includes(rule.id)}
						onToggle={(on) => turn(rule, on)}
						oninspect={() => {
							inspecting = switched(rule, choices);
							inspectOpen = true;
						}}
						{choices}
						onSwitch={(next) => setSwitches(rule, next)}
						note={rule.rules ? undefined : t('modes.setupOnly')}
					/>
					{#each clashes as c (`${c.ids.join(' ')} ${c.part ?? ''}`)}
						<p class="why">{conflictText(c, nameOf)}</p>
					{/each}
				</li>
			{/each}
		</ul>
	{:else}
		<NoneState icon="warning" text={t('none.conflicts')} />
	{/if}
</Collapsible>

{#if inspecting}
	<LazyDialog
		load={() => import('./ModeInspectDialog.svelte')}
		bind:open={inspectOpen}
		mode={inspecting}
	/>
{/if}

<style>
	.rule-list {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rule-list > li {
		padding-block: var(--space-1);
	}
	.rule-list > li + li {
		border-top: 1px solid var(--border);
	}
	/* A conflict under the rule, in the evil colour, as Character selection lists them. */
	.why {
		margin: var(--space-1) 0 0;
		color: var(--evil-text);
		font-size: 0.9em;
	}
</style>
