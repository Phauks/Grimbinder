<script lang="ts">
	import { resolve } from '$app/paths';
	import { BRAND } from '#lib/core/brand.ts';
	import { PLANS_OPEN } from '#lib/core/payments/plans.ts';
	import { LINES } from '#lib/core/sync/call-upload.ts';
	import type { OfferedComputer } from '#lib/core/sync/call-computers.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { appCarries, programHere } from '#lib/features/call-host/program-here.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import AvatarFace from '#lib/ui/seating/AvatarFace.svelte';
	import PlanMarkPill from '#lib/ui/seating/PlanMarkPill.svelte';
	import { thisPlatform } from './call-media.ts';
	import DiscordCall from './DiscordCall.svelte';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * Where You Talk, the first part of the Call view: in the app or external, on Discord (Trevor,
	 * 2026-12-30: "Users are confused that discord is a voice option"). In the app, it lists where
	 * the room's voice and video go (Trevor, 2026-12-26, picked as pictured): our servers, or a
	 * computer someone in the room offered. External, it says so and shows the link.
	 * Everyone sees it; whoever runs the room picks, and a computer's person has to agree.
	 * Under it is what each person decides for themselves, at any time: offering their computer,
	 * and hiding their internet address from whoever's computer it is.
	 */
	interface Props {
		/** None until the game has a room: everything keeps its place, off. */
		call: VoiceCall | undefined;
		/** The room can't be told now. */
		offline?: boolean;
		/** This device picks; any other only sees where the call is. */
		runs?: boolean;
	}
	let { call, offline = false, runs = false }: Props = $props();

	const OURS = 'ours';
	const servers = $derived(call?.servers);
	const now = $derived(servers?.now);
	const app = { app: BRAND.shortName };
	/** Everyone it has to carry: who is in the room, and the page of a stream. */
	const people = $derived(Object.keys(call?.names ?? {}).length + (call?.stream?.on ? 1 : 0));
	const external = $derived(!!call?.discord);
	const fixed = $derived(!call || offline || !runs);

	const nameOf = (one: OfferedComputer) =>
		(one.by && call?.names[one.by]) || t('voice.servers.someone');
	const isMine = (one: OfferedComputer) => one.id === now?.mine?.id;
	const labelOf = (one: OfferedComputer) =>
		isMine(one) ? t('voice.servers.mine') : t('voice.servers.theirs', { name: nameOf(one) });

	function about(one: OfferedComputer): { what: string; low?: true } {
		if (now?.asked === one.id)
			return {
				what: isMine(one)
					? t('voice.servers.waitingYou')
					: t('voice.servers.waiting', { name: nameOf(one) })
			};
		if (one.away) return { what: t('voice.servers.away') };
		const { fits } = one;
		if (!fits) return { what: t('voice.servers.testing') };
		if (!fits[480]) return { what: t('voice.servers.testFailed') };
		const lines = LINES.find((size) => fits[size] >= people && fits[size] > 1);
		if (lines) return { what: t('voice.servers.upTo', { size: `${lines}p`, count: fits[lines] }) };
		return { low: true, what: t('voice.servers.slow', { count: people }) };
	}

	const options = $derived([
		{ value: OURS, label: t('voice.servers.ours', app) },
		...(now?.computers ?? []).map((one) => ({ value: one.id, label: labelOf(one) }))
	]);
	const PLACES = [
		{ value: 'app', label: t('voice.discord.here') },
		{ value: 'external', label: t('voice.discord.there') }
	] as const;

	let linking = $state(false);
	/** A player's computer the Storyteller picked, before they are told what its owner could learn. */
	let telling = $state<OfferedComputer>();
	let told = $state(false);

	async function move(computer?: string): Promise<void> {
		if (call?.discord) call.control({ type: 'voice-discord' });
		await servers?.pick(computer);
	}
	function pick(value: string): Promise<void> | void {
		const one = now?.computers.find(({ id }) => id === value);
		if (one && !isMine(one)) {
			telling = one;
			return void (told = true);
		}
		return move(one?.id);
	}

	/** Our own app hosts on computers only, as the program before it did. */
	const canOffer = $derived(
		!!now?.mine || (thisPlatform() === 'desktop' && (programHere.had || appCarries()))
	);
	/** Read once: getting the app in another tab moves nothing here. */
	const old = programHere.old && !appCarries();
	async function offer(on: boolean): Promise<void> {
		if (!on) return servers?.takeBack();
		if (await servers?.offer()) return;
		if (!appCarries()) programHere.lost();
		toast(programHere.asks ? t('voice.servers.noAnswer', app) : t('voice.servers.cantOpen'));
	}

	const route = $derived(call?.route);
	function hide(on: boolean): void {
		if (!call || !route) return;
		const seen = on && call.status === 'in' && route.onHost && !route.computer?.mine;
		if (route.hide(on) && call.wanted) call.rejoin();
		if (seen) toast(t('voice.servers.seen'));
	}
</script>

