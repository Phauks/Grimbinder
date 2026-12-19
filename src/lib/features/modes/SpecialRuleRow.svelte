<script lang="ts">
	import type { SpecialRule } from '#lib/core/modes/index.ts';
	import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { fitName } from './game-fit.ts';
	import { shownAbout } from './own-wording.svelte.ts';
	import { RULE_SWITCHES, switchOn, type SwitchChoices } from './rule-switches.ts';

	/**
	 * One special rule as a switch, its description under it, Inspect beside it (and Share and
	 * Delete for one added on this device), then the rule's own switches, usable while it is on.
	 * Character selection's Special rules and the board's Add rule list the same row (M103,
	 * Trevor 2026-12-19 picked one Add rule picker).
	 */
	interface Props {
		rule: SpecialRule;
		ruleset: Ruleset;
		checked: boolean;
		onToggle: (on: boolean) => void;
		oninspect: () => void;
		onshare?: () => void;
		ondelete?: () => void;
		/** The Storyteller's choices for the rule's own switches; left out, none are listed. */
		choices?: SwitchChoices;
		onSwitch?: (choices: SwitchChoices) => void;
		/** A short mark on the description's line, such as "Setup only". */
		note?: string;
	}

	let {
		rule,
		ruleset,
		checked,
		onToggle,
		oninspect,
		onshare,
		ondelete,
		choices,
		onSwitch,
		note
	}: Props = $props();

	const description = $derived(
		[shownAbout(rule) ?? rule.setup.text?.join(' ') ?? t('common.none'), note]
			.filter(Boolean)
			.join(' · ')
	);
</script>

<div class="row">
	<Toggle label={fitName(rule, ruleset)} {description} {checked} onChange={onToggle} />
	<IconButton icon="info" label={t('modes.inspectRule', { name: rule.name })} onclick={oninspect} />
	{#if onshare}
		<IconButton icon="share" label={t('modes.shareFile', { name: rule.name })} onclick={onshare} />
	{/if}
	{#if ondelete}
		<DeleteButton label={t('modes.deleteRule', { name: rule.name })} onclick={ondelete} />
	{/if}
</div>
<!-- Always there, so nothing moves when the rule goes on; usable only while it is. -->
{#if choices}
	{#each RULE_SWITCHES[rule.id] ?? [] as sw (sw.id)}
		<div class="own">
			<Toggle
				label={t(sw.label(rule.id))}
				checked={switchOn(choices, rule.id, sw)}
				disabled={!checked}
				onChange={(on) => onSwitch?.({ ...choices, [`${rule.id}:${sw.id}`]: on })}
			/>
		</div>
	{/each}
{/if}

<style>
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
	/* A rule's own switch, indented under its description. */
	.own {
		padding-inline-start: var(--space-4);
	}
</style>
