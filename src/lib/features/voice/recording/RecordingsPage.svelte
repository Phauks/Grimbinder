<script lang="ts">
	import type { KeptRecording } from '#lib/core/record/kept.ts';
	import { daysLeft, PRO_RECORDING_BYTES, storageUsed } from '#lib/core/record/playback.ts';
	import type { RecordingListing } from '#lib/core/record/recording.ts';
	import { formatBytes } from '#lib/i18n/bytes.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { deleteMine, keptRecordings, listRecording } from '../recordings.ts';

	/**
	 * The recordings this device can play back (Pro, test builds only; mockup storage-*.png in
	 * online-play/recording/pro-mockups): each game's row opens its player, and its bin takes
	 * this person's own voice and camera out of it. The owner's share of their 15 GB is above.
	 */
	const kept = keptRecordings();
	/** Each recording's listing once read: `null` when it is gone or can't be read. */
	let listings = $state<Record<string, RecordingListing | null>>({});
	$effect(() => {
		for (const recording of kept)
			void listRecording(recording).then((listing) => {
				listings[recording.id] = listing ?? null;
			});
	});

	const used = $derived(storageUsed(Object.values(listings).map((l) => l ?? undefined)));
	const now = Date.now();
	const day = (at: number) =>
		intl.date(at, {
			weekday: 'short',
			day: 'numeric',
			month: 'short',
			hour: 'numeric',
			minute: '2-digit'
		});

	function facts(recording: KeptRecording): string {
		const listing = listings[recording.id];
		if (listing === undefined) return t('voice.recordings.loading');
		if (listing === null) return t('voice.recordings.gone');
		const count = listing.lines.length;
		return [
			t('voice.recordings.left', { count: daysLeft(listing.startedAt, now) }),
			t('voice.recordings.lines', { count }),
			listing.owner && listing.bytes !== undefined ? formatBytes(listing.bytes) : ''
		]
			.filter(Boolean)
			.join(' · ');
	}

	let deleting = $state<KeptRecording | undefined>();
	async function deleteFrom(recording: KeptRecording): Promise<void> {
		const count = await deleteMine(recording);
		if (count === undefined) return toast(t('voice.recordings.deleteFailed'));
		toast(t('voice.recordings.deleted', { count }));
		listings[recording.id] = (await listRecording(recording)) ?? null;
	}
</script>

<Page title={t('voice.recordings.title')}>
	<p class="storage" data-testid="recordings-storage">
		<span class="bar" style:--used={`${Math.min(100, (used / PRO_RECORDING_BYTES) * 100)}%`}></span>
		{t('voice.recordings.storage', {
			used: formatBytes(used),
			limit: formatBytes(PRO_RECORDING_BYTES)
		})}
	</p>
	<ul class="rows" data-testid="recordings">
		{#each kept as recording (recording.id)}
			<ItemRow
				icon="recording"
				name={t('voice.recordings.game', {
					date: day(listings[recording.id]?.startedAt ?? recording.at)
				})}
				line={facts(recording)}
				href={`/recordings/${recording.id}`}
			>
				{#snippet end()}
					<DeleteButton
						label={t('voice.recordings.deleteMine')}
						disabled={!listings[recording.id]}
						onclick={() => (deleting = recording)}
					/>
				{/snippet}
			</ItemRow>
		{:else}
			<NoneState as="li" />
		{/each}
	</ul>
</Page>

<ConfirmDialog
	open={!!deleting}
	title={t('voice.recordings.deleteTitle')}
	description={t('voice.recordings.deleteBody')}
	danger
	onConfirm={() => {
		if (deleting) void deleteFrom(deleting);
		deleting = undefined;
	}}
	onCancel={() => (deleting = undefined)}
/>

<style>
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
	.storage {
		display: grid;
		gap: var(--space-2);
		margin: 0 0 var(--space-4);
		color: var(--on-surface-muted);
	}
	.bar {
		block-size: calc(var(--u) * 1);
		border-radius: var(--radius-full);
		background: linear-gradient(
			to right,
			var(--accent) var(--used),
			color-mix(in srgb, var(--on-surface-muted) 30%, transparent) var(--used)
		);
	}
</style>
