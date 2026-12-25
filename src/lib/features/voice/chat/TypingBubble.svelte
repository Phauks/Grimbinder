<script lang="ts">
	import type { RowPerson } from '#lib/core/protocol/friends/friends-protocol.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import ChatFace from './ChatFace.svelte';

	/**
	 * Who types in this chat now, as the last item of its lines (Trevor, 2026-12-23: "Like in
	 * iMessage and discord. Show when ppl are typing"): their face, their name and a bubble of
	 * dots, where the message then comes. The dots stand still with animations off.
	 */
	interface Props {
		/** In the order they began. */
		names: readonly string[];
		/** The first one's face. */
		picture?: string;
		profile?: RowPerson | null;
	}
	let { names, picture, profile }: Props = $props();

	const words = $derived(
		names.length === 1
			? t('voice.chat.typing.one', { name: names[0] })
			: names.length <= 3
				? t('voice.chat.typing.some', { names: intl.list(names) })
				: t('voice.chat.typing.many')
	);
</script>

<li class="typing" data-testid="chat-typing">
	<ChatFace
		name={names[0]}
		{picture}
		size="small"
		group={names.length > 3}
		profiles={profile !== undefined && names.length <= 3 ? [profile] : undefined}
	/>
	<div class="body">
		<span class="who">{words}</span>
		<span class="bubble" aria-hidden="true"
			><span class="dot"></span><span class="dot"></span><span class="dot"></span></span
		>
	</div>
</li>

<style>
	.typing {
		display: flex;
		gap: var(--space-2);
		align-items: flex-start;
		margin-block-start: var(--space-2);
		max-inline-size: 85%;
	}
	.body {
		display: grid;
		gap: 0.15rem;
		justify-items: start;
		min-inline-size: 0;
	}
	.who {
		font-size: 0.8em;
		font-weight: 600;
		color: var(--on-surface-muted);
	}
	/* As tall as a one-line message, which takes its place. */
	.bubble {
		display: flex;
		align-items: center;
		gap: 0.3rem;
		block-size: calc(1lh + 1rem);
		padding-inline: 0.85rem;
		border-radius: 1rem 1rem 1rem 0.3rem;
		background: var(--chat-bubble);
	}
	.dot {
		inline-size: 0.45rem;
		block-size: 0.45rem;
		border-radius: 50%;
		background: var(--on-surface-muted);
		animation: typing 1.2s ease-in-out infinite;
	}
	.dot:nth-child(2) {
		animation-delay: 0.15s;
	}
	.dot:nth-child(3) {
		animation-delay: 0.3s;
	}
	@keyframes typing {
		0%,
		60%,
		100% {
			transform: none;
			opacity: 0.55;
		}
		30% {
			transform: translateY(-0.25rem);
			opacity: 1;
		}
	}
	:global(:root[data-motion-off]) .dot {
		animation: none;
	}
</style>
