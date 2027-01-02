<script lang="ts" module>
	/** One piece of a line and what colours it; `plain` and none are the text's own colour. */
	export interface CodePiece {
		text: string;
		kind?: 'key' | 'string' | 'number' | 'literal' | 'punctuation' | 'note' | 'plain';
	}
</script>

<script lang="ts">
	/**
	 * Lines of code to read, numbered and coloured: a FileView's text, and a Tabletop Simulator
	 * script's. The numbers are drawn, not text, so selecting the code copies only the code. A
	 * long line wraps under itself. What scrolls is whoever shows it.
	 */
	interface Props {
		lines: readonly (readonly CodePiece[])[];
		/** The lines being talked about, first to last, counted from 1. They scroll into view. */
		lit?: { from: number; to: number };
		/** Lines with something wrong on them. */
		marked?: readonly number[];
		/** Its name where it is all there is in what scrolls, so the keyboard can get to it. */
		label?: string;
		testid?: string;
	}
	let { lines, lit, marked = [], label, testid }: Props = $props();

	const NL = '\n';
	const wrong = $derived(new Set(marked));
	let body = $state<HTMLElement>();
	$effect(() => {
		if (!lit) return;
		// One line goes in the middle, for what is round it; several start at the top.
		const block = lit.from === lit.to ? 'center' : 'start';
		body?.children[lit.from - 1]?.scrollIntoView({ block });
	});
</script>

<!-- What scrolls needs a stop for the keyboard. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<pre
	data-testid={testid}
	role={label ? 'region' : undefined}
	aria-label={label}
	tabindex={label ? 0 : undefined}><code bind:this={body}
		>{#each lines as line, i (i)}<span
				class="line"
				class:lit={lit && i + 1 >= lit.from && i + 1 <= lit.to}
				class:bad={wrong.has(i + 1)}
				><!-- One grid cell beside the number, however many coloured pieces. --><span
					>{#each line as { text, kind }, j (j)}{#if !kind || kind === 'plain'}{text}{:else}<span
								class={kind}>{text}</span
							>{/if}{/each}{NL}</span
				></span
			>{/each}</code
	></pre>

<style>
	pre {
		margin: 0;
		padding-block: var(--space-2);
		counter-reset: line;
		font-size: 0.85rem;
		line-height: calc(1.5 * var(--line-spacing));
		letter-spacing: 0;
		tab-size: 2;
	}
	code {
		font-family: var(--font-code);
	}
	/* Each line wraps under itself, its number in a gutter beside it. */
	.line {
		display: grid;
		grid-template-columns: var(--gutter, 4.5ch) minmax(0, 1fr);
		column-gap: 1.5ch;
		border-inline-start: calc(0.25 * var(--space-2)) solid transparent;
		counter-increment: line;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		scroll-margin-block: var(--space-2);
	}
	.line::before {
		content: counter(line);
		color: var(--on-surface-muted);
		text-align: end;
		user-select: none;
	}
	.lit {
		border-color: var(--accent);
		background: var(--surface-hover);
	}
	.bad {
		background: var(--code-wrong-line);
	}
	.key {
		color: var(--code-key);
	}
	.string {
		color: var(--code-string);
	}
	.number {
		color: var(--code-number);
	}
	.literal {
		color: var(--code-literal);
	}
	.punctuation {
		color: var(--code-punctuation);
	}
	.note {
		color: var(--on-surface-muted);
		font-style: italic;
	}
</style>