{#snippet item({ value, label }: { value: string; label: string })}
	{@const one = now?.computers.find(({ id }) => id === value)}
	{@const said = one && about(one)}
	<span class="server">
		<span class="face">
			{#if one}<AvatarFace
					avatar="initials"
					name={nameOf(one)}
					picture={one.by && call?.pictures[one.by]}
				/>{:else}<Icon name="data" />{/if}
		</span>
		<span class="about">
			<strong>{label}</strong>
			<span class="what" class:low={said?.low}>
				{#if said}{said.what}{:else if call?.servers.paid}{t(
						'voice.servers.hdOnly'
					)}{:else if PLANS_OPEN || account.admin}{t('voice.servers.hdWith')}
					<PlanMarkPill mark="pro" />{:else}{t('voice.servers.sd')}{/if}
			</span>
		</span>
	</span>
{/snippet}

{#snippet get(title: string, what?: string)}
	<div class="add">
		<span class="about">
			<strong>{title}</strong>
			{#if what}<span class="what">{what}</span>{/if}
		</span>
		<Button
			variant="quiet"
			icon="openInNewTab"
			href={resolve('/downloads')}
			newTab
			data-testid="call-downloads">{t('shell.navDownloads')}</Button
		>
	</div>
{/snippet}

<div class="servers" data-testid="call-servers">
	<div class:seen={!runs}>
		<!-- eslint-disable-next-line grim/dropdown-choice -- as in the mockup Trevor answered (2026-12-31): both places show at once -->
		<ChoiceGroup
			label={t('voice.where.title')}
			hideLabel
			layout="joined"
			value={external ? 'external' : 'app'}
			options={[...PLACES]}
			disabled={fixed}
			onChange={(to) => (to === 'external' ? void (linking = true) : move())}
			testid="call-place"
		/>
	</div>
	<!-- Both in one place, as tall as the taller, so what is under them stays where it is. -->
	<div class="place">
		<div class="part" class:away={external} inert={external}>
			<p>{t('voice.servers.what', app)}</p>
			<div class:seen={!runs}>
				<ChoiceGroup
					label={t('voice.servers.title')}
					hideLabel
					layout="list"
					value={now?.at ?? OURS}
					{options}
					{item}
					disabled={fixed}
					onChange={pick}
					testid="call-where"
				/>
			</div>
		</div>
		{#if call?.discord}
			<div class="part" data-testid="call-external">
				<p>{t('voice.discord.what')}</p>
				<div class="outside">
					<span class="server">
						<span class="face"><Icon name="siteDiscord" /></span>
						<span class="about">
							<strong>{t('voice.discord.name')}</strong>
							<span class="what link">{call.discord.replace('https://', '')}</span>
						</span>
					</span>
					{#if runs}<IconButton
							icon="edit"
							label={t('voice.discord.change')}
							disabled={offline}
							onclick={() => (linking = true)}
						/>{/if}
				</div>
			</div>
		{/if}
	</div>
	<!-- One place for both, so the list and the switch under it stay where they are. -->
	<div class="own">
		{#if canOffer}
			<Toggle
				label={t('voice.servers.offer')}
				description={!servers?.offering
					? t('voice.servers.offerWhat')
					: programHere.asks
						? t('voice.servers.answer', app)
						: t('voice.servers.opening')}
				checked={!!now?.mine || !!servers?.offering}
				disabled={!call || offline || (!!servers?.offering && !programHere.asks)}
				fromRoom
				onChange={(on) => void offer(on)}
			/>
		{:else}
			{@render get(t('voice.servers.add'), t('voice.servers.addWhat'))}
		{/if}
	</div>
	{#if old}{@render get(t('voice.servers.newApp', app))}{/if}
	<Toggle
		label={t('voice.host.hide')}
		description={t(
			route?.onHost && !route.canHide ? 'voice.host.cantHide' : 'voice.servers.hideWhat'
		)}
		checked={!!route?.hides}
		disabled={!route || (route.onHost && !route.canHide)}
		onChange={hide}
	/>
</div>

{#if telling}
	<ConfirmDialog
		bind:open={told}
		title={t('voice.servers.moveTitle', { name: nameOf(telling) })}
		description={t('voice.servers.moveWhat', { name: nameOf(telling) })}
		onConfirm={() => void move(telling?.id)}
	/>
{/if}
{#if call}<DiscordCall {call} bind:open={linking} />{/if}

<style>
	.servers {
		display: grid;
		gap: var(--space-2);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	/* Someone who can't pick still reads it as it is. */
	.seen :global([data-part='item'][data-disabled]) {
		opacity: 1;
	}
	.place {
		display: grid;
	}
	.part {
		display: grid;
		grid-area: 1 / 1;
		align-content: start;
		gap: var(--space-2);
		min-inline-size: 0;
	}
	/* Its chosen row's tick shows itself again, so unseen as a whole too. */
	.away {
		visibility: hidden;
		opacity: 0;
	}
	.outside {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		min-block-size: var(--tap-target);
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
	}
	.link {
		overflow-wrap: anywhere;
	}
	.server {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}
	.face {
		position: relative;
		display: grid;
		flex: none;
		place-items: center;
		overflow: hidden;
		inline-size: 2.3rem;
		block-size: 2.3rem;
		border-radius: 50%;
		color: var(--on-surface-muted);
		font-size: 1.6rem;
	}
	.about {
		display: grid;
	}
	.what {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	.low {
		color: var(--call-slow);
	}
	.own {
		display: grid;
		align-items: center;
		min-block-size: 3.6rem;
	}
	.add {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
	}
</style>
