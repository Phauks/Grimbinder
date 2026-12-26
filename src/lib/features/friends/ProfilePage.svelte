<script lang="ts">
	import { onMount } from 'svelte';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { nameFlags } from '#lib/core/profile/flags.ts';
	import { call } from '#lib/features/account/account-api.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import ProfileIcon from '#lib/features/account/ProfileIcon.svelte';
	import { inSampleFrame } from '#lib/features/room/host-storage.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import ProfileCard from '#lib/features/player/ProfileCard.svelte';
	import ProfileLinks from '#lib/features/player/ProfileLinks.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import FollowButton from '#lib/features/workshop/FollowButton.svelte';
	import MessageButton from '#lib/features/messages/MessageButton.svelte';
	import { flagsReported } from '#lib/ui/flags/flag-label.ts';
	import NameFlags from '#lib/ui/flags/NameFlags.svelte';
	import PlanMarkPill from '#lib/ui/seating/PlanMarkPill.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { fetchJson } from '#lib/ui/fetch.ts';
	import AddFriendDialog from './AddFriendDialog.svelte';
	import FriendConfirm, { type Asked } from './FriendConfirm.svelte';
	import {
		profileApi,
		type ProfileResponse
	} from '#lib/core/protocol/friends/friend-scripts-protocol.ts';
	import ProfileItems from './ProfileItems.svelte';
	import ProfileRating from './ProfileRating.svelte';
	import { friends } from './friends.svelte.ts';

	/**
	 * Someone's profile (plan F10): their username, profile icon and what they publish by game,
	 * and how many games they've played (F11), which anyone can open without signing in (Trevor, 2026-10-30: "instead of having to
	 * login, they can just point at their profile"). Signed in, Add friend asks them. Their picture,
	 * laurel and words show to their friends, and to everyone once they say so (2026-12-22).
	 */
	let { username }: { username: string } = $props();

	let profile = $state.raw<ProfileResponse | undefined>();
	/** Why the profile can't be shown; empty while it loads or once it has. */
	let problem = $state('');
	let adding = $state(false);
	let asked = $state<Asked | undefined>();
	let asking = $state(false);

	onMount(() => {
		void friends.load();
		void (async () => {
			try {
				// A made-up friend's name may be somebody's own.
				if (inSampleFrame()) {
					profile = await call<ProfileResponse>(profileApi(username));
					return;
				}
				const { response, body } = await fetchJson(profileApi(username), {
					credentials: 'omit'
				});
				if (response.ok) profile = body as ProfileResponse;
				else if (response.status === 404) problem = t('friends.refused.not-found');
				else if (response.status === 429) problem = t('friends.profile.tooMany');
				else problem = t('account.api.httpStatus', { status: response.status });
			} catch {
				problem = t(navigator.onLine === false ? 'account.api.offline' : 'account.api.unreachable');
			}
		})();
	});

	const key = $derived((profile?.username ?? username).toLowerCase());
	const own = $derived(account.user?.username?.toLowerCase() === key);
	const known = $derived(
		friends.data &&
			[...friends.data.friends, ...friends.data.outgoing].some(
				(other) => other.username?.toLowerCase() === key
			)
	);
	/** The account behind the profile, when it is a friend's. */
	const friend = $derived(
		friends.data?.friends.find((other) => other.username?.toLowerCase() === key)
	);
	/** Their picture and words: a friend's always, anyone else's once they open their page. */
	const look = $derived((friend && friends.look(friend.id)) ?? profile?.look);
	/**
	 * Until both answers are in, so nothing moves once it shows. A friends list that can't load
	 * doesn't hold the page up.
	 */
	const loading = $derived(
		!profile || (account.status === 'signed-in' && !friends.data && !friends.error)
	);
	/** The account behind the profile, while this one blocks it. */
	const blocked = $derived(
		friends.data?.blocked.find((other) => other.username?.toLowerCase() === key)
	);

	async function unblock(id: string): Promise<void> {
		try {
			await friends.act('unblock', id);
		} catch (e) {
			toast(t('friends.failed'), e instanceof Error ? e.message : String(e));
		}
	}
