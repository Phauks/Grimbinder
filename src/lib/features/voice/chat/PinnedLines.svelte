<script lang="ts">
	import NameText from '#lib/ui/primitives/NameText.svelte';
	import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
	import type { RowPerson } from '#lib/core/protocol/friends/friends-protocol.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import ChatFace from './ChatFace.svelte';
	import { chatTime, lineWords } from './conversations.ts';

	/**
	 * A chat's pinned messages (Trevor picked it, 2026-12-22): a tap goes to the message where it
	 * was said, and its button unpins it for everyone in the chat.
	 */
	interface Props {
		/** The newest first. */
		lines: readonly ChatLine[];
		nameOf: (id: string) => string;
		colourOf: (id: string) => string | undefined;
		pictures: Readonly<Record<string, string>>;
		/** Each person, for their avatar in an account's chat. */
		profileOf?: (id: string) => RowPerson | null;
		canUnpin: boolean;
		onGo: (line: ChatLine) => void;
		onUnpin: (line: ChatLine) => void;
	}
	let { lines, nameOf, colourOf, pictures, profileOf, canUnpin, onGo, onUnpin }: Props = $props();
</script>

<ul data-testid="pinned-lines">
	{#each lines as line (line.id)}
		<li>
			<button type="button" onclick={() => onGo(line)}>
				<ChatFace
					name={nameOf(line.from)}
					picture={pictures[line.from]}
					profiles={profileOf ? [profileOf(line.from)] : undefined}
					size="small"
				/>
				<span class="words">
					<span class="who"
						><b><NameText name={nameOf(line.from)} colour={colourOf(line.from)} /></b>
						{chatTime(line.at)}</span
					>
					<span class="text">{lineWords(line)}</span>
				</span>
			</button>
			<IconButton
				icon="unpinFace"
				label={t('voice.chat.unpin')}
				disabled={!canUnpin}
				onclick={() => onUnpin(line)}
			/>
		</li>
	{:else}
		<NoneState as="li" icon="pinFace" text={t('none.pins')} />
	{/each}
</ul>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		gap: var(--space-2);
		align-items: center;
	}
	li + li {
		border-block-start: 1px solid var(--border); /* px-ok: hairline */
	}
	button {
		display: flex;
		flex: 1;
		gap: var(--space-3);
		min-inline-size: 0;
		min-block-size: var(--tap-target);
		padding: var(--space-3) 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.words {
		display: grid;
		gap: var(--space-1);
		min-inline-size: 0;
	}
	.who {
		color: var(--on-surface-muted);
		font-size: 0.85em;
	}
	.who b {
		color: var(--on-surface);
	}
	.text {
		overflow-wrap: anywhere;
		white-space: pre-wrap;
	}
</style>
