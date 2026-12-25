<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { DISCORD_BOT_OPEN } from '#lib/core/discord/open.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import SignInSheet from '#lib/features/account/SignInSheet.svelte';
	import GroupFormDialog from '#lib/features/groups/GroupFormDialog.svelte';
	import { groups } from '#lib/features/groups/groups.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import FactList, { type Fact } from '#lib/ui/layout/FactList.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SamplePosts from './SamplePosts.svelte';

	/**
	 * Where people get the Discord bot (plan M179; Trevor, 2026-12-24: "We will have to build a
	 * page to enable people to grab it"): what it does, and Add to Discord for one of the groups
	 * they own. Everything after that is on the group's own page.
	 */
	const mine = $derived((groups.data ?? []).filter((group) => group.owner));
	let chosen = $state<string>();
	const group = $derived(mine.find(({ code }) => code === chosen) ?? mine[0]);

	let busy = $state(false);
	let naming = $state(false);
	let signingIn = $state(false);
	/** What they were about to do when asked to sign in. */
	let next = $state<'add' | 'new'>('add');

	onMount(() => void groups.load());

	const does = $derived<Fact[]>([
		{ icon: 'join', name: t('discord.does.open'), text: t('discord.does.open.text') },
		{ icon: 'timer', name: t('discord.does.scheduled'), text: t('discord.does.scheduled.text') },
		{ icon: 'calendarAdd', name: t('discord.does.events'), text: t('discord.does.events.text') },
		{ icon: 'search', name: t('discord.does.command'), text: t('discord.does.command.text') },
		{ icon: 'settings', name: t('discord.does.choose'), text: t('discord.does.choose.text') },
		{ icon: 'callRemove', name: t('discord.does.calls'), text: t('discord.does.calls.text') }
	]);
	const sees = $derived<Fact[]>([
		{ icon: 'messages', name: t('discord.sees.messages'), text: t('discord.sees.messages.text') },
		{ icon: 'join', name: t('discord.sees.join'), text: t('discord.sees.join.text') },
		{ icon: 'players', name: t('discord.sees.going'), text: t('discord.sees.going.text') }
	]);
	const signedIn = $derived(account.status === 'signed-in');

	function askToSignIn(what: typeof next): void {
		next = what;
		signingIn = true;
	}

	async function add(): Promise<void> {
		if (!signedIn) return askToSignIn('add');
		if (!group) return;
		if (group.discord) return goto(resolve('/groups/[code]', { code: group.code }));
		busy = true;
		try {
			await groups.connectDiscord(group.code);
		} catch (e) {
			toast(t('friends.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}

	function newGroup(): void {
		if (signedIn) naming = true;
		else askToSignIn('new');
	}
</script>

<Page title={t('discord.title')}>
	{#if DISCORD_BOT_OPEN || account.admin}
		<div class="front">
			<div class="intro">
				<p class="lead">{t('discord.lead')}</p>
				<Select
					label={t('discord.group')}
					value={group?.code}
					options={mine.map(({ code, name }) => ({ value: code, label: name }))}
					placeholder={t('discord.noGroups')}
					disabled={!mine.length}
					onChange={(code) => (chosen = code)}
				/>
				<div class="row">
					<Button
						variant="accent"
						icon="siteDiscord"
						disabled={busy || (signedIn && group?.discord === undefined)}
						onclick={() => void add()}
						>{group?.discord ? t('discord.openGroup') : t('discord.add')}</Button
					>
					<Button icon="groups" onclick={newGroup}>{t('groups.new')}</Button>
				</div>
			</div>
			<SamplePosts />
		</div>
		<Panel>
			<PageSection title={t('discord.does')} card><FactList facts={does} /></PageSection>
			{#snippet second()}
				<PageSection title={t('discord.setUp')} card>
					<ol>
						<li>{t('discord.setUp.choose')}</li>
						<li>{t('discord.setUp.server')}</li>
						<li>{t('discord.setUp.channel')}</li>
					</ol>
				</PageSection>
				<PageSection title={t('discord.sees')} card><FactList facts={sees} /></PageSection>
			{/snippet}
		</Panel>
	{:else}
		<p class="muted">{t('discord.notOpen')}</p>
	{/if}
</Page>

<GroupFormDialog bind:open={naming} mode="new" ondone={(code) => (chosen = code)} />
<SignInSheet
	bind:open={signingIn}
	reason={t('discord.signIn')}
	onSignedIn={() => {
		if (next === 'new') naming = true;
	}}
/>

<style>
	.front {
		display: grid;
		gap: calc(2 * var(--u));
		padding-block: var(--space-3) var(--space-4);
	}
	.intro {
		display: grid;
		align-content: center;
		gap: var(--space-4);
		max-width: 30rem;
	}
	p {
		margin: 0;
	}
	.lead {
		max-width: 24ch;
		font-size: 1.6rem;
		line-height: calc(1.3 * var(--line-spacing));
	}
	.muted {
		color: var(--on-surface-muted);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}
	ol {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding-inline-start: 1.4em;
	}
	@media (min-width: 60rem) {
		.front {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			align-items: center;
			gap: calc(4 * var(--u));
		}
	}
</style>
