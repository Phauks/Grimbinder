<script lang="ts">
	import { BRAND } from '#lib/core/brand.ts';
	import { peopleFor } from '#lib/core/sync/call-upload.ts';
	import { mbps } from '#lib/features/call-host/host-state.ts';
	import {
		appCarries,
		downloadProgram,
		openProgram,
		programHere,
		showProgram,
		stopCarrying,
		thisSystem
	} from '#lib/features/call-host/program-here.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { thisPlatform } from './call-media.ts';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * Change call's Your computer (Trevor, 2026-12-25, picked "In Change call, as pictured"):
	 * getting and opening the program that carries the call there, whether the computer's upload
	 * is enough, and what the Storyteller should know first. Both rows keep their place whatever
	 * they say, so nothing moves as the program opens and tests.
	 */
	interface Props {
		call: VoiceCall;
	}
	let { call }: Props = $props();

	const program = $derived(programHere.now);
	const system = thisSystem();
	/** The program is on their computer; from another device of theirs it can only be left. */
	const here = thisPlatform() === 'desktop';
	/** In our own app, which carries the call itself. */
	const own = appCarries();
	let busy = $state(false);
	/** What went wrong with the last press, in place of what the program's row says. */
	let problem = $state<string>();

	async function ask(done: () => Promise<boolean>, orElse: string): Promise<void> {
		if (busy) return;
		busy = true;
		problem = (await done()) ? undefined : orElse;
		busy = false;
	}
	const open = () =>
		ask(
			async () => !!call.code && openProgram(call.code).catch(() => false),
			t(own ? 'voice.mine.cantStart' : 'voice.mine.cantOpen')
		);
	const stop = () =>
		ask(
			() =>
				stopCarrying().then(
					() => true,
					() => false
				),
			t('voice.mine.cantStop')
		);
	const doing = $derived.by(() => {
		if (own) {
			if (program.open) return t('voice.mine.ready');
			return t(busy ? 'voice.mine.starting' : 'voice.mine.notStarted');
		}
		if (program.open) return t(here ? 'voice.mine.open' : 'voice.mine.openThere');
		return t(programHere.had ? 'voice.mine.closed' : 'voice.mine.systems');
	});
	const download = () => ask(() => downloadProgram(system), t('voice.mine.cantGet'));

	/** Everyone in the room now, the Storyteller too. */
	const people = $derived(Object.keys(call.names).length);
	const upload = $derived.by(() => {
		const { open, up } = program;
		if (!open) return { what: t('voice.mine.untested') };
		if (up === undefined) return { what: t('voice.mine.testing') };
		if (up === 0) return { what: t('voice.mine.testFailed') };
		const [hd, plain] = [peopleFor(up, true), peopleFor(up, false)];
		if (hd >= people && hd > 1)
			return { enough: true, what: t('voice.mine.enoughHd', { count: hd }) };
		if (plain >= people && plain > 1)
			return { enough: true, what: t('voice.mine.enough', { count: plain }) };
		return { low: true, what: t('voice.mine.notEnough', { count: plain, people }) };
	});
</script>

{#snippet row(name: string, what: string, icon: 'phoneHere' | 'download' | 'timer' | 'warning')}
	<span class="mark" data-icon={icon}><Icon name={icon} /></span>
	<span class="what"><strong>{name}</strong><span class="muted">{what}</span></span>
{/snippet}

<div class="rows" data-testid="call-mine">
	<div class="row">
		{@render row(
			own ? BRAND.shortName : t('call-host.name', { app: BRAND.shortName }),
			problem ?? doing,
			program.open || own ? 'phoneHere' : 'download'
		)}
		<span class="act">
			{#if own && program.open}
				<Button variant="quiet" icon="soundStop" disabled={busy} onclick={stop}
					>{t('voice.mine.stop')}</Button
				>
			{:else if own}
				<Button variant="accent" icon="timerStart" disabled={busy} onclick={open}
					>{t('voice.mine.start')}</Button
				>
			{:else if program.open}
				<Button variant="quiet" icon="openInNewTab" disabled={!here} onclick={showProgram}
					>{t('voice.mine.show')}</Button
				>
			{:else if programHere.had}
				<Button variant="accent" icon="openInNewTab" disabled={busy || !here} onclick={open}
					>{t('voice.mine.openIt')}</Button
				>
			{:else}
				<Button variant="accent" icon="download" disabled={busy || !here} onclick={download}
					>{t('voice.mine.download')}</Button
				>
			{/if}
		</span>
	</div>
	<div class="row">
		{@render row(
			program.open && program.up
				? t('voice.mine.upload', { up: mbps(program.up) })
				: t('voice.mine.uploadName'),
			upload.what,
			upload.low ? 'warning' : upload.enough ? 'phoneHere' : 'timer'
		)}
		<span class="act">
			<Button
				variant="quiet"
				icon="refresh"
				disabled={!program.open}
				onclick={() => call.control({ type: 'voice-program', test: true })}
				>{t('voice.mine.test')}</Button
			>
		</span>
	</div>
	<ul>
		{#if here && !own}<li>{t(`voice.mine.first.${system}`)}</li>{/if}
		<li>{t('voice.mine.hd')}</li>
		<li>{t('voice.mine.address')}</li>
		<li>{t('voice.mine.awake')}</li>
	</ul>
</div>

<style>
	.rows {
		container-type: inline-size;
		display: grid;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
	}
	.row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
		min-block-size: 4.6rem;
		border-block-end: 1px solid var(--border);
	}
	.mark {
		display: grid;
		font-size: 1.6rem;
		color: var(--on-surface-muted);
	}
	.mark[data-icon='phoneHere'] {
		color: var(--accent);
	}
	.mark[data-icon='warning'] {
		color: var(--call-slow);
	}
	.what {
		display: grid;
		gap: var(--space-1);
	}
	.muted,
	ul {
		color: var(--on-surface-muted);
		font-size: 0.95rem;
	}
	.act {
		display: grid;
		min-inline-size: 9.5rem;
	}
	/* Too narrow for both side by side: each button under its words, which stay on one line. */
	@container (max-width: 24rem) {
		.act {
			grid-column: 2 / -1;
		}
		.what {
			grid-column: 2 / -1;
		}
	}
	ul {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: var(--space-3) var(--space-4);
		padding-inline-start: calc(var(--space-4) + 1.1rem);
	}
</style>
