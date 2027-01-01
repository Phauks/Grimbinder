<script lang="ts">
	import { chatTime } from './conversations.ts';

	/** Something that happened, on a quiet line between a chat's messages (Trevor, 2026-12-27). */
	let { words, at }: { words: string; at: number } = $props();
</script>

<li class="event" data-testid="chat-event">
	{words} <span class="at">· {chatTime(at)}</span>
</li>

<style>
	.event {
		align-self: center;
		max-inline-size: 90%;
		margin-block: var(--space-2) var(--space-1);
		color: var(--on-surface-muted);
		font-size: 0.85em;
		text-align: center;
		text-wrap: balance;
		overflow-wrap: anywhere;
	}
	.event + :global(.event) {
		margin-block-start: 0;
	}
	.at {
		white-space: nowrap;
	}
</style>
