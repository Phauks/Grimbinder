<script lang="ts">
	import type { KeptKeys } from '#lib/core/record/kept.ts';
	import { daysLeft, PRO_RECORDING_BYTES, storageUsed } from '#lib/core/record/playback.ts';
	import type { RecordingListing } from '#lib/core/record/recording.ts';
	import { formatBytes } from '#lib/i18n/bytes.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import {
		deleteMine,
		deleteRecording,
		keptKeys,
		listRecording,
		recordingsHere,
		SIGNED_IN
	} from '../recordings.ts';
	import { downloadRecording } from './recording-download.ts';

	/**
	 * The recordings this device can play back (Pro, test builds only; mockup storage-*.png in
	 * online-play/recording/pro-mockups): each game's row opens its player, and its bin takes
	 * this person's own voice and camera out of it. The owner's share of their 15 GB is above;
	 * the owner sees their recordings on any device they are signed in on, and once the game has
	 * ended their bin deletes the whole recording, for everyone.
	 */
	let kept = $state(keptKeys());
	// Then the ones a signed-in Pro member owns on another device's keys, or none.
	void recordingsHere().then((all) => (kept = all));
	/** Each recording's listing once read: 'gone' when the server says so, `null` when unread. */
	let listings = $state<Record<string, RecordingListing | 'gone' | null>>({});
	const read = async (recording: KeptKeys) =>
		(listings[recording.id] = (await listRecording(recording)) ?? null);
	/** Asked about already (not reactive: a listing coming back must not ask again). */
	const asked: Record<string, true> = {};
	$effect(() => {
		for (const recording of kept) {
			if (asked[recording.id]) continue;
			asked[recording.id] = true;
			void read(recording);
		}
	});
	const listingOf = (id: string) => {
		const listing = listings[id];
		return typeof listing === 'object' && listing ? listing : undefined;
	};

	const known = $derived(kept.map((r) => listingOf(r.id)));
	/** Only an owner's recordings count against their 15 GB, so only an owner sees the line. */
	const owner = $derived(known.some((listing) => listing?.owner));
	const used = $derived(storageUsed(known));
	const now = Date.now();
	const day = (at: number) =>
		intl.date(at, {
			weekday: 'short',
			day: 'numeric',
			month: 'short',
			hour: 'numeric',
			minute: '2-digit'
		});

	function facts(recording: KeptKeys): string {
		const listing = listings[recording.id];
		if (listing === undefined) return t('voice.recordings.loading');
		if (listing === 'gone') return t('voice.recordings.gone');
		if (listing === null) return t('voice.recordings.failed');
		const count = listing.lines.length;
		return [
			t('voice.recordings.left', { count: daysLeft(listing.startedAt, now) }),
			t('voice.recordings.lines', { count }),
			listing.owner && listing.bytes !== undefined ? formatBytes(listing.bytes) : ''
		]
			.filter(Boolean)
			.join(' · ');
	}

	/** The recording being saved to this device, one at a time. */
	let saving = $state<string | undefined>();
	async function save(recording: KeptKeys, listing: RecordingListing): Promise<void> {
		saving = recording.id;
		const date = new Date(listing.startedAt).toISOString().slice(0, 10);
		const done = await downloadRecording(
			recording,
			`${t('voice.recordings.fileName', { date })}.zip`,
			(count, of) => (progress = t('voice.recordings.downloading', { done: count, of }))
		);
		saving = undefined;
		progress = '';
		await read(recording);
		toast(t(done ? 'voice.recordings.downloaded' : 'voice.recordings.downloadFailed'));
	}
	/** Said while a download is made: a big recording takes a while. */
	let progress = $state('');

	/** The owner deletes the whole recording once the game has ended; anyone else, their part. */
	const whole = (id: string) => {
		const listing = listingOf(id);
		return !!listing?.owner && listing.endedAt !== undefined;
	};
	const mayDelete = (recording: KeptKeys) =>
		!!listingOf(recording.id) &&
		(whole(recording.id) || recording.keys.some((key) => key !== SIGNED_IN));

	let deleting = $state<KeptKeys | undefined>();
	const deletingWhole = $derived(!!deleting && whole(deleting.id));
	async function deleteFrom(recording: KeptKeys): Promise<void> {
		const count = whole(recording.id)
			? await deleteRecording(recording.id)
			: await deleteMine(recording);
		if (count === undefined) return toast(t('voice.recordings.deleteFailed'));
		toast(t('voice.recordings.deleted', { count }));
		await read(recording);
	}
</script>

<Page title={t('voice.recordings.title')}>
	<!-- Kept in place for everyone, shown to an owner: nothing moves once the listings come. -->
	<p class="storage" class:owner aria-hidden={!owner} data-testid="recordings-storage">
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
					date: day(listingOf(recording.id)?.startedAt ?? recording.at)
				})}
				line={facts(recording)}
				href={`/recordings/${recording.id}`}
			>
				{#snippet end()}
					{@const listing = listingOf(recording.id)}
					<!-- The owner's alone; kept in place for everyone, so a row never moves. -->
					<span class="owned" class:owner={listing?.owner}>
						<IconButton
							icon="download"
							label={t(
								listing?.all ? 'voice.recordings.download' : 'voice.recordings.downloadLater'
							)}
							disabled={!listing?.all || saving !== undefined}
							aria-hidden={!listing?.owner}
							onclick={() => listing && void save(recording, listing)}
						/>
					</span>
					<DeleteButton
						label={t(
							whole(recording.id) ? 'voice.recordings.deleteWhole' : 'voice.recordings.deleteMine'
						)}
						disabled={!mayDelete(recording)}
						onclick={() => (deleting = recording)}
					/>
				{/snippet}
			</ItemRow>
		{:else}
			<NoneState as="li" icon="recording" text={t('none.recordings')} fill />
		{/each}
	</ul>
	<p class="progress" role="status" data-testid="recordings-progress">{progress}</p>
</Page>

<ConfirmDialog
	open={!!deleting}
	title={t(deletingWhole ? 'voice.recordings.deleteWholeTitle' : 'voice.recordings.deleteTitle')}
	description={t(
		deletingWhole ? 'voice.recordings.deleteWholeBody' : 'voice.recordings.deleteBody'
	)}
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
		visibility: hidden;
		display: grid;
		gap: var(--space-2);
		margin: 0 0 var(--space-4);
		color: var(--on-surface-muted);
	}
	.storage.owner {
		visibility: visible;
	}
	.owned {
		visibility: hidden;
	}
	.owned.owner {
		visibility: visible;
	}
	.progress {
		min-block-size: 1lh;
		margin: var(--space-2) 0 0;
		color: var(--on-surface-muted);
	}
	.bar {
		block-size: calc(var(--u) * 1);
		border-radius: var(--radius-full);
		background: linear-gradient(
			to right,
			var(--accent) var(--used),
			var(--button-pill) var(--used)
		);
	}
</style>
