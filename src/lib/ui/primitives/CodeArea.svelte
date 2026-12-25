<script lang="ts" module>
	/** One piece of a line and what colours it; the same kinds a shown file has (FileView). */
	export interface CodePiece {
		text: string;
		kind?: 'key' | 'string' | 'number' | 'literal' | 'note';
	}
</script>

<script lang="ts">
	/**
	 * Code to type in: a plain text box with line numbers and coloured words drawn behind it, so
	 * typing, selecting and a screen reader work as in any other field. A long line wraps under
	 * itself. For code only shown, use FileView.
	 */
	interface Props {
		label: string;
		value: string;
		oninput: (value: string) => void;
		/** A line's pieces, whose text put together is the line. */
		pieces: (line: string) => readonly CodePiece[];
		/** The line something is wrong on, counted from 1. */
		badLine?: number;
		/** Id of what says what is wrong. */
		describedBy?: string;
		maxlength?: number;
		testid?: string;
	}
	let { label, value, oninput, pieces, badLine, describedBy, maxlength, testid }: Props = $props();
	const lines = $derived(value.split('\n'));
</script>

<div class="code">
	<pre aria-hidden="true">{#each lines as line, i (i)}<span
				class="line"
				class:bad={badLine === i + 1}
				><span
					>{#each pieces(line) as { text, kind }, j (j)}<span class={kind}>{text}</span
						>{/each}</span
				></span
			>{/each}</pre>
	<textarea
		aria-label={label}
		aria-invalid={badLine !== undefined || undefined}
		aria-describedby={describedBy}
		data-testid={testid}
		spellcheck="false"
		autocomplete="off"
		autocapitalize="off"
		{maxlength}
		{value}
		oninput={(e) => oninput(e.currentTarget.value)}></textarea>
</div>

<style>
	.code {
		--gutter: 5ch;
		position: relative;
		border: 1px solid var(--border); /* px-ok: hairline */
		border-radius: var(--radius-sm);
		background: var(--surface-sunken, var(--surface));
		font-size: 0.85rem;
	}
	.code:focus-within {
		border-color: var(--accent);
	}
	pre,
	textarea {
		margin: 0;
		padding-block: var(--space-2);
		font-family: var(--font-code);
		font-size: inherit;
		line-height: calc(1.5 * var(--line-spacing));
		letter-spacing: 0;
		tab-size: 2;
	}
	pre {
		counter-reset: line;
	}
	.line {
		display: grid;
		grid-template-columns: calc(var(--gutter) - 1.5ch) minmax(0, 1fr);
		column-gap: 1.5ch;
		padding-inline-end: var(--space-2);
		counter-increment: line;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.line::before {
		content: counter(line);
		color: var(--on-surface-muted);
		text-align: end;
	}
	.line.bad {
		background: var(--code-wrong-line);
	}
	/* Over the coloured words, with only its caret and selection to be seen. */
	textarea {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		padding-inline: var(--gutter) var(--space-2);
		border: 0;
		overflow: hidden;
		background: none;
		color: transparent;
		caret-color: var(--on-surface);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		resize: none;
		outline: none;
	}
	/* A phone zooms in on a field with smaller text than this. */
	@media (pointer: coarse) {
		.code {
			font-size: 1rem;
		}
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
	.note {
		color: var(--on-surface-muted);
		font-style: italic;
	}
</style>
