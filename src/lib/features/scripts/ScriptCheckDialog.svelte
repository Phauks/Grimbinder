<script lang="ts">
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { converts } from '#lib/core/converters/convert-script.ts';
	import type {
		LoadedScript,
		ScriptLoadResult,
		ScriptProblemSeverity
	} from '#lib/core/data/index.ts';
	import { officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { libraryConverters } from '#lib/features/converters/library-converters.svelte.ts';
	import ConvertScript from '#lib/features/library/ConvertScript.svelte';
	import WorkshopOffers from '#lib/features/workshop/WorkshopOffers.svelte';
	import { unknownRow } from './picker-rows.ts';
	import type { ScriptSource } from './saved-scripts.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';

	/**
	 * What loading a script had to fix or skip. One whose characters no game here has can be
	 * converted to a game that is, with a converter from the Library or the Workshop.
	 */
	interface Props {
		open?: boolean;
		result: ScriptLoadResult | undefined;
		source: ScriptSource | undefined;
		/** The script to use, as it loaded or converted, and where it came from. */
		onconfirm: (script: LoadedScript, source: ScriptSource) => void;
	}

	let { open = $bindable(false), result, source, onconfirm }: Props = $props();

	const unknown = $derived(result?.unknown);
	const convertible = $derived(
		!!unknown && libraryConverters.list.some((c) => converts(c, unknown))
	);
	let converting = $state(false);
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
		unknown
			? t('scripts.check.unknown')
			: script
				? t('scripts.check.summary', { name: script.name, count: script.characters.length })
				: t('scripts.check.nothing')
	);
</script>

<!-- Shown only when loading found something to fix or skip (08-script-loading.md §5.3). -->
<Dialog bind:open title={t('scripts.check.title')} {description}>
	{#if unknown}
		<p>{t(convertible ? 'scripts.check.convert' : 'scripts.check.addConverter')}</p>
		{#if !convertible}
			<div data-testid="converter-offers">
				<WorkshopOffers kind="converter" none={t('none.converters')} />
			</div>
		{/if}
	{:else if result}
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
		{#if unknown}
			<ModalActions
				onCancel={() => (open = false)}
				confirmLabel={t('converters.action')}
				confirmIcon="convert"
				disabled={!convertible}
				onConfirm={() => {
					open = false;
					converting = true;
				}}
			/>
		{:else if script && source}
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

{#if unknown && source}
	<ConvertScript
		bind:open={converting}
		name={named}
		json={unknown}
		{source}
		data={officialData.current}
		onconverted={onconfirm}
	/>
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
