<script lang="ts">
	import { frameById, hasDrawnShape } from '#lib/core/frames/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import FrameDrawing from '#lib/ui/seating/FrameDrawing.svelte';

	/**
	 * A player's reported picture, in their chat with the Storyteller (Trevor, 2026-10-27:
	 * "notifications from players about bad images also goes" with the messages; 2026-12-17: chat
	 * takes over messaging). Judged here: let it stand, or take that player's picture away until
	 * the next game. It goes once judged. A reported laurel, one with a shape someone drew, is the
	 * same (plan M245).
	 */
	interface Props {
		/** Whose it is. */
		name: string;
		/** What was reported: a picture's hash, or a laurel's code. */
		reported: string;
		/** The picture, when the room is open. */
		src: string | undefined;
		/** How many phones reported it. */
		count: number;
		onJudge: (allow: boolean) => void;
	}
	let { name, reported, src, count, onJudge }: Props = $props();

	const laurel = $derived(hasDrawnShape(reported) ? frameById(reported) : undefined);
</script>

<li class="report" data-testid="chat-report">
	<p class="title">
		<Icon name="report" />{laurel ? t('room.inbox.laurel') : t('room.inbox.picture')}
	</p>
	{#if laurel}<div class="laurel" role="img" aria-label={t('room.laurelReport.laurel', { name })}>
			<FrameDrawing frame={laurel} />
		</div>
	{:else if src}<img class="picture" {src} alt={t('room.pictureReport.picture', { name })} />{/if}
	<p class="count">
		{laurel ? t('room.inbox.laurelReported', { count }) : t('room.inbox.reported', { count })}
	</p>
	<div class="actions">
		<Button onclick={() => onJudge(true)}>{t('room.pictureReport.allow')}</Button>
		<DeleteButton
			label={laurel
				? t('room.laurelReport.removeNamed', { name })
				: t('room.pictureReport.removeNamed', { name })}
			onclick={() => onJudge(false)}
		/>
	</div>
</li>

<style>
	.report {
		display: grid;
		justify-items: center;
		gap: var(--space-2);
		margin: var(--space-2) auto;
		padding: var(--space-3);
		max-inline-size: min(100%, 22rem);
		border: 1px solid var(--accent);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		text-align: center;
	}
	.title {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		margin: 0;
		font-weight: 600;
		color: var(--accent);
	}
	.picture,
	.laurel {
		inline-size: calc(var(--u) * 24);
		aspect-ratio: 1;
		object-fit: cover;
		border-radius: var(--radius-md);
	}
	.count {
		margin: 0;
		color: var(--on-surface-muted);
	}
	.actions {
		display: flex;
		gap: var(--space-2);
	}
</style>