</script>

<Page
	title={profile?.username ?? username}
	more={[
		{
			value: 'block',
			label: t(blocked ? 'friends.unblock' : 'friends.block'),
			disabled: !friends.data || !profile || own,
			onSelect: () => {
				if (blocked) return void unblock(blocked.id);
				asked = { action: 'block', other: { username: profile?.username ?? username } };
				asking = true;
			}
		},
		// A username or script that breaks the Terms (Trevor, 2026-12-22).
		{
			value: 'report',
			label: t('reports.content'),
			disabled: !profile || own,
			onSelect: () =>
				reportDialog.show({
					kind: 'removal',
					title: t('reports.about.profile', { name: profile?.username ?? username }),
					about: { kind: 'account', id: profile?.username ?? username },
					// An admin can't see links and flags that only friends do, so the ones on screen go along.
					...(look?.links?.length || look?.flags
						? {
								details: [
									...(look.links?.length
										? [t('reports.about.links', { links: look.links.join('\n') })]
										: []),
									...flagsReported(look.flags)
								].join('\n')
							}
						: {})
				})
		}
	]}
>
	<!-- Always there, so the page doesn't move when the count arrives (plan F11). -->
	{#snippet subtitle()}<span data-testid="profile-games"
			>{#if !loading && nameFlags(look?.flags).length}<span class="flags"
					><NameFlags flags={look?.flags} /></span
				>{/if}{#if !loading && look?.mark}<span class="flags"
					><PlanMarkPill mark={look.mark} /></span
				>{/if}{[
				loading ? undefined : look?.pronouns,
				profile?.games === undefined
					? undefined
					: t('friends.profile.games', { games: profile.games })
			]
				.filter(Boolean)
				.join(' · ') || '\u00a0'}</span
		>{/snippet}
	{#snippet lead()}<span class="icon"><ProfileIcon icon={profile?.icon} /></span>{/snippet}
	{#snippet actions()}
		{#if account.status === 'signed-in'}
			<!-- Kept in place, disabled, for yourself and friends, so nothing moves once they load. -->
			<IconButton
				icon="add"
				label={t('friends.add')}
				disabled={!profile || own || known !== false}
				onclick={() => (adding = true)}
			/>
			<MessageButton to={friend?.id} name={profile?.username ?? username} />
		{/if}
	{/snippet}
	{#snippet toolbar()}
		<FollowButton username={profile?.username} {own} />
	{/snippet}
	<ErrorBoundary area="friends">
		<div class="columns" class:look>
			{#if look && !loading}
				<div data-testid="profile-look">
					<ProfileCard
						name={(profile?.username ?? username) as PlayerName}
						avatar={look.avatar ?? 'initials'}
						picture={look.picture}
						frame={look.frame}
						flags={look.flags}
						mark={look.mark}
						words={look}
					>
						{#snippet links()}{#if look.links?.length}<ProfileLinks
									links={look.links}
								/>{/if}{/snippet}
					</ProfileCard>
				</div>
			{/if}
			<!-- One column of the two, whatever it shows. -->
			<div>
				{#if profile && !loading}
					{#if profile.rating}<ProfileRating rating={profile.rating} />{/if}
					<ProfileItems
						username={profile.username}
						scripts={profile.scripts}
						{own}
						quiet={!!profile.rating}
					/>
				{:else}
					<p class="muted" role="status">{problem || t('friends.loading')}</p>
				{/if}
			</div>
		</div>
	</ErrorBoundary>
</Page>

<AddFriendDialog bind:open={adding} initial={profile?.username ?? username} />
<FriendConfirm {asked} bind:open={asking} />

<style>
	.columns {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
		align-items: start;
	}
	/* Who they are beside what they publish, once the window has room for both. */
	@media (min-width: 64rem) {
		.columns.look {
			grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
		}
	}
	.icon {
		display: inline-grid;
		width: 1.2em;
		height: 1.2em;
		vertical-align: middle;
	}
	.flags {
		margin-inline-end: 0.6em;
		--flag-size: 1em;
	}
	.muted {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
