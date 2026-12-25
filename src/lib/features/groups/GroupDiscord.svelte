<script lang="ts">
	import { onMount } from 'svelte';
	import { DISCORD_BOT_OPEN } from '#lib/core/discord/open.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import { sayIfDiscordFailed } from './discord-failed.ts';
	import type {
		GroupDiscordChannels,
		GroupSummary
	} from '#lib/core/protocol/groups/groups-protocol.ts';
	import { groups } from './groups.svelte.ts';

	/**
	 * Where a group's games are posted on Discord (plan M179; Trevor picked it as mocked,
	 * 2026-12-24), under Polls on its page. The owner connects a server on Discord's own page, then
	 * chooses the channel and what is posted; members see where it goes. Not there at all on a site
	 * with no bot.
	 */
	let { group }: { group: GroupSummary } = $props();
	const link = $derived(group.discord);
	const settings = $derived(link?.settings);
	const shown = $derived(!!link || (link === null && (DISCORD_BOT_OPEN || account.admin)));

	let channels = $state.raw<GroupDiscordChannels['channels']>();
	let busy = $state(false);
	let confirmOpen = $state(false);

	onMount(sayIfDiscordFailed);

	// The server's channels, once for each time the bot is connected.
	const listFrom = $derived(settings?.mayChoose ? `${group.code} ${link?.server}` : undefined);
	$effect(() => {
		channels = undefined;
		if (!listFrom) return;
		let current = true;
		groups.discordChannels(listFrom.split(' ')[0]).then(
			(found) => {
				if (current) channels = found;
			},
			(e: unknown) => {
				if (current) toast(t('friends.failed'), e instanceof Error ? e.message : String(e));
			}
		);
		return () => {
			current = false;
		};
	});

	/** The channel in use stays listed, even once the bot can't post in it. */
	const options = $derived.by(() => {
		const listed = (channels ?? []).map(({ id, name }) => ({ value: id, label: nameOf(name) }));
		const id = settings?.channelId;
		if (!id || !link?.channel || listed.some(({ value }) => value === id)) return listed;
		return [{ value: id, label: nameOf(link.channel) }, ...listed];
	});
	const nameOf = (name: string) => t('discord.channelName', { name });

	const about = $derived.by(() => {
		if (!link) return '';
		if (settings?.problem) return t('discord.problem');
		const { server } = link;
		return settings?.mayChoose
			? t('discord.onServer', { server })
			: t('discord.otherOwner', { server });
	});

	async function change(task: () => Promise<void>): Promise<void> {
		busy = true;
		try {
			await task();
		} catch (e) {
			toast(t('friends.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}
	const connect = () => void change(() => groups.connectDiscord(group.code));
	const set = (choice: Parameters<typeof groups.setDiscord>[1]) =>
		void change(() => groups.setDiscord(group.code, choice));
</script>

{#if shown}
	<PageSection title={t('discord.section')}>
		{#snippet aside()}
			{#if link && settings}
				<Menu
					label={t('discord.section')}
					items={[
						{
							value: 'again',
							label: t('discord.reconnect'),
							disabled: busy,
							onSelect: connect
						},
						{
							value: 'disconnect',
							label: t('discord.disconnect'),
							disabled: busy,
							onSelect: () => (confirmOpen = true)
						}
					]}
				/>
			{:else if group.owner}
				<Button variant="quiet" icon="siteDiscord" disabled={busy} onclick={connect}
					>{t('discord.connect')}</Button
				>
			{/if}
		{/snippet}
		{#if link && settings}
			<div class="rows" data-testid="group-discord">
				<SettingRow label={t('discord.channel')} description={about}>
					{#snippet control(labelId)}
						<Select
							label={t('discord.channel')}
							hideLabel
							labelledBy={labelId}
							value={settings.channelId ?? undefined}
							{options}
							placeholder={t('discord.chooseChannel')}
							disabled={!settings.mayChoose || !channels}
							attention={settings.mayChoose && !settings.channelId}
							onChange={(channel) => set({ channel })}
						/>
					{/snippet}
				</SettingRow>
				<Toggle
					label={t('discord.postOpen')}
					checked={link.open}
					onChange={(open) => set({ open })}
				/>
				<Toggle
					label={t('discord.postScheduled')}
					checked={link.scheduled}
					onChange={(scheduled) => set({ scheduled })}
				/>
				<Toggle
					label={t('discord.postEvents')}
					checked={link.events}
					note={settings.eventsRefused ? t('discord.eventsRefused') : t('discord.postEvents.note')}
					onChange={(events) => set({ events })}
				/>
			</div>
		{:else if link?.channel && (link.open || link.scheduled || link.events)}
			<p data-testid="group-discord">
				{t('discord.postedTo', { channel: link.channel, server: link.server })}
			</p>
		{:else}
			<NoneState testid="group-discord-none" icon="siteDiscord" text={t('none.discord')} />
		{/if}
	</PageSection>
{/if}

<ConfirmDialog
	bind:open={confirmOpen}
	danger
	title={t('discord.confirmDisconnect')}
	description={t('discord.confirmDisconnect.text')}
	disabled={busy}
	onConfirm={() =>
		void change(async () => {
			await groups.disconnectDiscord(group.code);
			confirmOpen = false;
		})}
/>

<style>
	.rows {
		display: grid;
		gap: var(--space-2);
	}
	p {
		margin: 0;
	}
</style>
