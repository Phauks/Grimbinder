<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import type { GameMode, SpecialRule } from '#lib/core/modes/index.ts';
	import { shortJson } from '#lib/core/text/short-json.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { fileNameFor } from '#lib/ui/download.ts';
	import FileView from '#lib/ui/primitives/FileView.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { readStored, writeStored } from '#lib/ui/stored.ts';
	import ModeAbout from './ModeAbout.svelte';
	import ModeParts from './ModeParts.svelte';
	import RuleChoices from './RuleChoices.svelte';

	/**
	 * Inspect (Trevor, 2026-10-17: "allow transparency and inspection for each aspect"): every
	 * part of a mode, what it is set to, its source and whether the app runs it, then the whole
	 * mode file, which is also the format for writing a new mode. A special rule shows the
	 * parts a rule can set, and its rule file.
	 */
	interface Props {
		open: boolean;
		mode: GameMode | SpecialRule;
		/** Its file as it was published, when that is what is looked at; else the mode's own. */
		fileText?: string;
	}

	let { open = $bindable(), mode, fileText }: Props = $props();

	const isRule = $derived(mode.kind === 'special-rule');
	const file = $derived(fileText ?? shortJson(mode));

	/**
	 * Only the parts this mode changes (Trevor, 2026-10-19: "only show items that have
	 * changed"). On until turned off, and remembered on this device.
	 */
	const CHANGED_KEY = 'grim-games:mode-inspect-changed-only';
	let changedOnly = $state(readStored<boolean>(CHANGED_KEY) !== false);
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
			<ModeParts {mode} {changedOnly} />
		</section>

		{#if 'switches' in mode && mode.switches?.length}
			<section class="group" aria-labelledby="inspect-choices-title">
				<h3 id="inspect-choices-title">{t('workshop.rule.choices')}</h3>
				<RuleChoices switches={mode.switches} />
			</section>
		{/if}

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
</style>
