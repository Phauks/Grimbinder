<script lang="ts">
	import { resolve } from '$app/paths';
	import { ADULT_AGE, type AdultFeature } from '#lib/core/ages.ts';
	import type { MessageKey } from '#lib/i18n/catalog.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { account } from './account.svelte.ts';
	import { adultCheck } from './adult-check.svelte.ts';

	const WHY = {
		'public-games': 'account.adult.publicGames',
		'storyteller-rating': 'account.adult.storytellerRating',
		'profile-links': 'account.adult.profileLinks',
		'profile-flags': 'account.adult.profileFlags',
		'credits-picture': 'account.adult.creditsPicture',
		recording: 'account.adult.recording',
		streaming: 'account.adult.streaming',
		'call-host': 'account.adult.callHost',
		'channel-camera': 'account.adult.channelCamera',
		forum: 'account.adult.forum',
		'public-rulings': 'account.adult.publicRulings',
		moderator: 'account.adult.moderator',
		helper: 'account.adult.helper',
		pro: 'account.adult.pro',
		code: 'account.adult.code'
	} as const satisfies Record<AdultFeature, MessageKey>;

	let adult = $state(false);
	/** What it was last asked for, kept while the dialog closes so its words stay. */
	let feature = $state.raw<AdultFeature>('public-games');

	// Each question starts unticked: saying so is always the person's own tap.
	$effect.pre(() => {
		if (!adultCheck.asking) return;
		feature = adultCheck.asking;
		adult = false;
	});

	let { open = $bindable(false) }: { open?: boolean } = $props();
</script>

<!-- Asked once, before the first thing here for adults (AdultDialog). -->
<ConfirmDialog
	bind:open
	title={t('account.adult.title', { age: ADULT_AGE })}
	disabled={!adult}
	onConfirm={() => adultCheck.answer(true)}
>
	<p>
		{t(WHY[feature])}
		{t(account.user ? 'account.adult.accountKeeps' : 'account.adult.deviceKeeps')}
		<a href={resolve('/age-requirements')} target="_blank" rel="noopener">{t('shell.ages')}</a>
	</p>
	<Toggle
		label={t('account.adult.confirm', { age: ADULT_AGE })}
		checked={adult}
		onChange={(on) => (adult = on)}
	/>
</ConfirmDialog>
