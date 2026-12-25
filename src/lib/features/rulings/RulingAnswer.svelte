<script lang="ts">
	import PersonAvatar from '#lib/features/friends/PersonAvatar.svelte';
	import { nameOf } from '#lib/features/messages/chat-view.ts';
	import type { RulingAnswer } from '#lib/core/protocol/rulings/rulings-protocol.ts';
	import { agoText } from './rulings-text.ts';
	import RulingMenu from './RulingMenu.svelte';

	/** One answer to your question: what they picked, who, and why. */
	let { id, answer }: { id: string; answer: RulingAnswer } = $props();
</script>

<article data-testid="ruling-answer">
	<span class="face"><PersonAvatar person={answer.by} /></span>
	<div class="words">
		<p class="head">
			{#if answer.pick}<b>{answer.pick}</b>{/if}
			<span>{nameOf(answer.by)} · {agoText(answer.at)}</span>
		</p>
		{#if answer.why}<p class="why">{answer.why}</p>{/if}
	</div>
	<RulingMenu
		{id}
		line={answer.line}
		by={answer.by}
		text={[answer.pick, answer.why].filter(Boolean).join('. ')}
	/>
</article>

<style>
	article {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: start;
		gap: var(--space-2);
		padding-block: var(--space-2);
	}
	.face {
		display: grid;
		inline-size: 2.25rem;
		block-size: 2.25rem;
	}
	.words {
		display: grid;
		gap: var(--space-1);
		overflow-wrap: anywhere;
	}
	p {
		margin: 0;
		line-height: calc(1.4 * var(--line-spacing));
	}
	.why {
		white-space: pre-line;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--space-2);
	}
	.head span {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	.head b {
		color: var(--heading);
		font-size: 1.1rem;
	}
</style>
