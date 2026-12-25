<script lang="ts">
	import { isObject } from '#lib/core/data/validate.ts';
	import type { RuleSwitch } from '#lib/core/modes/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ModeValue from './ModeValue.svelte';

	/**
	 * The choices a special rule brings to New game: each one's name, whether it starts on, and
	 * what the rule becomes with it on. Inspect and a rule's Workshop page list them the same.
	 */
	let { switches }: { switches: readonly RuleSwitch[] } = $props();

	/** What a choice sets or adds, part by part. */
	const changes = (sw: RuleSwitch) =>
		[sw.set, sw.add].flatMap((made) =>
			[made?.setup, made?.rules].flatMap((parts) => Object.entries(parts ?? {}))
		);
	/** What a choice says it does, each sentence once: its instructions, or a night step's line. */
	const words = (sw: RuleSwitch): string[] => [
		...new Set(
			changes(sw)
				.flatMap(([, value]) => (Array.isArray(value) ? (value as unknown[]) : [value]))
				.filter(isObject)
				.flatMap((v) => [v.instructions, v.text])
				.filter((said) => typeof said === 'string')
		)
	];
</script>

<ul data-testid="rule-choices">
	{#each switches as sw (sw.id)}
		<li>
			<div class="head">
				<span class="name">{sw.name}</span>
				<span class="starts">{sw.default ? t('workshop.rule.on') : t('workshop.rule.off')}</span>
			</div>
			{#each words(sw) as line (line)}
				<p>{line}</p>
			{:else}
				<!-- No words of its own: what it changes, as the cards show it. -->
				{#each changes(sw) as [part, value], i (part + i)}
					<div><ModeValue field={part} {value} /></div>
				{/each}
			{/each}
		</li>
	{/each}
</ul>

<style>
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		gap: var(--space-1);
		padding-block: var(--space-2);
	}
	li + li {
		border-top: 1px solid var(--border);
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
	}
	.name {
		font-weight: 600;
	}
	.starts {
		flex: none;
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	p {
		margin: 0;
	}
</style>
