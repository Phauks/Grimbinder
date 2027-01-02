<script lang="ts">
	import type { ScriptPart, ScriptStep } from '#lib/core/tabletop-simulator/scripts/outline.ts';
	import type { TableScript } from '#lib/core/tabletop-simulator/scripts/script-list.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { nameWords, partWords, STEP_ICONS } from './script-words.ts';

	/** What a button or an event does, in order. Choosing a step shows its code. */
	interface Props {
		script: TableScript;
		/** None for a script with nothing that starts it. */
		part?: ScriptPart;
		chosen?: ScriptStep;
		onchoose: (step: ScriptStep) => void;
	}
	let { script, part, chosen, onchoose }: Props = $props();

	const inside = ({ part: name }: ScriptStep) => script.parts.find((each) => each.name === name);
	const named = ({ part: name, kind, command = '' }: ScriptStep) =>
		name ? nameWords(name) : kind ? t(`table-import.scripts.does.${kind}`) : command;
</script>

<ol data-testid="script-steps">
	{#each part?.steps ?? [] as step, i (i)}
		{@const other = inside(step)}
		{@const name = named(step)}
		{@const { times } = step}
		<li>
			<button
				type="button"
				aria-current={step === chosen ? 'true' : undefined}
				onclick={() => onchoose(step)}
			>
				<span class="muted">{i + 1}</span>
				<Icon name={step.nothing ? 'warning' : step.kind ? STEP_ICONS[step.kind] : 'bundle'} />
				<span class="words">
					<span class="name"
						>{times > 1 ? t('table-import.scripts.named', { name, times }) : name}</span
					>
					{#if step.nothing}<span class="muted">{t('table-import.scripts.nothing')}</span>
					{:else if other}<span class="muted">{partWords(other)}</span>{/if}
				</span>
				<span class="muted line">{other?.line ?? step.line}</span>
			</button>
		</li>
	{:else}
		<NoneState as="li" icon="script" text={t('none.steps')} />
	{/each}
</ol>

<style>
	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	button {
		display: grid;
		grid-template-columns: 2ch auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
		width: 100%;
		min-height: var(--tap-target);
		padding: var(--space-2);
		border: 0;
		border-top: 1px solid var(--border);
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	button[aria-current] {
		background: var(--surface-hover);
	}
	.words {
		display: grid;
	}
	.name {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	.line {
		font-family: var(--font-code);
	}
</style>
