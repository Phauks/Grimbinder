<script lang="ts">
	import { chatAndChannel } from '#lib/core/protocol/messages/messages-protocol.ts';
	import { MAX_CHANNEL_CAMERAS } from '#lib/core/sync/voice-channel.ts';
	import PersonAvatar from '#lib/features/friends/PersonAvatar.svelte';
	import ChatHead, { type ChatBack } from '#lib/features/voice/chat/ChatHead.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { channelCall } from './channel-call.svelte.ts';
	import ChannelCallView from './ChannelCallView.svelte';
	import ChannelTools from './ChannelTools.svelte';
	import { goToGame, startGame } from './go-to-game.ts';
	import { channelGameTold, channelsTold } from './told.svelte.ts';
	import { whoIsIn } from './who-is-in.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';

	/**
	 * A group's voice channel, open beside its channels: who is in it and Join, then the call
	 * itself. The first time, it says who can see that someone is there.
	 */
	interface Props {
		/** The channel's id. */
		channel: string;
		name: string;
		/** The group's name. */
		group: string;
		wide: boolean;
		back?: ChatBack;
	}
	let { channel, name, group, wide, back }: Props = $props();

	// The list of channels isn't beside it on a phone.
	$effect(() => whoIsIn.watch(chatAndChannel(channel).chat));
	const here = $derived(whoIsIn.of(channel));
	const game = $derived(whoIsIn.game(channel));
	const joined = $derived(channelCall.in(channel));
	const held = $derived(joined ? channelCall.held : undefined);

	/** In one line on a phone too, where the bar below names the group. */
	const subtitle = $derived.by(() => {
		if (game) return t('voice-channels.playing', { count: game.here });
		if (!here.length) return group;
		if (!wide) return t('voice.call.here', { count: here.length });
		return t('voice-channels.here', { group, count: here.length });
	});
	const toGameLabel = $derived(t(game ? 'voice-channels.joinGame' : 'voice-channels.play'));
	/** Into the game started from here, or a new one whose people come from here. */
	function toGame(): void {
		if (game) goToGame(game);
		else if (channelGameTold.done) start();
		else telling = true;
	}
	/** The first time, it says who sees the game before anyone does. */
	let telling = $state(false);
	function start(): void {
		channelGameTold.keep();
		startGame({ channel, name, group });
	}

	function join(): void {
		void channelCall.join({ channel, name, group }).then(() => channelsTold.keep());
	}
</script>

<section aria-label={name} data-testid="channel-pane">
	<ChatHead title={name} {subtitle} icon="sound" {back}>
		{#snippet end()}
			{#if wide}
				<Button icon="resume" disabled={!game && !held?.main} onclick={toGame}>{toGameLabel}</Button
				>
			{:else}
				<IconButton
					outlined
					icon="resume"
					label={toGameLabel}
					disabled={!game && !held?.main}
					onclick={toGame}
				/>
			{/if}
			{#if held?.main}<ChannelTools {held} call={held.main} />{/if}
		{/snippet}
	</ChatHead>
	{#if held?.main}
		<ChannelCallView {held} call={held.main} {wide} />
	{:else}
		<div class="out">
			{#if here.length}
				<ul {@attach moreGlow}>
					{#each here as { username, icon } (username)}
						<li>
							<span class="face"><PersonAvatar person={{ username, icon }} /></span>
							<span class="name">{username}</span>
						</li>
					{/each}
				</ul>
			{:else}<NoneState as="div" fill icon="sound" text={t('none.here')} />{/if}
			<div class="join">
				{#if !channelsTold.done}<p>{t('voice-channels.everyoneSees')}</p>{/if}
				<Button variant="accent" icon="sound" disabled={joined} onclick={join}
					>{t(joined ? 'voice.call.joining' : 'voice-channels.join')}</Button
				>
			</div>
		</div>
	{/if}
	{#if channelCall.camerasFull && joined}
		<p class="full" role="status">
			{t('voice-channels.camerasFull', { count: MAX_CHANNEL_CAMERAS })}
		</p>
	{/if}
</section>

<ConfirmDialog
	bind:open={telling}
	title={t('voice-channels.play')}
	description={t('voice-channels.playSeen')}
	onConfirm={start}
/>

<style>
	section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: auto minmax(0, 1fr) auto;
		min-block-size: 0;
	}
	.out {
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		min-block-size: 0;
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		align-content: safe center;
		justify-content: center;
		gap: var(--space-4);
		margin: 0;
		padding: var(--space-4);
		overflow-y: auto;
		list-style: none;
	}
	li {
		display: grid;
		justify-items: center;
		gap: var(--space-1);
		inline-size: 6rem;
	}
	.face {
		display: grid;
		inline-size: 3.5rem;
		block-size: 3.5rem;
		border-radius: 50%;
		background: var(--chat-bubble);
	}
	.name {
		max-inline-size: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.join {
		display: grid;
		justify-items: center;
		gap: var(--space-2);
		padding: var(--space-3) var(--page-gutter) var(--space-5);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
		text-align: center;
	}
	.full {
		padding: var(--space-2);
	}
</style>
