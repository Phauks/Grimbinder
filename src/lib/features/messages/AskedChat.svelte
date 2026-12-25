<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChatHead, { type ChatBack } from '#lib/features/voice/chat/ChatHead.svelte';
	import type { Conversation } from '#lib/features/voice/chat/conversations.ts';
	import { nameOf } from './chat-view.ts';
	import type { ChatPerson } from '#lib/core/protocol/messages/messages-protocol.ts';

	/**
	 * A chat this account hasn't said yes to, one a friend asked it into or its group's: nothing
	 * said in it shows.
	 */
	interface Props {
		chat: Conversation;
		/** The friend who asked, if they still have an account. */
		by?: ChatPerson;
		/** A group's chat waits in the list until joined: there is nobody to say no to. */
		group: boolean;
		busy: boolean;
		back?: ChatBack;
		end?: Snippet;
		onAnswer: (join: boolean) => void;
	}
	let { chat, by, group, busy, back, end, onAnswer }: Props = $props();
</script>

<section class="asked" aria-label={chat.title} data-testid="chat-asked">
	<ChatHead
		title={chat.title}
		subtitle={chat.subtitle}
		profiles={chat.profiles}
		{group}
		{back}
		{end}
	/>
	<div class="question">
		<p class="ask">{by ? t('messages.asked', { name: nameOf(by) }) : t('messages.ask')}</p>
		<p class="muted">{t(group ? 'messages.ask.about' : 'messages.asked.about')}</p>
		<div class="answers">
			{#if !group}
				<Button variant="quiet" disabled={busy} onclick={() => onAnswer(false)}
					>{t('messages.decline')}</Button
				>
			{/if}
			<Button variant="accent" disabled={busy} onclick={() => onAnswer(true)}
				>{t('messages.join')}</Button
			>
		</div>
	</div>
</section>

<style>
	.asked {
		display: grid;
		grid-template-rows: auto 1fr;
		min-block-size: 0;
	}
	.question {
		display: grid;
		gap: var(--space-2);
		place-content: center;
		justify-items: center;
		padding: var(--space-4);
		text-align: center;
	}
	p {
		margin: 0;
	}
	.ask {
		font-weight: 600;
	}
	.muted {
		color: var(--on-surface-muted);
	}
	.answers {
		display: flex;
		gap: var(--space-2);
		margin-block-start: var(--space-2);
	}
</style>
