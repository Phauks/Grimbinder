<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { RuleConflict } from '#lib/core/modes/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import { modeLabel } from './labels.ts';

	interface Props {
		/** The picks' names, or Standard when there are none. */
		names: string;
		count: number;
		conflicts: readonly RuleConflict[];
		/** A pick's name by its id. */
		nameOf: (id: string) => string;
		onopen: () => void;
		/** The first mode's About, under the button. */
		children: Snippet;
	}
	let { names, count, conflicts, nameOf, onopen, children }: Props = $props();

	/** One conflict on one line, the first of them under the button. */
	function conflictLine(c: RuleConflict): string {
		const [first, second] = c.ids.map(nameOf);
		return c.part
			? t('modes.conflictLine', { first, second, part: modeLabel('part', c.part) })
			: t('modes.conflictListedLine', { first, second });
	}
</script>

<!-- One button and one dialog for every mode and rule picked (Trevor, 2026-12-17, option A),
	the first conflict on the line under it, kept so nothing moves when it shows. -->
<PageSection title={t('modes.modesAndRules')} card>
	<Button variant="field" icon="fabled" onclick={onopen} data-testid="modes-and-rules">
		<span class="picked">{names}</span>
		<CountBadge {count} />
	</Button>
	<p
		class="conflicts"
		class:shown={conflicts.length > 0}
		role="status"
		data-testid="modes-conflicts"
	>
		<Icon name="warning" />
		<span class="line"
			>{conflicts[0]
				? t('modes.conflictsLine', { count: conflicts.length, first: conflictLine(conflicts[0]) })
				: t('common.none')}</span
		>
	</p>
	{@render children()}
</PageSection>

<style>
	/* A long list of picks is cut on the button, never the page. */
	.picked {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		text-align: start;
	}
	/* One line, cut when long: the dialog lists every conflict whole. */
	.conflicts {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		margin: var(--space-1) 0 0;
		color: var(--evil-text);
		visibility: hidden;
	}
	.conflicts.shown {
		visibility: visible;
	}
	.conflicts .line {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
