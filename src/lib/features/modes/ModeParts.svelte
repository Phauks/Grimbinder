<script lang="ts">
	import {
		FILE_SECTIONS,
		RULE_SECTIONS,
		runsSection,
		type CombinedSetup,
		type GameMode,
		type ModeSection,
		type RuleSection,
		type SpecialRule
	} from '#lib/core/modes/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { shownParts } from './approved-about.ts';
	import ModeValue from './ModeValue.svelte';
	import { modeLabel, rulesPartLabel } from './labels.ts';
	import { showsOwnWording } from './own-wording.svelte.ts';

	/**
	 * Every part of a game mode or special rule as a card: what it is set to, and whether the app
	 * runs it or the Storyteller does. Inspect and a rule's Workshop page draw the same cards.
	 */
	interface Props {
		mode: GameMode | SpecialRule;
		/** Leaves out the parts it keeps standard. */
		changedOnly?: boolean;
	}

	let { mode, changedOnly = true }: Props = $props();

	// A rule's own text is its description (shownAbout), so it isn't listed again as a part.
	const partNames = $derived<readonly (ModeSection | RuleSection)[]>(
		(mode.kind === 'special-rule' ? RULE_SECTIONS : FILE_SECTIONS).filter(
			(part) => part !== 'text' || !mode.setup.text?.length
		)
	);
	const parts = $derived<CombinedSetup>(shownParts(mode.id, mode.setup, showsOwnWording(mode)));
	const unconfirmed = $derived<readonly string[]>(mode.unconfirmed ?? []);

	type Status = 'standard' | 'runs' | 'storyteller' | 'unconfirmed';
	function status(part: ModeSection | RuleSection): Status {
		if (unconfirmed.includes(part)) return 'unconfirmed';
		if (parts[part] === undefined) return 'standard';
		return runsSection({ setup: parts }, part) ? 'runs' : 'storyteller';
	}
	const STATUS_LABEL = {
		standard: 'modes.status.standard',
		runs: 'modes.status.runs',
		storyteller: 'modes.status.storyteller',
		unconfirmed: 'modes.status.unconfirmed'
	} as const;
	const shown = $derived(
		changedOnly ? partNames.filter((part) => status(part) !== 'standard') : partNames
	);
	/**
	 * What the file does in play, its rules block (M61e): one card per part, by the part's own
	 * name, each run by the app as a character's would be.
	 */
	const ruleParts = $derived(Object.entries(mode.rules ?? {}));
	/** The parts of its game a mode changes, each played whole over the game's own. */
	const gameParts = $derived(Object.entries(('game' in mode && mode.game) || {}));
</script>

<ul class="parts" role="list">
	{#each shown as part (part)}
		{@const s = status(part)}
		<li data-part={part} data-status={s}>
			<div class="head">
				<span class="name">{modeLabel('part', part)}</span>
				<span class="status">{t(STATUS_LABEL[s])}</span>
			</div>
			{#if parts[part] !== undefined}
				<div class="value"><ModeValue field={part} value={parts[part]} /></div>
			{/if}
		</li>
	{/each}
	{#each ruleParts as [key, value] (key)}
		<li data-part="rules.{key}" data-status="runs">
			<div class="head">
				<span class="name">{rulesPartLabel(key)}</span>
				<span class="status">{t(STATUS_LABEL.runs)}</span>
			</div>
			<div class="value"><ModeValue field={key} {value} /></div>
		</li>
	{/each}
	{#each gameParts as [key, value] (key)}
		<li data-part="game.{key}" data-status="runs">
			<div class="head">
				<span class="name">{modeLabel('part', key)}</span>
				<span class="status">{t(STATUS_LABEL.runs)}</span>
			</div>
			<div class="value"><ModeValue field={key} {value} /></div>
		</li>
	{/each}
	{#if shown.length === 0 && ruleParts.length === 0 && gameParts.length === 0}
		<NoneState as="li" icon="changes" text={t('none.changes')} />
	{/if}
</ul>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.parts {
		display: grid;
		gap: var(--space-2);
	}
	/* One card per part: its name and status in a band, what it sets underneath. */
	.parts li {
		overflow: hidden;
		border: var(--card-border);
		border-radius: var(--radius-sm);
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
		padding: var(--space-1) var(--space-3);
		background: var(--surface-raised);
	}
	.value {
		padding: var(--space-1) var(--space-3);
		border-top: var(--card-border);
	}
	/* A part the mode leaves standard: just its band, quieter. */
	.parts li[data-status='standard'] {
		color: var(--on-surface-muted);
	}
	.parts li[data-status='standard'] .head {
		background: none;
	}
	.name {
		font-weight: 600;
	}
	.status {
		flex: none;
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	li[data-status='unconfirmed'] .status {
		color: var(--evil-text);
	}
</style>
