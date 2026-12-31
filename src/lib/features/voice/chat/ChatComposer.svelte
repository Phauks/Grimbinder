<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import {
		mentionChoices,
		mentionQuery,
		withMention,
		type Mentionable
	} from '#lib/core/sync/chat-mentions.ts';
	import { tick, type Snippet } from 'svelte';
	import { MAX_CHAT_TEXT } from '#lib/core/sync/room-chat.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu, { type MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import FairPlayNotice from '#lib/features/show/FairPlayNotice.svelte';
	import { usingMouse } from '#lib/ui/using-mouse.svelte.ts';
	import SavedReplies from './SavedReplies.svelte';

	/**
	 * Where a chat's message is typed: what it answers or that it changes an earlier one above
	 * it, and the people in the chat to pick after an @ (Trevor, 2026-12-17: "allow @ mentioning
	 * people in chat"), shown over the chat so nothing moves.
	 */
	interface Props {
		value: string;
		/** Whom it goes to, for the field's name: "Message Ann". */
		to: string;
		canSend: boolean;
		/** Why nothing can be written, in place of "Chat is closed now". */
		closed?: string;
		people: readonly Mentionable[];
		/** What it answers or changes, above the field. */
		about?: { icon: IconSlot; title: string; text: string; cancel: string };
		/** Why the last message or change didn't go, over the field, which stays where it is. */
		problem?: string;
		editing: boolean;
		/** Asks the Storyteller for a word in private; it can go with no words. */
		consult?: boolean;
		/** This chat offers `consult`: a player's Storyteller chat. */
		consultable?: boolean;
		/** In place of `consult`, during a call: the button that asks for a private talk there. */
		talk?: Snippet;
		/** The Storyteller's saved replies over the field: a private chat of theirs. */
		saved?: boolean;
		/** What the + before the field sends; none leaves the + out. */
		attach?: MenuEntry[];
		onSend: () => void;
		onCancel: () => void;
	}
	let {
		value = $bindable(''),
		to,
		canSend,
		closed,
		people,
		about,
		problem,
		editing,
		consult = $bindable(false),
		consultable = false,
		talk,
		saved = false,
		attach,
		onSend,
		onCancel
	}: Props = $props();
	const asks = $derived(consultable && !talk && consult && !editing);

	const placeholder = $derived(
		canSend ? t('voice.chat.messageTo', { name: to }) : (closed ?? t('voice.chat.closed'))
	);
	const query = $derived(canSend ? mentionQuery(value) : undefined);
	const choices = $derived(query === undefined ? [] : mentionChoices(people, query));

	let say = $state<HTMLElement>();
	/** The caret after what the field holds, to type on or send. */
	async function typeOn(): Promise<void> {
		// Once the field shows it, not a frame later: what is typed next goes after it.
		await tick();
		const input = say?.querySelector('input');
		input?.focus();
		input?.setSelectionRange(value.length, value.length);
	}
	/** Puts `name` in for the @ being typed. */
	function mention(name: string): void {
		value = withMention(value, name);
		void typeOn();
	}

	function send(): boolean {
		if (canSend && (value.trim() || asks)) onSend();
		return false;
	}
</script>

<div class="composer">
	{#if choices.length}
		<ul
			class="mentions"
			{@attach moreGlow}
			aria-label={t('voice.chat.mention')}
			data-testid="chat-mentions"
		>
			{#each choices as person (person.id)}
				<li>
					<button type="button" class="person" onclick={() => mention(person.name)}
						>@{person.name}</button
					>
				</li>
			{/each}
		</ul>
	{/if}
	{#if about}
		<div class="about" data-testid="chat-composer-about">
			<Icon name={about.icon} />
			<span class="quote">
				<span class="title">{about.title}</span>
				<span class="text">{about.text}</span>
			</span>
			<IconButton icon="close" label={about.cancel} onclick={onCancel} />
		</div>
	{/if}
	<p class="problem" aria-live="polite" data-testid="chat-problem">{problem ?? ''}</p>
	{#if saved}
		<!-- With a mouse, Enter then sends it; a finger's press doesn't open the keyboard. -->
		<SavedReplies
			bind:value
			disabled={!canSend || editing}
			onPick={() => {
				if (usingMouse()) void typeOn();
			}}
		/>
	{/if}
	<div class="say" class:attaches={!!attach} bind:this={say}>
		{#if attach}
			<Menu
				label={t('voice.chat.attach')}
				icon="add"
				placement="top"
				items={attach.map((item) => ({
					...item,
					disabled: item.disabled || !canSend || editing
				}))}
			/>
		{/if}
		<TextField
			label={placeholder}
			hideLabel
			{placeholder}
			bind:value
			maxlength={MAX_CHAT_TEXT}
			enterkeyhint="send"
			disabled={!canSend}
			oncommit={send}
			testid="chat-field"
		/>
		<!-- A press leaves the focus in the field, so a phone's keyboard stays for the next message
		     (Trevor, 2026-12-23), as Enter does. -->
		<Button
			variant="accent"
			disabled={!canSend || (!value.trim() && !asks)}
			onmousedown={(event) => event.preventDefault()}
			onclick={send}
		>
			{editing ? t('voice.chat.save') : t('voice.chat.send')}
		</Button>
	</div>
	{#if consultable}
		<!-- Asked of every player who writes to the Storyteller (Trevor, 2026-10-27). -->
		<div class="consult">
			{#if talk}{@render talk()}{:else}<Toggle
					label={t('room.message.consult')}
					checked={consult}
					disabled={!canSend || editing}
					onChange={(on) => (consult = on)}
				/>{/if}
			<FairPlayNotice kind="message" info />
		</div>
	{/if}
</div>

<style>
	.composer {
		position: relative;
		display: grid;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border-block-start: 1px solid var(--border);
	}
	/* A phone on its side (ChatThread's height). */
	@container chat-thread (block-size < 14rem) {
		.composer {
			gap: var(--space-1);
			padding-block: var(--space-1);
		}
	}
	.consult {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
	.mentions {
		position: absolute;
		inset-block-end: 100%;
		inset-inline: var(--space-3);
		list-style: none;
		margin: 0;
		padding: var(--space-1);
		max-block-size: 40dvh;
		overflow: auto;
		background: var(--surface-raised);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		box-shadow: var(--shadow);
		z-index: var(--z-popover);
	}
	.person {
		all: unset;
		box-sizing: border-box;
		display: flex;
		align-items: center;
		inline-size: 100%;
		min-block-size: var(--tap-target);
		padding-inline: var(--space-2);
		border-radius: var(--radius-sm);
		cursor: pointer;
	}
	.person:hover,
	.person:focus-visible {
		background: var(--surface-hover);
	}
	.about {
		display: grid;
		grid-template-columns: auto 1fr auto;
		gap: var(--space-2);
		align-items: center;
		color: var(--heading);
	}
	.quote {
		display: grid;
		min-inline-size: 0;
		padding-inline-start: var(--space-2);
		border-inline-start: 0.2rem solid var(--heading);
		font-size: 0.85em;
	}
	.title {
		font-weight: 600;
	}
	.text {
		color: var(--on-surface-muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.say {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: var(--space-2);
		align-items: end;
	}
	.say.attaches {
		grid-template-columns: auto 1fr auto;
	}
	.problem {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.85em;
	}
	/* Stays in the page, so what comes into it is read out. */
	.problem:empty {
		position: absolute;
	}
</style>
