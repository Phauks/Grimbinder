<script lang="ts">
	import { scriptRules } from '#lib/core/data/script-rules.ts';
	import { builderRuleset } from '#lib/core/data/game-characters.ts';
	import {
		defaultsOf,
		STANDARD,
		withDefaults,
		type SpecialRule,
		type SwitchChoices
	} from '#lib/core/modes/index.ts';
	import { scriptRuleFiles, scriptSpecialRules } from '#lib/core/modes/script-files.ts';
	import { scriptModes } from '#lib/core/modes/registry.ts';
	import { allModes } from '#lib/features/modes/custom-modes.svelte.ts';
	import { findRule } from '#lib/features/modes/custom-rules.svelte.ts';
	import SpecialRulesDialog from '#lib/features/modes/SpecialRulesDialog.svelte';
	import ImportBox from '#lib/features/scripts/ImportBox.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { scriptBuilderDraft as draft } from './draft.svelte.ts';
	import { metaRules } from './draft.ts';

	/**
	 * The rules the script brings (Trevor, 2026-12-22: rules inside a script): its own, one per
	 * line, and any special rule as a whole file, picked from the same list New game has. A game
	 * started with the script has them on, listed as From this script.
	 */
	const d = $derived(draft.current);
	const ruleset = $derived(builderRuleset(d.game));
	const mode = $derived(scriptModes(ruleset, allModes()).find((m) => m.id === d.mode) ?? STANDARD);
	const rules = $derived(scriptSpecialRules(d));
	const lines = $derived(scriptRules(metaRules(d)));

	let open = $state(false);
	let opened = $state(false);
	let importer = $state<ImportBox>();
	/**
	 * The script's rules this device hasn't got, as the dialog opened: one switched off stays
	 * listed, so it can go back on.
	 */
	let foreign = $state.raw<readonly SpecialRule[]>([]);
	let choices = $state.raw<SwitchChoices>({});

	function openRules() {
		foreign = rules.filter((r) => !findRule(r.id));
		choices = defaultsOf(rules);
		opened = true;
		open = true;
	}

	function keep(ids: readonly string[]) {
		const files = ids.flatMap(
			(id) =>
				foreign.find((r) => r.id === id) ?? findRule(id) ?? rules.find((r) => r.id === id) ?? []
		);
		draft.setSpecialRules(scriptRuleFiles(files.map((r) => withDefaults(r, choices))));
	}
	const ids = $derived(rules.map((r) => r.id));
</script>

<div class="rules">
	<span id="builder-rules-label">{t('script-builder.rules')}</span>
	<Button
		variant="field"
		id="builder-rules"
		aria-labelledby="builder-rules-label builder-rules"
		data-testid="builder-rules"
		onclick={openRules}><CountBadge count={lines.length + rules.length} /></Button
	>
</div>

<SpecialRulesDialog
	bind:open
	{mode}
	{ruleset}
	fromScript={foreign}
	ruleIds={ids}
	onChange={keep}
	{choices}
	onSwitch={(next) => {
		choices = next;
		keep(ids);
	}}
	onadd={() => importer?.open()}
>
	{#snippet scriptText()}
		<TextField
			label={t('modes.scriptText')}
			value={d.rulesText ?? ''}
			multiline
			rows={3}
			oninput={(v) => draft.setRulesText(v)}
			testid="builder-rules-text"
		/>
	{/snippet}
</SpecialRulesDialog>
<!-- Made once the rules open: the page has its own Import, for a whole script. A rule is put on
	the script; anything else goes where Import puts it. -->
{#if opened}
	<ImportBox
		bind:this={importer}
		button={false}
		guide
		onadded={(added) => {
			if (added.kind === 'rule') keep([...ids.filter((id) => id !== added.id), added.id]);
		}}
	/>
{/if}

<style>
	/* A row like a switch: its name, then the control at the end. */
	.rules {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		min-height: var(--tap-target);
		font-family: var(--font-control);
	}
</style>
