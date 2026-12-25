<script lang="ts">
	import { AGES } from '#lib/core/ages.ts';
	import { RATING_NEEDS, type RatingProgress } from '#lib/core/feedback/index.ts';
	import { accountApi } from '#lib/features/account/account-api.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import { playerSettings } from './player-settings.svelte.ts';

	/**
	 * Whether anyone sees this person's rating as a Storyteller (Trevor, 2026-12-23, option A),
	 * off until they turn it on, with how many ratings they have so far.
	 */
	let progress = $state.raw<RatingProgress>();
	const signedIn = $derived(account.status === 'signed-in');
	$effect(() => {
		if (!signedIn) return;
		accountApi.ratingProgress().then(
			(so) => (progress = so),
			() => {}
		);
	});
	const count = $derived(progress?.ratings ?? 0);

	async function change(on: boolean): Promise<void> {
		if (!(await ensureSignedIn(t('player.signInToShare')))) return;
		if (on && !(await ensureAdult('storyteller-rating'))) return;
		playerSettings.update({ shareRating: on });
	}
</script>

<SettingToggle
	label={t('player.shareRating')}
	description={`${t('player.shareRating.who', { age: AGES['storyteller-rating'], ...RATING_NEEDS })} ${t('player.shareRating.soFar', { count })}`}
	checked={playerSettings.current.shareRating && account.user?.adult === true}
	testid="share-rating"
	onChange={(on) => void change(on)}
/>
