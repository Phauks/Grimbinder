<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import type { JoinRules } from '#lib/core/join-rules/join-rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import JoinRulesView from '#lib/features/join-rules/JoinRulesView.svelte';
	import ChatHead, { type ChatBack } from './ChatHead.svelte';

	/**
	 * The room's rules of conduct where a chat opens (Trevor, 2026-12-22: "Below all chat, in a
	 * separate room"): a player's as they accepted them, the Storyteller's as set. Only to read.
	 */
	interface Props {
		rules: JoinRules;
		subtitle: string;
		/** The way back to the list, where it isn't beside this. */
		back?: ChatBack;
	}
	let { rules, subtitle, back }: Props = $props();
</script>

<section class="conduct" aria-label={t('voice.chat.conduct')} data-testid="chat-conduct">
	<ChatHead title={t('voice.chat.conduct')} {subtitle} icon="conduct" {back} />
	<div class="text" {@attach moreGlow}><JoinRulesView {rules} /></div>
</section>

<style>
	.conduct {
		display: grid;
		grid-template-rows: auto 1fr;
		min-block-size: 0;
		block-size: 100%;
	}
	.text {
		overflow: auto;
		min-block-size: 0;
		padding: var(--space-4) var(--space-3);
	}
</style>
