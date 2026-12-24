<script lang="ts">
	import { account } from '#lib/features/account/account.svelte.ts';
	import SignInSheet from '#lib/features/account/SignInSheet.svelte';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { fetchFollowing, setFollowing } from './workshop-api.ts';

	/**
	 * Follows a creator (M172, Trevor, 2026-12-23): what they publish shows in Updates. Kept in
	 * place, disabled, until it is known whether you do, and on your own profile.
	 */
	let { username, own }: { username: string | undefined; own: boolean } = $props();

	/** Unset until it is known. */
	let following = $state<boolean | undefined>();
	let busy = $state(false);
	let signIn = $state(false);

	const signedIn = $derived(account.status === 'signed-in');
	const ready = $derived(signedIn ? following !== undefined : account.status === 'signed-out');

	$effect(() => {
		const name = username;
		following = undefined;
		if (!name || !signedIn || own) return;
		let current = true;
		// Offline, or a server that can't say: left disabled, as nothing could be changed either.
		fetchFollowing(name).then(
			(on) => {
				if (current) following = on;
			},
			() => {}
		);
		return () => {
			current = false;
		};
	});

	async function change(on: boolean) {
		if (!username || busy) return;
		busy = true;
		try {
			following = await setFollowing(username, on);
		} catch (e) {
			toast(t('workshop.follow.failed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}
</script>

<Button
	icon={following ? 'check' : 'follow'}
	aria-pressed={following === true}
	disabled={!username || own || busy || !ready}
	onclick={() => {
		if (signedIn) void change(!following);
		else signIn = true;
	}}
>
	{t(following ? 'workshop.follow.on' : 'workshop.follow.start')}
</Button>

<SignInSheet
	bind:open={signIn}
	reason={t('workshop.follow.signIn')}
	onSignedIn={() => void change(true)}
/>
