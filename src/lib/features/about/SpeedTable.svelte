<script lang="ts">
	import {
		hostDownloadFor,
		LINES,
		shownNeed,
		UPLOAD_SHARE,
		uploadFor,
		type Lines
	} from '#lib/core/sync/call-upload.ts';
	import { downloadNeed, uploadNeed } from '#lib/core/sync/device-quality.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * The internet speed to have for each size of video (Trevor, 2026-12-29: "a table that shows
	 * recommended internet speed for upload and download on different video quality (at single and
	 * 15 players plus storyteller)"), from the call's own figures (call-upload.ts): one face shown big
	 * at that size, everyone else small.
	 */
	const SIZES = LINES.toReversed();
	/** 15 players and the Storyteller. */
	const GAME = 16;

	const groups = $derived([
		{
			title: t('faq.speed.two'),
			upload: uploadNeed,
			download: (lines: Lines) => downloadNeed(lines, 2)
		},
		{
			title: t('faq.speed.game'),
			upload: uploadNeed,
			download: (lines: Lines) => downloadNeed(lines, GAME)
		},
		{
			title: t('faq.speed.run'),
			upload: (lines: Lines) => uploadFor(GAME, lines) / UPLOAD_SHARE,
			download: (lines: Lines) => hostDownloadFor(GAME, lines) / UPLOAD_SHARE
		}
	]);
</script>

{#snippet row(name: string, need: (lines: Lines) => number)}
	<tr>
		<th scope="row">{name}</th>
		{#each SIZES as lines (lines)}<td>{shownNeed(need(lines))}</td>{/each}
	</tr>
{/snippet}

<table>
	<thead>
		<tr>
			<th scope="col">{t('faq.speed.unit')}</th>
			{#each SIZES as lines (lines)}<th scope="col">{lines}p</th>{/each}
		</tr>
	</thead>
	{#each groups as { title, upload, download } (title)}
		<tbody>
			<tr class="group"><th scope="rowgroup" colspan="4">{title}</th></tr>
			{@render row(t('voice.quality.upload'), upload)}
			{@render row(t('voice.quality.download'), download)}
		</tbody>
	{/each}
</table>

<style>
	table {
		inline-size: 100%;
		margin-block-start: var(--space-2);
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: var(--space-1) 0;
		text-align: start;
	}
	th:not(:first-child),
	td {
		inline-size: 20%;
		text-align: end;
	}
	thead th,
	.group th {
		color: var(--heading);
		font-weight: 700;
	}
	thead th {
		border-block-end: 1px solid var(--head-line);
	}
	thead th:first-child {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
		font-weight: var(--text-weight);
	}
	.group th {
		padding-block-start: var(--space-3);
	}
	tbody tr:not(.group) > * {
		border-block-end: 1px solid var(--row-line);
	}
	tbody tr:not(.group) th {
		font-weight: var(--text-weight);
	}
</style>
