<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { profileDialog } from './profile-dialog.svelte.ts';
	import ProfileView from './ProfileView.svelte';

	/**
	 * The Profile over a game (Trevor, 2026-11-15, option E), opened from Settings' header so a
	 * player changes their look or name without leaving the board. Everywhere else the Profile
	 * is its own page (2026-12-18, A); both show the one ProfileView.
	 */
</script>

<Dialog bind:open={profileDialog.open} title={t('player.profile')} size="wide">
	<ProfileView surface="dialog" />
</Dialog>
