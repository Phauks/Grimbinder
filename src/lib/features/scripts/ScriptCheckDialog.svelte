<script lang="ts">
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type {
		LoadedScript,
		ScriptLoadResult,
		ScriptProblemSeverity
	} from '#lib/core/data/index.ts';
	import { officialData } from '#lib/features/characters/game-data.svelte.ts';
	import ConvertScript from '#lib/features/library/ConvertScript.svelte';
	import { unknownRow } from './picker-rows.ts';
	import type { ScriptSource } from './saved-scripts.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';

	/**
	 * What loading a script had to fix or skip. One whose characters no game here has goes
	 * straight to converting it to a game that is (`ConvertScript`).
	 */
	interface Props {
		open?: boolean;
		result: ScriptLoadResult | undefined;
		source: ScriptSource | undefined;
		/** The script to use, as it loaded or converted, and where it came from. */
		onconfirm: (script: LoadedScript, source: ScriptSource) => void;
		/** The confirmed script is played at once. */
		play?: boolean;
	}

	let { open = $bindable(false), result, source, onconfirm, play = false }: Props = $props();

	const unknown = $derived(result?.unknown);
	/** Its name as the script gives it, for Convert's heading. */
	const named = $derived(
		unknown ? unknownRow(unknown, '', 'recent').name || t('scripts.current.defaultName') : ''
	);

	const GROUPS = [
		{ severity: 'error', title: 'scripts.check.notLoaded' },
		{ severity: 'warning', title: 'scripts.check.changed' },
		{ severity: 'info', title: 'scripts.check.notes' }
	] as const satisfies readonly { severity: ScriptProblemSeverity; title: string }[];

	const script = $derived(result?.script);
	const description = $derived(
		script
			? t('scripts.check.summary', { name: script.name, count: script.characters.length })
			: t('scripts.check.nothing')
	);
</script>

{#if unknown && source}
	<ConvertScript
		bind:open
		name={named}
		json={unknown}
		{source}
		data={officialData.current}
		onconverted={onconfirm}
		{play}
	/>
{:else}
	<!-- Shown only when loading found something to fix or skip (08-script-loading.md §5.3). -->
	<Dialog bind:open title={t('scripts.check.title')} {description}>
		{#if result}
			<div class="problems" data-testid="script-problems">
				{#each GROUPS as group (group.severity)}
					{@const items = result.problems.filter((p) => p.severity === group.severity)}
					{#if items.length > 0}
						<section data-severity={group.severity}>
							<h3>{t(group.title)}</h3>
							<ul>
								{#each items as problem, i (i)}
									<li><span class="where">{problem.where}</span> {problem.message}</li>
								{/each}
							</ul>
						</section>
					{/if}
				{/each}
			</div>
		{/if}
		{#snippet actions()}
			{#if script && source}
				<ModalActions
					onCancel={() => (open = false)}
					onConfirm={() => {
						open = false;
						onconfirm(script, source);
					}}
				/>
			{:else}
				<Button variant="quiet" onclick={() => (open = false)}>{t('scripts.check.back')}</Button>
			{/if}
		{/snippet}
	</Dialog>
{/if}

<style>
	.problems {
		display: grid;
		gap: var(--space-3);
		margin: var(--space-3) 0;
	}
	h3 {
		margin: 0 0 var(--space-1);
		font-size: 1rem;
	}
	[data-severity='error'] h3 {
		color: var(--evil-text);
	}
	ul {
		margin: 0;
		padding-left: var(--space-4);
	}
	li {
		overflow-wrap: anywhere;
	}
	.where {
		font-weight: 600;
	}
</style>
