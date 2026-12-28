<script lang="ts">
	import { resolve } from '$app/paths';
	import type { GroupSummary } from '#lib/core/protocol/groups/groups-protocol.ts';
	import { layoutOf } from '#lib/core/protocol/messages/group-layout.ts';
	import {
		groupChatId,
		threadRoot,
		type AccountChat,
		type ChatChannel
	} from '#lib/core/protocol/messages/messages-protocol.ts';
	import { channelName, headingName, threadTitle } from '#lib/features/messages/chat-view.ts';
	import { messages } from '#lib/features/messages/messages.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { fold, isFolded } from './folded-headings.svelte.ts';
	import { ABOUT, PLAY } from './group-places.ts';
	import ChannelFaces from '#lib/features/voice-channels/ChannelFaces.svelte';
	import { whoIsIn } from '#lib/features/voice-channels/who-is-in.svelte.ts';

	/**
	 * What is in a group, beside whichever of it is open: its games and polls, its rules, and its
	 * channels under their headings, with the threads written in lately under theirs (Trevor picked
	 * it as mocked, 2026-12-27).
	 */
	interface Props {
		group: GroupSummary;
		/** The group's chat, once the account's chats are in. */
		chat?: AccountChat;
		/** PLAY, ABOUT or a channel's id. */
		open?: string;
		/** The open thread's id: `open` is the channel its message is in. */
		thread?: string;
		onOpen: (place: string) => void;
		/** For its owner. */
		onArrange?: () => void;
	}
	let { group, chat, open, thread, onOpen, onArrange }: Props = $props();

	const channels = $derived(chat?.channels ?? []);
	const byId = $derived(new Map(channels.map((channel) => [channel.id, channel])));
	const headings = $derived(chat?.headings ?? []);
	const sections = $derived(
		layoutOf(channels, headings).map(({ heading, channels: ids }) => ({
			heading: headings.find(({ id }) => id === heading),
			channels: ids.map((id) => byId.get(id)!)
		}))
	);
	const marked = ({ id, unread }: ChatChannel) => unread > 0 || id === open || id === thread;
	/** The oldest message's first, so a new line moves none. */
	const threadsOn = (channel: string, folded: boolean) =>
		(chat?.threads ?? [])
			.filter((one) => one.on === channel && (!folded || marked(one)))
			.sort((a, b) => Number(threadRoot(a.id)) - Number(threadRoot(b.id)));
	/** Under a folded heading, what is new, where people talk and what is open still show. */
	const shown = (under: ChatChannel[], folded: boolean) =>
		folded
			? under.filter(
					(one) =>
						marked(one) ||
						threadsOn(one.id, true).length > 0 ||
						whoIsIn.of(one.id).length > 0 ||
						!!whoIsIn.game(one.id)
				)
			: under;

	const talks = $derived(channels.some(({ voice }) => voice) ? chat?.id : undefined);
	$effect(() => (talks ? whoIsIn.watch(talks) : undefined));
</script>

