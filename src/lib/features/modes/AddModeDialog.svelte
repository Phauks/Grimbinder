<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { fileKind, type GameMode, type SpecialRule } from '#lib/core/modes/index.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import ModeFormatGuide from './ModeFormatGuide.svelte';
	import { addSharedModeFile } from './add-shared.ts';

	/**
	 * Adds a mode file someone wrote, pasted or uploaded. Every problem is listed with its
	 * path (parseGameMode), so a file can be fixed in one go. Copy a built-in mode's file from
	 * Inspect to start from it. A file that sets no whole-game part (`fileKind`) is a special
	 * rule, filed with the rules (Trevor, 2026-10-18: custom game modes and custom rules both).
	 */
	interface Props {
		open?: boolean;
		onadded: (mode: GameMode) => void;
		onaddedrule?: (rule: SpecialRule) => void;
		/** The file in the box, e.g. one a share link carried (mode-share.ts). */
		text?: string;
	}

	let { open = $bindable(false), onadded, onaddedrule, text = $bindable('') }: Props = $props();

	let issues = $state<string[]>([]);
	let fileInput = $state<HTMLInputElement>();
	let guide = $state(false);

	$effect(() => {
		if (!open) {
			text = '';
			issues = [];
		}
	});

	async function save() {
		const data = await loadOfficialData();
		let value: unknown;
		try {
			value = JSON.parse(text);
		} catch (e) {
			issues = [`(file): ${e instanceof Error ? e.message : 'not JSON'}`];
			return;
		}
		// The file's parts say what it is (Trevor, 2026-11-01: one format, auto-labelled).
		const kind =
			typeof value === 'object' && value !== null && fileKind(value) === 'special-rule'
				? 'special-rule'
				: 'game-mode';
		const result = addSharedModeFile(value, kind, data);
		if (!result.ok) {
			issues = result.issues;
			return;
		}
		open = false;
		if ('rule' in result) onaddedrule?.(result.rule);
		else if ('mode' in result) onadded(result.mode);
	}

	async function onFile(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		text = await file.text();
		issues = [];
	}
</script>

<Dialog bind:open title={t('modes.add.title')}>
	{#snippet headActions()}
		<!-- Upload beside the guide in the header, so Cancel and Confirm share one row below
			(Trevor, 2026-10-18: the three buttons took too much room). -->
		<IconButton
			icon="uploadFile"
			label={t('modes.add.upload')}
			onclick={() => fileInput?.click()}
		/>
		<IconButton icon="about" label={t('modes.guide.open')} onclick={() => (guide = true)} />
		<!-- Or build one without writing JSON (Trevor, 2026-10-31). -->
		<IconButton
			icon="buildMode"
			label={t('modes.builder.create')}
			onclick={() => {
				open = false;
				void goto(resolve('/build-mode'));
			}}
		/>
	{/snippet}
	<TextField
		label={t('modes.add.label')}
		bind:value={text}
		multiline
		rows={10}
		spellcheck={false}
		autocomplete="off"
		testid="mode-file"
		oninput={() => (issues = [])}
	/>
	<!-- Room for the problems is reserved, so they never move the buttons. -->
	<div class="issues" role="status">
		{#if issues.length > 0}
			<ul>
				{#each issues as issue (issue)}<li>{issue}</li>{/each}
			</ul>
		{/if}
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void save()}
			disabled={text.trim() === ''}
		/>
	{/snippet}
</Dialog>

<ModeFormatGuide bind:open={guide} />

<input
	bind:this={fileInput}
	class="file"
	type="file"
	accept=".json,application/json,text/plain"
	aria-label={t('modes.add.upload')}
	onchange={onFile}
/>

<style>
	.file {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
		pointer-events: none;
	}
	.issues {
		min-height: 4lh;
		max-height: 30vh;
		overflow-y: auto;
		color: var(--evil-text);
	}
	ul {
		margin: var(--space-2) 0 0;
		padding-inline-start: var(--space-4);
	}
</style>
