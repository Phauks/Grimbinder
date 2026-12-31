<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { MAX_PRONOUNS, parsePronouns, PRONOUN_SUGGESTIONS } from '#lib/core/profile/index.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { joinedRoom } from '#lib/features/room/joined-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { stoppedWords } from '#lib/features/words/stopped-words.svelte.ts';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import { playerSettings } from './player-settings.svelte.ts';

	/**
	 * The player's pronouns in their Profile (Trevor, 2026-12-22: "Also users to set pronouns"),
	 * edited like their tag-line: always optional, in their own words, with the usual ones a tap
	 * away. Who sees them is said beside the field, and showing them past a game is off until
	 * they turn it on.
	 */
	let open = $state(false);
	let text = $state('');
	let share = $state(false);
	const saved = $derived(playerSettings.current.pronouns ?? '');
	const shared = $derived(playerSettings.current.sharePronouns);

	$effect(() => {
		if (!open) return;
		text = saved;
		share = shared;
	});

	function save(event: SubmitEvent) {
		event.preventDefault();
		if (!stoppedWords.allow(text)) return;
		playerSettings.update({ pronouns: parsePronouns(text), sharePronouns: share });
		// A room this phone is in hears it now, whatever screen this is on.
		void joinedRoom.player?.sendLook();
		open = false;
	}
</script>

<SettingRow label={t('player.pronouns')}>
	{#snippet control(labelId)}
		<span class="value">
			<span class="text" data-testid="pronouns-text"
				>{#if saved}{saved}{:else}<NoneState inline />{/if}</span
			>
			<IconButton
				icon="edit"
				label={t('player.pronouns.edit')}
				aria-haspopup="dialog"
				aria-describedby={labelId}
				onclick={() => (open = true)}
			/>
		</span>
	{/snippet}
</SettingRow>

<Dialog bind:open title={t('player.pronouns')}>
	<form onsubmit={save}>
		<div class="chips">
			{#each PRONOUN_SUGGESTIONS as suggestion (suggestion)}
				<Chip pressed={text.trim() === suggestion} onclick={() => (text = suggestion)}
					>{suggestion}</Chip
				>
			{/each}
		</div>
		<TextField label={t('player.pronouns.own')} bind:value={text} maxlength={MAX_PRONOUNS} />
		<p>{t('player.pronouns.who')}</p>
		<SettingToggle
			label={t('player.pronouns.share')}
			checked={share}
			onChange={async (on) => {
				if (await ensureSignedIn(t('player.signInToShare'))) share = on;
			}}
		/>
		<ModalActions
			onCancel={() => (open = false)}
			submit
			disabled={(parsePronouns(text) ?? '') === saved && share === shared}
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
	/* Long text ends in "…" rather than growing the row. */
	.text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
</style>
