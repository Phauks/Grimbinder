<script lang="ts">
	import type { CallFace } from '../call-faces.ts';
	import CentreOfBoard from '../places/CentreOfBoard.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import TalkBar from './TalkBar.svelte';
	import TalkTitle from './TalkTitle.svelte';
	import type { TalkNow } from './talk-now.ts';

	/**
	 * A private talk on the grim (Trevor's pick, 2026-12-22: "A: on the grim"): in the middle of
	 * the board, that this is private and with whom, and the talk's controls.
	 */
	interface Props {
		call: VoiceCall;
		talk: TalkNow;
		faces: readonly CallFace[];
	}
	let { call, talk, faces }: Props = $props();
</script>

<CentreOfBoard {call} others={talk.others} {faces} testid="talk-centre">
	{#snippet title()}<TalkTitle {call} {talk} />{/snippet}
	{#snippet controls(compact)}<TalkBar {call} {talk} {compact} />{/snippet}
</CentreOfBoard>
