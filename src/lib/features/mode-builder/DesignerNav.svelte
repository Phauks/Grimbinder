<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import type { DesignerSection } from './designer-pieces.ts';

	/**
	 * The Game designer's nav (Trevor, 2026-12-18: "have the left side part be a nav and you can
	 * go through it"): every piece's sections in the editor's order, the one in view marked, and
	 * a tap scrolling the editor to one. Where the window is too narrow for it beside the editor,
	 * it is a Go to drop-down above it.
	 */
	interface Props {
		groups: readonly { id: string; heading?: string; sections: readonly DesignerSection[] }[];
		/** The section in view. */
		current?: string;
		onGo: (id: string) => void;
		/** Every problem in the file, and where they are listed. */
		problems: number;
		onProblems: () => void;
	}
	let { groups, current, onGo, problems, onProblems }: Props = $props();

	const options = $derived(
		groups.flatMap((g) =>
			g.sections.map((s) => ({ value: s.id, label: s.label, group: g.heading }))
		)
	);
</script>

<nav class="nav" aria-label={t('modes.designer.nav')} data-testid="designer-nav">
	<div class="list" data-column-scroll {@attach moreGlow}>
		{#each groups as group (group.id)}
			{#if group.heading}<h3>{group.heading}</h3>{/if}
			{#each group.sections as section (section.id)}
				<button
					type="button"
					class="item"
					data-section={section.id}
					aria-current={current === section.id ? 'location' : undefined}
					onclick={() => onGo(section.id)}
				>
					<Icon name={section.icon} />
					<span class="label">{section.label}</span>
					{#if section.problems > 0}
						<CountBadge count={section.problems} warn />
					{:else if section.tally}
						<CountBadge
							count={section.tally.count}
							total={section.tally.total}
							warn={section.tally.count < section.tally.total}
						/>
					{:else if section.held !== undefined}
						<CountBadge count={section.held} />
					{:else if section.changed}
						<span class="mark">{t('modes.builder.changed')}</span>
					{/if}
				</button>
			{/each}
		{/each}
	</div>
	<button type="button" class="foot" onclick={onProblems}>
		<span>{t('modes.builder.problems')}</span>
		<CountBadge count={problems} warn={problems > 0} />
	</button>
</nav>

<div class="go">
	<Select
		label={t('modes.designer.goTo')}
		value={current}
		{options}
		onChange={onGo}
		testid="designer-go"
	/>
</div>

<style>
	.nav {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		min-height: 0;
		max-height: 100%;
		padding: var(--space-2);
		border: 1px solid var(--border); /* px-ok: hairline */
		border-radius: var(--radius-sm);
		background: var(--panel-background);
	}
	.list {
		display: grid;
		align-content: start;
		gap: var(--space-1);
		min-height: 0;
		overflow-y: auto;
	}
	h3 {
		margin: var(--space-2) 0 0;
		padding: 0 var(--space-2);
		color: var(--on-surface-muted);
		font-size: 0.8rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}
	.item,
	.foot {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
		padding: 0 var(--space-2);
		border: 1px solid transparent; /* px-ok: hairline */
		border-radius: var(--radius-sm);
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.item:hover,
	.foot:hover {
		background: var(--surface-hover);
	}
	.item[aria-current] {
		background: var(--surface-selected);
		border-color: var(--accent);
	}
	.label {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.mark {
		color: var(--accent);
		font-size: 0.8rem;
	}
	.foot {
		justify-content: space-between;
		flex: none;
		border-top-color: var(--border);
		border-radius: 0;
	}
	.go {
		display: none;
	}
	/* Too narrow for the nav beside the editor: a drop-down above it. */
	@container designer (max-width: 40rem) {
		.nav {
			display: none;
		}
		.go {
			display: block;
		}
	}
</style>
