<script lang="ts">
	import { linkFacts, MAX_LINKS, type ProfileLink } from '#lib/core/profile/links.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { stoppedWords } from '#lib/features/words/stopped-words.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import { linkIcon, linkName } from './link-icon.ts';
	import LinksField from './LinksField.svelte';
	import { playerSettings } from './player-settings.svelte.ts';

	/**
	 * The player's pages on other sites in their Profile (Trevor, 2026-12-23), one row whatever
	 * they hold, and a dialog that adds and removes them. They paste an address and never name
	 * it: the site's name comes from the address. Links are only shown outside games, so they
	 * need an account.
	 */
	let open = $state(false);
	let links = $state.raw<readonly ProfileLink[]>([]);
	let typed = $state('');
	let field = $state<LinksField>();
	const saved = $derived(playerSettings.current.links ?? []);
	const full = $derived(links.length >= MAX_LINKS);
	const changed = $derived(links.length !== saved.length || links.some((l, i) => l !== saved[i]));

	function begin() {
		links = saved;
		typed = '';
		open = true;
	}

	function save(event: SubmitEvent) {
		event.preventDefault();
		if (!field?.settle()) return;
		if (!links.every((link) => stoppedWords.allow(link))) return;
		playerSettings.update({ links: links.length ? [...links] : undefined });
		open = false;
		// The page is open to everyone already: links need 18 or over for that (core/ages.ts), and
		// stay with friends without it.
		if (links.length && playerSettings.current.publicProfile) void ensureAdult('profile-links');
	}
</script>

<SettingRow label={t('player.links')}>
	{#snippet control(labelId)}
		<span class="value">
			<span class="marks" data-testid="links-marks"
				>{#each saved as link (link)}{@const facts = linkFacts(link)}<Icon
						name={linkIcon(facts)}
						label={linkName(facts)}
					/>{:else}<NoneState inline />{/each}</span
			>
			<IconButton
				icon="edit"
				label={t('player.links.edit')}
				aria-haspopup="dialog"
				aria-describedby={labelId}
				onclick={async () => {
					if (await ensureSignedIn(t('player.signInToShare'))) begin();
				}}
			/>
		</span>
	{/snippet}
</SettingRow>

<Dialog bind:open title={t('player.links')}>
	<form onsubmit={save} data-testid="links-form">
		<LinksField
			bind:this={field}
			bind:links
			bind:typed
			note={t('player.links.who', { max: MAX_LINKS })}
		/>
		<ModalActions
			onCancel={() => (open = false)}
			submit
			disabled={!changed && (full || !typed.trim())}
			confirmLabel={t('common.save')}
		/>
	</form>
</Dialog>

<style>
	form {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}
	.value {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-2);
		min-width: 0;
	}
	.marks {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}
	.marks :global(.icon) {
		font-size: 1.35em;
	}
</style>
