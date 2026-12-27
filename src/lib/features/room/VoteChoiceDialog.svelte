<script lang="ts">
	import { untrack } from 'svelte';
	import { choiceId, isEmptyChoice, type VoteChoice } from '#lib/core/sync/vote-choice.ts';
	import { rulesetById } from '#lib/core/data/ruleset/index.ts';
	import { modeOptions } from '#lib/features/modes/custom-modes.svelte.ts';
	import { customRules } from '#lib/features/modes/custom-rules.svelte.ts';
	import { forGame } from '#lib/features/modes/game-fit.ts';
	import {
		firstChoiceOf,
		gameOfChoice,
		gameOptions,
		isScriptless,
		FIRST_CHOICE,
		mainScript,
		ownGameOf
	} from '#lib/features/modes/game-choice.ts';
	import ScriptPicker from '#lib/features/modes/ScriptPicker.svelte';
	import type {
		ScriptChoice,
		ScriptChoiceOption
	} from '#lib/features/modes/script-choices.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { choiceName, mixesGames } from './choice-name.ts';

	/**
	 * One choice on the room vote's ballot (Trevor, 2026-11-03, plan M33, mockup B): the game
	 * (Trevor, 2026-12-17: the vote is "also on the kind of game"), then a script, a game mode
	 * and special rules for that game, each optional, and the name the ballot will show. "+ New
	 * choice" opens it empty; a row's pencil opens it on that choice. A game with no scripts,
	 * modes or rules (a secret word game) keeps those controls in place, off.
	 */
	interface Props {
		open: boolean;
		/** Its place on the ballot, from 1, for the title. */
		number: number;
		/** The choice being changed; a new one when absent. */
		choice?: VoteChoice;
		/** The scripts New game offers, by its own ids, for the script's name. */
		scripts: ScriptChoiceOption[];
		/**
		 * The ballot's other choices: the same choice can't be on it twice, and the name says
		 * the game when they are for other games.
		 */
		others: VoteChoice[];
		onSave: (choice: VoteChoice) => void;
	}

	let { open = $bindable(), number, choice, scripts, others, onSave }: Props = $props();

	let game = $state(FIRST_CHOICE);
	let withScript = $state(true);
	let script = $state<ScriptChoice>(mainScript());
	let mode = $state('');
	let ruleIds = $state<string[]>([]);

	/** The game's own rules; a secret word game has no script, game mode or special rules. */
	const ruleset = $derived(isScriptless(game) ? undefined : (ownGameOf(game) ?? rulesetById(game)));
	const hasScripts = $derived(!isScriptless(game));
	/** None first: a choice with no game mode keeps New game's own. */
	const modes = $derived(ruleset ? modeOptions(ruleset, mode) : []);
	const modeChoices = $derived([{ value: '', label: t('common.none') }, ...modes]);
	const rules = $derived(
		ruleset ? forGame(customRules.list, ruleset).map((r) => ({ value: r.id, label: r.name })) : []
	);

	// Each opening starts from the choice it edits, or from the main game's first script.
	$effect(() => {
		if (!open) return;
		const from = choice;
		// Only opening, or another choice, starts it again: never what it reads to start.
		untrack(() => {
			const chosen = from?.script as ScriptChoice | undefined;
			const start = from?.game ?? (chosen ? gameOfChoice(chosen) : FIRST_CHOICE);
			game = start;
			withScript = from ? !!from.script : true;
			script = chosen ?? firstChoiceOf(start) ?? mainScript();
			mode = from?.mode ?? '';
			ruleIds = from ? [...from.rules] : [];
		});
	});

	/** Another game: its first script, and only the mode and rules it also has. */
	function chooseGame(next: string) {
		game = next;
		if (gameOfChoice(script) !== next) script = firstChoiceOf(next) ?? script;
		if (!modes.some((m) => m.value === mode)) mode = '';
		ruleIds = ruleIds.filter((id) => rules.some((r) => r.value === id));
	}

	const draft = $derived<VoteChoice>({
		game,
		...(withScript && hasScripts ? { script } : {}),
		...(mode ? { mode } : {}),
		rules: rules.map((r) => r.value).filter((id) => ruleIds.includes(id))
	});
	const label = $derived(
		choiceName(draft, { scripts, modes, rules }, mixesGames([...others, draft]))
	);
	const savable = $derived(
		!isEmptyChoice(draft) && !others.some((c) => choiceId(c) === choiceId(draft))
	);

	function setRule(id: string, on: boolean) {
		ruleIds = on ? [...ruleIds, id] : ruleIds.filter((r) => r !== id);
	}

	function save() {
		if (!savable) return;
		onSave(draft);
		open = false;
	}
</script>

<Dialog bind:open title={t('room.scriptVote.choice', { number })}>
	<form
		class="choice"
		data-testid="vote-choice-dialog"
		onsubmit={(e) => {
			e.preventDefault();
			save();
		}}
	>
		<!-- The name first, so it shows above a long list of rules. -->
		<p class="label" data-testid="vote-choice-label">
			<span class="muted">{t('room.scriptVote.onBallot')}</span>
			<span class:muted={!label}>{label || t('common.none')}</span>
		</p>
		<!-- The game first, as on New game (Trevor, 2026-12-17). -->
		<Select
			label={t('modes.game')}
			options={gameOptions()}
			value={game}
			onChange={chooseGame}
			testid="vote-choice-game"
		/>
		<Toggle
			label={t('room.scriptVote.withScript')}
			checked={withScript && hasScripts}
			disabled={!hasScripts}
			onChange={(on) => (withScript = on)}
		/>
		<!-- Kept in place while off, so nothing moves (Trevor: no reflow). -->
		<div class="script" class:off={!withScript || !hasScripts} inert={!withScript || !hasScripts}>
			<ScriptPicker
				label={t('room.scriptVote.subject.script')}
				value={script}
				onChange={(v) => (script = v)}
				game={hasScripts ? game : undefined}
			/>
		</div>
		<Select
			label={t('room.scriptVote.subject.mode')}
			options={modeChoices}
			value={mode}
			disabled={!ruleset}
			onChange={(v) => (mode = v)}
		/>
		<fieldset class="rules">
			<legend>{t('room.scriptVote.subject.rules')}</legend>
			{#each rules as rule (rule.value)}
				<Toggle
					label={rule.label}
					checked={ruleIds.includes(rule.value)}
					onChange={(on) => setRule(rule.value, on)}
				/>
			{:else}
				<NoneState icon="specialRule" text={t('none.specialRules')} />
			{/each}
		</fieldset>
		<ModalActions submit disabled={!savable} onCancel={() => (open = false)} />
	</form>
</Dialog>

<style>
	.choice {
		display: grid;
		gap: var(--space-3);
	}
	.off {
		opacity: 0.5;
	}
	.rules {
		display: grid;
		margin: 0;
		padding: 0;
		border: 0;
	}
	.rules legend {
		padding: 0;
		margin-bottom: var(--space-1);
	}
	.rules > :global(* + *) {
		border-top: 1px solid var(--border);
	}
	.label {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
	.muted {
		color: var(--on-surface-muted);
	}
</style>