{#snippet row(
	id: string,
	icon: IconSlot,
	name: string,
	count: number,
	warn: boolean,
	muted = false,
	under = false
)}
	<button
		type="button"
		class="row"
		class:current={id === open || id === thread}
		class:new={warn && count}
		class:under
		aria-current={id === open || id === thread || undefined}
		data-testid="group-place"
		data-place={id}
		onclick={() => onOpen(id)}
	>
		<span class="mark"><Icon name={icon} /></span>
		<span class="name">{name}</span>
		{#if muted}
			<span class="mark" role="img" aria-label={t('messages.channel.muted')}
				><Icon name="soundOff" /></span
			>
		{/if}
		{#if count}
			<span aria-label={warn ? t('voice.chat.unread', { count }) : undefined}
				><CountBadge {count} {warn} testid={warn ? 'chat-unread' : undefined} /></span
			>
		{/if}
	</button>
{/snippet}

{#snippet talk(id: string, name: string)}
	{@const here = whoIsIn.of(id)}
	{@const game = whoIsIn.game(id)}
	<button
		type="button"
		class="row"
		class:current={id === open}
		aria-current={id === open || undefined}
		data-testid="group-place"
		data-place={id}
		onclick={() => onOpen(id)}
	>
		<span class="mark"><Icon name="sound" /></span>
		<span class="name">{name}</span>
		{#if game}
			<span class="playing" data-testid="channel-playing">
				<Icon name="resume" />
				{t('voice-channels.playing', { count: game.here })}
			</span>
		{/if}
		{#if here.length}
			<span class="visually-hidden">{t('voice.call.here', { count: here.length })}</span>
			<ChannelFaces people={here} />
		{/if}
	</button>
{/snippet}

<nav aria-label={t('groups.places', { name: group.name })}>
	<header>
		<IconButton icon="back" label={t('groups.backToList')} href={resolve('/groups')} />
		<span class="group">
			<h2 class="title">{group.name}</h2>
			<span class="muted">{t('groups.people', { count: group.members })}</span>
		</span>
		{#if onArrange}
			<IconButton
				icon="edit"
				label={t('groups.arrange')}
				disabled={!chat?.channels}
				onclick={onArrange}
			/>
		{/if}
	</header>
	<div class="scroll" {@attach moreGlow}>
		{@render row(PLAY, 'resume', t('groups.play'), group.games.length, false)}
		{@render row(ABOUT, 'info', t('groups.about'), group.requests ?? 0, false)}
		{#if chat?.channels}
			{#each sections as { heading, channels: under } (heading?.id ?? 0)}
				{@const folded = !!heading && isFolded(chat.id, heading.id)}
				{#if heading}
					<button
						type="button"
						class="heading"
						aria-expanded={!folded}
						onclick={() => fold(chat.id, heading.id, !folded)}
					>
						<!-- eslint-disable-next-line grim/caret-section -- a side list's own expander, like the Library's folders, not a section: what is unread under it stays in sight (Trevor picked it as mocked, 2026-12-27) -->
						<span class="fold" class:folded><Icon name="expand" /></span>
						<span class="name">{headingName(heading)}</span>
					</button>
				{/if}
				{#each shown(under, folded) as channel (channel.id)}
					{#if channel.voice}{@render talk(channel.id, channelName(chat, channel))}
					{:else}{@render row(
							channel.id,
							'asksNumber',
							channelName(chat, channel),
							channel.unread,
							true,
							channel.muted
						)}
						{#each threadsOn(channel.id, folded) as one (one.id)}
							{@render row(one.id, 'reply', threadTitle(one), one.unread, true, false, true)}
						{/each}
					{/if}
				{/each}
			{/each}
		{:else if chat}
			<!-- Its channels are for those who joined its chat, which opening it asks. -->
			{@render row(groupChatId(group.code), 'messages', t('groups.chat'), 0, true)}
		{:else}
			<p class="muted">{messages.error || t('friends.loading')}</p>
		{/if}
	</div>
</nav>

<style>
	.playing {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: var(--space-1);
		font-size: 0.85rem;
	}
	nav {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: auto minmax(0, 1fr);
		min-block-size: 0;
	}
	/* As tall as the head of what is open beside it (ChatHead), so their lines meet. */
	header {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		padding: var(--space-2) var(--space-1);
		border-block-end: 1px solid var(--border);
	}
	.group {
		display: grid;
		flex: 1;
		min-inline-size: 0;
	}
	.title {
		margin: 0;
		font-size: 1em;
		font-weight: 600;
	}
	.title,
	.name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.85em;
	}
	.scroll {
		overflow-y: auto;
		padding-block: var(--space-1) var(--space-4);
	}
	p {
		margin: 0;
		padding: var(--space-3);
	}
	button {
		all: unset;
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: var(--space-2);
		inline-size: 100%;
		min-block-size: var(--tap-target);
		padding-inline: var(--space-4) var(--space-3);
		color: var(--on-surface-muted);
		cursor: pointer;
	}
	button:hover {
		background: var(--surface-hover);
	}
	button:focus-visible {
		box-shadow: var(--focus-glow);
	}
	.row.under {
		padding-inline-start: calc(var(--space-4) + 1.15rem + var(--space-2));
	}
	.row.current {
		background: var(--surface-selected);
		color: var(--heading);
	}
	.new:not(.current) {
		color: var(--on-surface);
		font-weight: 600;
	}
	.name {
		flex: 1;
		min-inline-size: 0;
	}
	.mark,
	.fold {
		display: inline-flex;
		flex: none;
	}
	.mark {
		font-size: 1.15rem;
	}
	.heading {
		margin-block-start: var(--space-1);
		padding-inline-start: var(--space-3);
		font-size: 0.85rem;
		font-weight: 600;
	}
	.folded {
		rotate: -90deg;
	}
</style>
