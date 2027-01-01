<script lang="ts">
	import AwayMark from '../places/AwayMark.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { talkName } from './talk-names.ts';

	/**
	 * On the seat of someone in a private talk the table may see (Trevor, 2026-12-22: "public
	 * knowledge"): who they are with, the first by name and how many more. Their seat's sheet
	 * names them all.
	 */
	interface Props {
		call: VoiceCall;
		others: readonly string[];
	}
	let { call, others }: Props = $props();
	const more = $derived(others.length > 1 ? ` +${others.length - 1}` : '');
</script>

<AwayMark icon="messages" text="{talkName(call, others[0])}{more}" testid="talk-mark" />
