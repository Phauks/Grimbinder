<script lang="ts">
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import WaitingRows from './WaitingRows.svelte';

	/**
	 * The waiting room, first in the pane's Players on the device that runs the room, before a
	 * game and during one, while it is on.
	 */
	const { waiting } = roomHost();
</script>

{#if waiting.on}
	<div data-testid="waiting-section">
		<Collapsible
			title={t('room.waiting.title')}
			storageKey="players-waiting"
			pinned={false}
			count={waiting.people.length}
		>
			<WaitingRows />
			<div class="doors">
				<Button icon="room" data-testid="waiting-enter" onclick={() => waiting.enter(true)}
					>{t('room.waiting.enter')}</Button
				>
				<Button
					icon="players"
					disabled={!waiting.people.length}
					onclick={() => waiting.letEveryoneIn()}>{t('room.waiting.letAllIn')}</Button
				>
			</div>
		</Collapsible>
	</div>
{/if}

<style>
	.doors {
		display: grid;
		gap: var(--space-2);
		padding-block: var(--space-3) var(--space-2);
	}
</style>
