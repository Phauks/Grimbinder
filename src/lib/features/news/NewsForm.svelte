<script lang="ts">
	import { untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import {
		MAX_NEWS_TEXT,
		MAX_NEWS_TITLE,
		newsFilePath,
		type AdminNewsPost,
		type NewsFileType,
		type NewsTime
	} from '#lib/core/news/news.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { timeText } from '#lib/features/schedule/schedule-text.ts';
	import { dayKey, partsOf, scheduleTimes, startOf } from '#lib/features/schedule/schedule-when.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DateField from '#lib/ui/primitives/DateField.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { news } from './news.svelte.ts';
	import { readPicture, readVideo, uploadFile } from './news-files.ts';
	import { dayText, lengthText, sizeText } from './news-text.ts';

	/**
	 * Writes a news post or changes one (`start`), for admins: its words, when it goes live, and
	 * its video with a small copy, captions and a picture. The files are sent when it is saved.
	 */
	interface Props {
		open: boolean;
		start?: AdminNewsPost;
	}
	let { open = $bindable(), start }: Props = $props();

	const wide = new MediaQuery('min-width: 56rem', true);

	/** A file of the post: one it has already (`name`), or one just chosen, still to be sent. */
	interface Part {
		name?: string;
		blob?: Blob;
		line?: string;
	}
	type Slot = 'video' | 'small' | 'captions' | 'picture';
	const SLOTS: Record<Slot, { type: NewsFileType; accept: string; icon: IconSlot }> = {
		video: { type: 'mp4', accept: 'video/mp4', icon: 'camera' },
		small: { type: 'mp4', accept: 'video/mp4', icon: 'copy' },
		captions: { type: 'vtt', accept: '.vtt,text/vtt', icon: 'transcript' },
		picture: { type: 'jpg', accept: 'image/*', icon: 'choosePhoto' }
	};
	const NAMES = Object.keys(SLOTS) as Slot[];

	let title = $state('');
	let text = $state('');
	let when = $state<'now' | 'date' | 'draft'>('now');
	let day = $state('');
	let minutes = $state(0);
	let now = $state(Date.now());
	let seconds = $state(0);
	let parts = $state.raw<Partial<Record<Slot, Part>>>({});
	let picker = $state<HTMLInputElement>();
	let picking = $state<Slot>('video');
	/** Being saved: how much of its files is sent, from 0 to 1. */
	let sent = $state<number>();
	let stop: AbortController | undefined;

	const live = $derived(start && news.live.some(({ id }) => id === start.id) ? start : undefined);

	const kept = (name?: string): Part | undefined => (name ? { name } : undefined);

	// Each time it opens: the post being changed, or an empty one.
	$effect.pre(() => {
		if (!open) return;
		const from = start;
		untrack(() => {
			now = Date.now();
			title = from?.title ?? '';
			text = from?.text ?? '';
			when = !from || live ? 'now' : from.at === null ? 'draft' : 'date';
			const tomorrow = new Date(now);
			tomorrow.setDate(tomorrow.getDate() + 1);
			const at = when === 'date' && from?.at ? from.at : tomorrow.setHours(9, 0, 0, 0);
			({ day, minutes } = partsOf(at));
			seconds = from?.video?.seconds ?? 0;
			parts = {
				video: kept(from?.video?.file),
				small: kept(from?.video?.small),
				captions: kept(from?.video?.captions),
				picture: kept(from?.picture)
			};
		});
	});
	// Closed part way: what is left isn't sent.
	$effect(() => {
		if (!open) untrack(() => stop?.abort());
	});

	const at = $derived<NewsTime>(
		when === 'now' ? 'now' : when === 'draft' ? null : day ? startOf(day, minutes) : NaN
	);
	const timed = $derived(typeof at !== 'number' || at > now);
	const ready = $derived(Boolean(title.trim() && text.trim()) && timed && sent === undefined);

	const poster = $derived.by(() => {
		const { blob, name } = parts.picture ?? {};
		return blob ? URL.createObjectURL(blob) : name && newsFilePath(name);
	});
	$effect(() => {
		const url = poster;
		return () => {
			if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
		};
	});

	/** Each one's name, and its line while there is none. */
	const WORDS: Record<Slot, () => [name: string, line: string]> = {
		video: () => [t('news.video'), t('news.videoWhat')],
		small: () => [t('news.small'), t('news.smallWhat')],
		captions: () => [t('news.captions'), t('news.captionsWhat')],
		picture: () => [t('news.picture'), t('news.pictureWhat')]
	};
	function lineOf(slot: Slot): string {
		const part = parts[slot];
		if (!part) return WORDS[slot]()[1];
		const length = slot === 'video' && lengthText(Math.round(seconds));
		const size = part.blob && slot !== 'picture' && sizeText(part.blob.size);
		return [length, part.line, size].filter(Boolean).join(' · ') || t('news.chosen');
	}

	function choose(slot: Slot) {
		picking = slot;
		if (!picker) return;
		picker.accept = SLOTS[slot].accept;
		picker.value = '';
		picker.click();
	}

	async function picked() {
		const slot = picking;
		const file = picker?.files?.[0];
		if (!file) return;
		if (slot === 'picture') {
			try {
				parts = { ...parts, picture: { blob: await readPicture(file), line: file.name } };
			} catch {
				toast(t('news.badPicture'));
			}
			return;
		}
		if (slot === 'captions') {
			parts = { ...parts, captions: { blob: file, line: file.name } };
			return;
		}
		try {
			const read = await readVideo(file);
			if (slot === 'small') {
				parts = { ...parts, small: { blob: file } };
				return;
			}
			seconds = read.seconds;
			// Another video needs another small copy and captions; a picture of its own stays.
			const own = parts.picture && parts.picture.line !== t('news.fromVideo');
			parts = {
				video: { blob: file },
				picture: own ? parts.picture : { blob: read.still, line: t('news.fromVideo') }
			};
		} catch {
			toast(t('news.badVideo'), t('news.badVideoText'));
		}
	}

	function remove(slot: Slot) {
		// The small copy and captions are the video's.
		parts = slot === 'video' ? { picture: parts.picture } : { ...parts, [slot]: undefined };
	}

	/** Sends what was chosen. A part once sent isn't sent again if saving then fails. */
	async function sendFiles(signal: AbortSignal) {
		const total = NAMES.reduce((sum, slot) => sum + (parts[slot]?.blob?.size ?? 0), 0);
		let done = 0;
		for (const slot of NAMES) {
			const part = parts[slot];
			if (!part?.blob || part.name) continue;
			const name = await uploadFile(
				SLOTS[slot].type,
				part.blob,
				(bytes) => (sent = (done += bytes) / total),
				signal
			);
			parts = { ...parts, [slot]: { ...part, name } };
		}
	}

	async function save() {
		if (!ready) return;
		sent = 0;
		const { signal } = (stop = new AbortController());
		try {
			await sendFiles(signal);
			signal.throwIfAborted();
			const { video, small, captions, picture } = parts;
			await news.save({
				...(start && { id: start.id }),
				title: title.trim(),
				text: text.trim(),
				at,
				...(picture?.name && { picture: picture.name }),
				...(video?.name && {
					video: {
						file: video.name,
						seconds: Math.round(seconds),
						...(small?.name && { small: small.name }),
						...(captions?.name && { captions: captions.name })
					}
				})
			});
			open = false;
		} catch (e) {
			if (!signal.aborted) toast(t('news.failedSave'), errorMessage(e));
		} finally {
			sent = undefined;
		}
	}

	const confirmLabel = $derived(
		sent !== undefined
			? t('news.sending', { percent: Math.round(sent * 100) })
			: when === 'date'
				? t('news.schedule')
				: when === 'draft'
					? t('news.saveDraft')
					: live
						? t('common.save')
						: t('news.post')
	);
	const timeOptions = scheduleTimes().map((m) => ({ value: String(m), label: timeText(m) }));
</script>

{#snippet fields()}
	<div class="form">
		<div class="column">
			<TextField label={t('news.postTitle')} bind:value={title} maxlength={MAX_NEWS_TITLE} />
			<TextField
				label={t('news.text')}
				bind:value={text}
				multiline
				rows={wide.current ? 9 : 6}
				maxlength={MAX_NEWS_TEXT}
			/>
			<Select
				label={t('news.goesLive')}
				value={when}
				options={[
					{
						value: 'now',
						label: live?.at ? t('news.postedOn', { day: dayText(live.at) }) : t('news.now')
					},
					{ value: 'date', label: t('news.onDate') },
					{ value: 'draft', label: t('news.notYet') }
				]}
				onChange={(value) => (when = value)}
			/>
			<div class="pair">
				<DateField
					label={t('news.date')}
					value={day}
					min={dayKey(new Date(now))}
					disabled={when !== 'date'}
					onChange={(value) => (day = value)}
				/>
				<Select
					label={t('news.time')}
					value={String(minutes)}
					options={timeOptions}
					disabled={when !== 'date'}
					onChange={(value) => (minutes = Number(value))}
				/>
			</div>
		</div>
		<div class="column">
			<div class="poster">
				{#if poster}<img src={poster} alt="" />{:else}<Icon name="camera" />{/if}
			</div>
			<ul>
				{#each NAMES as slot (slot)}
					{@const part = parts[slot]}
					{@const [name] = WORDS[slot]()}
					<ItemRow icon={SLOTS[slot].icon} {name} line={lineOf(slot)}>
						{#snippet end()}
							<Button
								variant="quiet"
								aria-label={t(part ? 'news.replaceNamed' : 'news.chooseNamed', { name })}
								disabled={sent !== undefined ||
									((slot === 'small' || slot === 'captions') && !parts.video)}
								onclick={() => choose(slot)}>{t(part ? 'news.replace' : 'news.choose')}</Button
							>
							<IconButton
								icon="close"
								label={t('news.remove', { name })}
								disabled={!part || sent !== undefined}
								onclick={() => remove(slot)}
							/>
						{/snippet}
					</ItemRow>
				{/each}
			</ul>
			<input
				bind:this={picker}
				type="file"
				hidden
				onchange={() => void picked()}
				data-testid="news-file"
			/>
		</div>
	</div>
{/snippet}

{#snippet buttons()}
	<ModalActions
		onCancel={() => (open = false)}
		onConfirm={() => void save()}
		disabled={!ready}
		{confirmLabel}
	/>
{/snippet}

{#if wide.current}
	<Dialog
		bind:open
		title={start ? t('news.editPost') : t('news.new')}
		size="wide"
		scroll
		actions={buttons}>{@render fields()}</Dialog
	>
{:else}
	<BottomSheet bind:open title={start ? t('news.editPost') : t('news.new')} height="92dvh">
		{@render fields()}
		<div class="sheet-actions">{@render buttons()}</div>
	</BottomSheet>
{/if}

<style>
	.form {
		display: grid;
		gap: var(--space-5);
	}
	@media (min-width: 56rem) {
		.form {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	.column {
		display: grid;
		align-content: start;
		gap: var(--space-3);
		min-width: 0;
	}
	.pair {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-2);
	}
	.poster {
		display: grid;
		place-items: center;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border: var(--control-border);
		border-radius: var(--radius-md);
		background: var(--surface);
		color: var(--on-surface-muted);
		--icon-size: calc(3 * var(--u));
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
		background: #000;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.sheet-actions {
		padding-block-start: var(--space-4);
	}
</style>
