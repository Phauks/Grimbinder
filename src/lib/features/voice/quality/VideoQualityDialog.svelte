<script lang="ts">
	import { shownNeed, UPLOAD_SHARE, uploadFor, type Lines } from '#lib/core/sync/call-upload.ts';
	import {
		DEVICE_PARTS,
		downloadNeed,
		enough,
		uploadNeed,
		type DevicePart
	} from '#lib/core/sync/device-quality.ts';
	import { roundSpeed } from '#lib/core/sync/speed-test.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { deviceCheck } from './device-check.svelte.ts';
	import { peopleIn, qualityIn } from './quality-in.ts';

	/**
	 * What 720 and 1080 lines need of a device beside what this one has, and for the person whose
	 * computer runs the call, or may, the upload that takes (Trevor, 2026-12-27, as pictured). The
	 * needs are there from the start; a tick or cross comes with the test.
	 */
	interface Props {
		open?: boolean;
		call: VoiceCall | undefined;
	}
	let { open = $bindable(false), call }: Props = $props();

	const SIZES = [720, 1080] as const satisfies readonly Lines[];
	const found = $derived(deviceCheck.found);
	const people = $derived(peopleIn(call));
	const quality = $derived(qualityIn(call, found));
	const mine = $derived(call?.servers.now.mine);
	const near = $derived(mine?.near ?? 0);

	const mbps = (speed: number) => t('voice.quality.mbps', { speed });

	function needOf(part: DevicePart, lines: Lines): string {
		if (part === 'camera') return `${lines}p`;
		if (part === 'upload') return mbps(shownNeed(uploadNeed(lines)));
		if (part === 'download') return mbps(shownNeed(downloadNeed(lines, people)));
		return '';
	}
	function hasOf(part: DevicePart): string | undefined {
		if (deviceCheck.running === part) return t('voice.quality.testing');
		const has = found[part];
		if (has === undefined) return undefined;
		if (has === 'none') return t('voice.quality.noCamera');
		if (has === 'unknown') return t('voice.quality.cantTell');
		if (part === 'camera') return `${has}p`;
		if (part === 'processor') return t('voice.quality.keepsUp', { size: `${has}p` });
		return mbps(roundSpeed(has));
	}
	const why = $derived.by(() => {
		if (!quality) return t(deviceCheck.running ? 'voice.quality.wait' : 'voice.quality.press');
		return t(`voice.quality.held.${quality.held ?? 'none'}`);
	});

	async function test(): Promise<void> {
		const camera = call?.local?.getVideoTracks()[0];
		if (!(await deviceCheck.run(camera, call?.keeper.deviceFor('video'))))
			toast(t('room.connection.failed'));
	}
</script>

{#snippet head(title: string, note?: string)}
	<thead>
		<tr>
			<th scope="col"
				>{title}{#if note}<small>{note}</small>{/if}</th
			>
			{#each SIZES as lines (lines)}<th scope="col">{lines}p</th>{/each}
		</tr>
	</thead>
{/snippet}

{#snippet row(name: string, has: string | undefined, cells: { need: string; ok?: boolean }[])}
	<tr>
		<th scope="row"
			>{name}<small
				>{#if has === undefined}<NoneState inline />{:else}{has}{/if}</small
			></th
		>
		{#each cells as { need, ok }, i (i)}
			<td class:no={ok === false}>
				<span class="cell">
					<span class="mark" class:unknown={ok === undefined}
						><Icon name={ok === false ? 'close' : 'check'} /></span
					>
					{#if ok !== undefined}<span class="visually-hidden"
							>{t(ok ? 'voice.quality.enough' : 'voice.quality.tooLittle')}</span
						>{/if}
					{need}
				</span>
			</td>
		{/each}
	</tr>
{/snippet}

<Dialog bind:open title={t('voice.quality.title')}>
	<div class="all" data-testid="video-quality-window">
		<p class="best" aria-live="polite">
			<strong
				>{#if quality}{t('voice.quality.best', { size: `${quality.lines}p` })}{:else}{t(
						'voice.quality.notYet'
					)}{/if}</strong
			>
			<span>{why}</span>
		</p>
		<table aria-busy={!!deviceCheck.running}>
			{@render head(t('voice.quality.device'))}
			<tbody>
				{#each DEVICE_PARTS as part (part)}
					{@render row(
						t(`voice.quality.${part}`),
						hasOf(part),
						SIZES.map((lines) => ({
							need: needOf(part, lines),
							ok: enough(found, part, lines, people)
						}))
					)}
				{/each}
			</tbody>
		</table>
		{#if mine}
			<table>
				{@render head(
					t('voice.quality.running'),
					t(near ? 'voice.quality.forNear' : 'voice.quality.for', { count: people, near })
				)}
				<tbody>
					{@render row(
						t('voice.quality.upload'),
						mine.up ? mbps(roundSpeed(mine.up)) : t('voice.servers.testing'),
						SIZES.map((lines) => {
							const need = uploadFor(people, lines, near) / UPLOAD_SHARE;
							return {
								need: mbps(shownNeed(need)),
								...(mine.up && { ok: mine.up >= need })
							};
						})
					)}
				</tbody>
			</table>
		{/if}
	</div>
	{#snippet actions()}
		<Button
			variant="quiet"
			icon="refresh"
			disabled={!!deviceCheck.running}
			data-testid="video-quality-test"
			onclick={test}>{t(quality ? 'voice.quality.again' : 'voice.quality.test')}</Button
		>
	{/snippet}
</Dialog>

<style>
	.all {
		display: grid;
		gap: var(--space-4);
	}
	.best {
		display: grid;
		margin: 0;
	}
	.best strong {
		color: var(--heading);
		font-size: 1.6rem;
		line-height: calc(1.2 * var(--line-spacing));
	}
	.best span,
	small {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
		font-weight: var(--text-weight);
	}
	small {
		display: block;
	}
	table {
		inline-size: 100%;
		border-collapse: collapse;
	}
	th,
	td {
		padding-block: var(--space-2);
		border-block-end: var(--card-border);
		text-align: start;
		vertical-align: middle;
	}
	thead th {
		color: var(--heading);
		vertical-align: bottom;
	}
	/* The same columns in both tables. */
	th:not(:first-child),
	td {
		inline-size: 27%;
	}
	.cell {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		white-space: nowrap;
	}
	/* Its room is kept, so a result moves nothing. */
	.mark {
		display: inline-flex;
	}
	.mark.unknown {
		visibility: hidden;
	}
	.no {
		color: var(--call-slow);
	}
</style>
