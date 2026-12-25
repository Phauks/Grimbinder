<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import { changedSteps, stepSection } from './steps.ts';

	/**
	 * The steps of its game a mode or rule changes, at the top of the designer (Trevor, 2026-12-24:
	 * "better delineate what parts it affects"); each goes to its step.
	 */
	interface Props {
		designer: Designer;
		onGo: (section: string) => void;
	}
	let { designer, onGo }: Props = $props();

	const steps = $derived(changedSteps(designer));
	const game = $derived(designer.baseGame?.name);
</script>

<div class="strip" data-testid="designer-changes">
	<span>{game ? t('modes.designer.changesIn', { game }) : t('modes.contents.changes')}</span>
	{#each steps as step (step.id)}
		<Chip onclick={() => onGo(stepSection(step.id))}>
			<Icon name={step.icon} />
			{t(`modes.step.${step.id}`)}
		</Chip>
	{:else}
		<NoneState inline />
	{/each}
</div>

<style>
	.strip {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		min-height: calc(var(--tap-target) + 2 * var(--space-3));
		padding: var(--space-3);
		border-bottom: var(--card-border);
	}
	span {
		color: var(--on-surface-muted);
	}
</style>
