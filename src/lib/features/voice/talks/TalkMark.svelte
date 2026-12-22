<script lang="ts">
	import Icon from '#lib/ui/icons/Icon.svelte';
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
</script>

<span class="mark" data-testid="talk-mark"
	><Icon name="messages" />{talkName(call, others[0])}{others.length > 1
		? ` +${others.length - 1}`
		: ''}</span
>

<style>
	.mark {
		position: absolute;
		inset-block-start: -8%;
		inset-inline-start: 50%;
		translate: -50% 0;
		display: inline-flex;
		align-items: center;
		gap: 0.2em;
		padding: 0.15em 0.55em;
		border-radius: var(--radius-full);
		background: var(--heading);
		color: var(--surface);
		font-size: 0.8rem;
		font-weight: 700;
		line-height: 1.3;
		white-space: nowrap;
		box-shadow: var(--shadow);
	}
</style>
