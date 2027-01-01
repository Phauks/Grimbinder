<script lang="ts">
	import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
	import ChatEventRow from '#lib/features/voice/chat/ChatEventRow.svelte';
	import { eventWords } from './chat-events.ts';

	/** Someone came into the chat or left it, or it got a name (Trevor, 2026-12-27). */
	interface Props {
		line: ChatLine;
		you: string | undefined;
		names: Readonly<Record<string, string>>;
	}
	let { line, you, names }: Props = $props();
</script>

<ChatEventRow words={eventWords(line, you, names)} at={line.at} />
