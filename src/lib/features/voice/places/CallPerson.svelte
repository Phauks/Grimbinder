<script lang="ts">
	import ChatFace from '../chat/ChatFace.svelte';
	import { talkName } from '../talks/talk-names.ts';
	import type { VoiceCall } from '../voice-call.svelte.ts';

	/** Someone in the call by picture and name, in a list of who is where. */
	interface Props {
		call: VoiceCall;
		who: string;
	}
	let { call, who }: Props = $props();
	const name = $derived(talkName(call, who));
</script>

<span class="person"
	><ChatFace {name} picture={call.pictures[who]} size="small" /><span class="name">{name}</span
	></span
>

<style>
	.person {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		min-width: 0;
		font-weight: 600;
	}
	.name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
