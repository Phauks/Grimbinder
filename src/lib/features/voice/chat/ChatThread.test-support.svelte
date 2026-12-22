<script lang="ts">
	// For ChatThread.svelte.test.ts: the open chat, as a new object at every room update.
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import ChatThread from './ChatThread.svelte';
	import type { Conversation } from './conversations.ts';

	let { call, chat }: { call: VoiceCall; chat: Conversation } = $props();
	const shown = $derived({ ...chat });
</script>

<ChatThread {call} chat={shown} wide />
