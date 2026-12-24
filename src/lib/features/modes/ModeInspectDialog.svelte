<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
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
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { fileNameFor } from '#lib/ui/download.ts';
	import FileView from '#lib/ui/primitives/FileView.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { readStored, writeStored } from '#lib/ui/stored.ts';
	import { shownParts } from './approved-about.ts';
	import ModeAbout from './ModeAbout.svelte';
	import ModeValue from './ModeValue.svelte';
	import { modeLabel, rulesPartLabel } from './labels.ts';
	import { showsOwnWording } from './own-wording.svelte.ts';

	/**
	 * Inspect (Trevor, 2026-10-17: "allow transparency and inspection for each aspect"): every
	 * part of a mode, what it is set to, its source and whether the app runs it, then the whole
	 * mode file, which is also the format for writing a new mode. A special rule shows the
	 * parts a rule can set, and its rule file.
	 */
	interface Props {
		open: boolean;
		mode: GameMode | SpecialRule;
	}

	let { open = $bindable(), mode }: Props = $props();

	const isRule = $derived(mode.kind === 'special-rule');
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
	const file = $derived(JSON.stringify(mode, null, '\t'));

	/**
	 * Only the parts this mode changes (Trevor, 2026-10-19: "only show items that have
	 * changed"). On until turned off, and remembered on this device.
	 */
	const CHANGED_KEY = 'grim-games:mode-inspect-changed-only';
	let changedOnly = $state(readStored<boolean>(CHANGED_KEY) !== false);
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

<Dialog bind:open title={mode.name} size="full">
	<div class="inspect" {@attach moreGlow} data-testid="mode-inspect-scroll">
		<!-- Each group under its own heading, each part its own card (Trevor, 2026-10-18: "hard
			to tell what is associated with what"). -->
		<section class="group" aria-labelledby="inspect-about-title">
			<h3 id="inspect-about-title">{t('modes.about')}</h3>
			<ModeAbout {mode} />
		</section>

		<section class="group" aria-labelledby="inspect-parts-title">
			<div class="title">
				<h3 id="inspect-parts-title">{t('modes.parts')}</h3>
				<Toggle
					label={t('modes.changedOnly')}
					checked={changedOnly}
					onChange={(on) => {
						changedOnly = on;
						writeStored(CHANGED_KEY, on);
					}}
				/>
			</div>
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
		</section>

		<!-- Starts closed every time: the file is for writing modes, rarely needed when inspecting
			(Trevor, 2026-10-18); shown as a file named as it downloads, with Copy and Download in
			its header. -->
		<Collapsible title={t(isRule ? 'modes.ruleFile' : 'modes.file')} level={3} startClosed>
			<FileView
				title={fileNameFor(mode.name, mode.id)}
				text={file}
				fileName={fileNameFor(mode.name, mode.id)}
				copyLabel={t(isRule ? 'modes.copyRuleFile' : 'modes.copyFile')}
				downloadLabel={t(isRule ? 'modes.downloadRuleFile' : 'modes.downloadFile')}
				testid="mode-file-view"
			/>
		</Collapsible>
	</div>
</Dialog>

<style>
	/* A full dialog doesn't scroll itself: its content does (as the Library's script dialog). */
	.inspect {
		display: grid;
		flex: 1;
		min-height: 0;
		align-content: start;
		gap: var(--space-4);
		overflow-y: auto;
	}
	.group {
		display: grid;
		gap: var(--space-2);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	h3 {
		margin: 0;
		padding-bottom: var(--space-1);
		border-bottom: 2px solid var(--border);
		font-size: 1.05rem;
	}
	/* The parts heading with its Changed only switch on the right, sharing the rule under it. */
	.title {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		border-bottom: 2px solid var(--border);
	}
	.title h3 {
		padding-bottom: 0;
		border-bottom: 0;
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
