<script lang="ts">
	import { joinRulesBlocks, type JoinRules } from '#lib/core/join-rules/join-rules.ts';
	import { creditText, updatedText } from './join-rules-text.ts';

	/**
	 * Rules as people read them (core/join-rules): each line a paragraph, "- " lines a list, then
	 * when they last changed and the credit their template's source asks for. The same in the
	 * Rules sheet, on a group's page and on a public game's page.
	 */
	let { rules, updated = false }: { rules: JoinRules; updated?: boolean } = $props();

	const blocks = $derived(joinRulesBlocks(rules.text));
	const credit = $derived(creditText(rules));
	const foot = $derived([updated ? updatedText(rules) : undefined, credit].filter(Boolean));
</script>

<div class="rules" data-testid="join-rules">
	{#each blocks as block, i (i)}
		{#if block.kind === 'text'}<p>{block.text}</p>{:else}<ul>
				{#each block.items as item, j (j)}<li>{item}</li>{/each}
			</ul>{/if}
	{/each}
	{#if foot.length}<p class="foot">{foot.join(' · ')}</p>{/if}
</div>

<style>
	.rules {
		display: grid;
		gap: var(--space-2);
		max-inline-size: 65ch;
		line-height: calc(1.45 * var(--line-spacing));
		overflow-wrap: anywhere;
	}
	p,
	ul {
		margin: 0;
	}
	ul {
		display: grid;
		gap: var(--space-1);
		padding-inline-start: 1.25em;
	}
	.foot {
		margin-block-start: var(--space-1);
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
</style>
