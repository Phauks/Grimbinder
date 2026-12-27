<script lang="ts">
	import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
	import { chatTime } from '#lib/features/voice/chat/conversations.ts';
	import { eventWords } from './chat-events.ts';

	/**
	 * Someone came into the chat or left it, or it got a name, on a quiet line between the
	 * messages (Trevor, 2026-12-27).
	 */
	interface Props {
		line: ChatLine;
		you: string | undefined;
		names: Readonly<Record<string, string>>;
	}
	let { line, you, names }: Props = $props();
</script>

<li class="event" data-testid="chat-event">
	{eventWords(line, you, names)} <span class="at">· {chatTime(line.at)}</span>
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
