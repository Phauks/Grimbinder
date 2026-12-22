<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChatHead, { type ChatSwitcher } from '#lib/features/voice/chat/ChatHead.svelte';
	import type { Conversation } from '#lib/features/voice/chat/conversations.ts';
	import { nameOf } from './chat-view.ts';
	import type { ChatPerson } from './messages-protocol.ts';

	/** A chat a friend asked this account into, until it says yes or no: nothing said in it shows. */
	interface Props {
		chat: Conversation;
		by: ChatPerson;
		busy: boolean;
		switcher?: ChatSwitcher;
		onAnswer: (join: boolean) => void;
	}
	let { chat, by, busy, switcher, onAnswer }: Props = $props();
</script>

<section class="asked" aria-label={chat.title} data-testid="chat-asked">
	<ChatHead title={chat.title} subtitle={chat.subtitle} profiles={chat.profiles} {switcher} />
	<div class="question">
		<p class="ask">{t('messages.asked', { name: nameOf(by) })}</p>
		<p class="muted">{t('messages.asked.about')}</p>
		<div class="answers">
			<Button variant="quiet" disabled={busy} onclick={() => onAnswer(false)}
				>{t('messages.decline')}</Button
			>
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
