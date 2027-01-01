<script lang="ts">
	import { gameTeamTone } from '#lib/features/reference/game-words.svelte.ts';
	import type { Alignment } from '#lib/core/data/types.ts';
	import { DEFAULT_SHARE_CHOICES, type ShareChoices } from '#lib/core/engine/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import ShareChoicesFields from '#lib/features/room/ShareChoicesFields.svelte';

	/**
	 * Game over, in the day timer's place once the game has ended (Trevor, 2026-11-15, option B:
	 * "you could have B replace the timer?"), clear of the script's logo in the seat ring. The
	 * pill says who won and opens what is about this game: Share grim, Export game and Player
	 * feedback. Reopen game and New game stay only in ⋯ ("perhaps we don't include them here,
	 * and only in the ...?"). Share grim asks what goes with the grimoire, a switch each; once
	 * shared it reads Shared grim, whose switches change what the phones have at once, with one to
	 * stop sharing (Trevor, 2026-11-16, option B: "allow for letting more or less").
	 */
	interface Props {
		winner?: Alignment;
		/** "Good won", "Vampires won" or "Winner not recorded". */
		text: string;
		/** A spectator's board or the final grimoire on a phone: the pill is only a label. */
		watching: boolean;
		onExport: () => void;
		onFeedback?: () => void;
		/** How many players have sent feedback, on the pill's corner (Trevor, 2026-12-23). */
		answers?: number;
		/** Only while the room is connected. */
		shareGrim?: {
			/** What went with the grimoire, while the phones have it. */
			shared?: ShareChoices;
			share: (choices: ShareChoices) => void;
			stop: () => void;
		};
	}

	let { winner, text, watching, onExport, onFeedback, answers = 0, shareGrim }: Props = $props();

	const tone = $derived(gameTeamTone(winner));
	let shareOpen = $state(false);
	let liveOpen = $state(false);
	/** The grimoire's characters and reminders always go; the rest is the Storyteller's call. */
	let choices = $state.raw<ShareChoices>(DEFAULT_SHARE_CHOICES);

	const items = $derived([
		...(shareGrim
			? [
					{
						value: 'share-grim',
						label: t(shareGrim.shared ? 'room.shareGrim.shared' : 'room.shareGrim.button'),
						icon: 'shareGrim' as const,
						onSelect: () => {
							choices = shareGrim.shared ?? DEFAULT_SHARE_CHOICES;
							if (shareGrim.shared) liveOpen = true;
							else shareOpen = true;
						}
					}
				]
			: []),
		{
			value: 'export',
			label: 'Export game',
			icon: 'download' as const,
			onSelect: onExport
		},
		...(onFeedback
			? [
					{
						value: 'feedback',
						label: t('room.feedback.view'),
						count: answers,
						icon: 'feedback' as const,
						onSelect: onFeedback
					}
				]
			: [])
	]);
</script>

{#snippet face()}
	<!-- On a phone only "Good won" shows, so the pill clears the first seat; the words stay. -->
	<span class="prefix">{`${t('room.gameOver')}: `}</span>{text}
{/snippet}

{#if watching}
	<span
		class="game-over-pill"
		role="status"
		data-frame="key"
		data-testid="game-over"
		data-team={tone}>{@render face()}</span
	>
{:else}
	<Menu
		label={`${t('room.gameOver')}: ${text}${answers ? `, ${t('room.feedback.viewCount', { count: answers })}` : ''}`}
		{items}
		triggerAttrs={{
			'data-testid': 'game-over',
			'data-team': tone,
			'data-frame': 'key',
			class: 'game-over-pill'
		}}
	>
		{#snippet trigger()}{@render face()}<Icon name="expand" />{#if answers}<span
					class="answers"
					data-testid="feedback-count"><CountBadge count={answers} /></span
				>{/if}{/snippet}
	</Menu>
{/if}

<ConfirmDialog
	bind:open={shareOpen}
	title={t('room.shareGrim.title')}
	onConfirm={() => shareGrim?.share(choices)}
>
	<p class="dialog-text">{t('room.shareGrim.body')}</p>
	<ShareChoicesFields bind:choices />
</ConfirmDialog>

<Dialog bind:open={liveOpen} title={t('room.shareGrim.shared')}>
	<div data-testid="shared-grim">
		<SettingToggle
			label={t('room.shareGrim.withRoom')}
			description={t('room.shareGrim.withRoomHint')}
			checked={!!shareGrim?.shared}
			disabled={!shareGrim}
			onChange={(on) => (on ? shareGrim?.share(choices) : shareGrim?.stop())}
		/>
		<p class="dialog-text">{t('room.shareGrim.live')}</p>
		<ShareChoicesFields
			bind:choices={
				() => choices,
				(next) => {
					choices = next;
					if (shareGrim?.shared) shareGrim.share(next);
				}
			}
		/>
	</div>
</Dialog>

<style>
	/* On the pill's corner, so the pill keeps its width as answers come in. */
	.answers {
		position: absolute;
		top: calc(-1 * var(--space-2));
		right: calc(-1 * var(--space-1));
	}
	.dialog-text {
		margin: 0;
	}
	/* The board's old Game over label, now the menu's button, in the winning team's colour;
	   repeated class to win over a menu button's own look, padding and open colour. */
	:global(.game-over-pill.game-over-pill.game-over-pill) {
		position: relative;
		overflow: visible;
		display: flex;
		align-items: center;
		box-sizing: border-box;
		min-height: var(--tap-target);
		border-radius: var(--radius-full);
		gap: var(--space-1);
		max-width: 100%;
		padding: 0 var(--space-3);
		border: 1px solid var(--border);
		background: var(--surface-raised);
		color: var(--on-surface);
		font-family: var(--font-heading);
		font-size: 0.9rem;
		white-space: nowrap;
	}
	:global(.game-over-pill.game-over-pill.game-over-pill[data-team='good']) {
		background: var(--good);
		forced-color-adjust: none;
		color: var(--on-good);
	}
	:global(.game-over-pill.game-over-pill.game-over-pill[data-team='evil']) {
		background: var(--evil);
		forced-color-adjust: none;
		color: var(--on-evil);
	}
	:global(.game-over-pill.game-over-pill.game-over-pill[data-team^='team-']) {
		background: var(--team);
		forced-color-adjust: none;
		color: var(--on-team);
	}
	/* With its words it is one of the buttons on the leather, and says who won; on a phone, over
	   the board, the winning team's colour helps. */
	@media (min-width: 40.01rem) {
		:global(.game-over-pill.game-over-pill.game-over-pill[data-frame][data-team]) {
			background: var(--surface);
			color: var(--on-surface);
		}
	}
	@media (max-width: 40rem) {
		.prefix {
			display: none;
		}
	}
</style>
