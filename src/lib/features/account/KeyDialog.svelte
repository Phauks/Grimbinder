<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import DateField from '#lib/ui/primitives/DateField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { loadMine, myPublished } from '#lib/features/workshop/workshop-publish.svelte.ts';
	import { accountApi } from './account-api.ts';
	import { withIdentity } from './identity.svelte.ts';
	import {
		ADMIN_KEY_DAYS,
		DEFAULT_KEY_DAYS,
		MAX_ADMIN_KEY_DAYS,
		KEY_NAME_MAX,
		type AccountKey,
		type CreateKeyResponse,
		type KeyRequest
	} from '#lib/core/protocol/account/account-keys.ts';
	import AccessMatrix from './AccessMatrix.svelte';
	import { parseAddressList } from '#lib/core/protocol/account/key-addresses.ts';
	import { dateAfter, dateOf, endOfDay, lastDay, startOfDay } from './key-dates.ts';
	import { grantsOf, scopesOf, type Grants } from './key-grants.ts';

	interface Props {
		open: boolean;
		/** The key to edit; a new key when undefined. */
		editing?: AccountKey;
		/** An admin key: it reaches the admin pages' data and nothing else, and always ends. */
		admin?: boolean;
		/** A key was made: its text, shown once. */
		onMade: (made: CreateKeyResponse) => void;
		/** A key was changed. */
		onSaved: (info: AccountKey) => void;
	}

	let { open = $bindable(false), editing, admin = false, onMade, onSaved }: Props = $props();

	// Laid out like Cloudflare's Create token: name, permissions, the items it reaches, the
	// addresses it works from, then its time limit, each a section of its own, toggles only
	// (Trevor, 2026-12-19).
	let name = $state('');
	let grants = $state<Grants>(grantsOf([]));
	let allItems = $state(true);
	let items = $state<string[]>([]);
	let anyAddress = $state(true);
	let addressText = $state('');
	let startsLater = $state(false);
	let startDate = $state('');
	let expires = $state(true);
	let endDate = $state('');
	let busy = $state(false);

	// Each opening starts from the key being edited, or from nothing.
	$effect(() => {
		if (!open) return;
		const now = Date.now();
		name = editing?.name ?? '';
		grants = grantsOf(editing?.scopes ?? []);
		allItems = !editing?.items;
		items = [...(editing?.items ?? [])];
		anyAddress = !editing?.addresses;
		addressText = editing?.addresses?.join(', ') ?? '';
		startsLater = !!editing?.startsAt && editing.startsAt > now;
		startDate = startsLater && editing?.startsAt ? dateOf(editing.startsAt) : dateAfter(now, 1);
		expires = editing ? editing.expiresAt !== null : true;
		endDate = editing?.expiresAt
			? lastDay(editing.expiresAt)
			: dateAfter(now, admin ? ADMIN_KEY_DAYS : DEFAULT_KEY_DAYS);
		void loadMine();
	});

	const today = $derived(open ? dateOf(Date.now()) : '');
	const scopes = $derived(scopesOf(grants));
	const addresses = $derived(anyAddress ? null : parseAddressList(addressText));
	/** The last date an admin key may end on. */
	const latest = $derived(admin && open ? dateAfter(Date.now(), MAX_ADMIN_KEY_DAYS) : undefined);
	const startsAt = $derived(startsLater ? startOfDay(startDate) : null);
	const expiresAt = $derived(expires ? endOfDay(endDate) : null);
	const timesOk = $derived(
		startsAt !== undefined &&
			expiresAt !== undefined &&
			(expiresAt === null || expiresAt > Math.max(startsAt ?? 0, Date.now())) &&
			(latest === undefined || endDate <= latest)
	);
	const ready = $derived(
		name.trim().length > 0 &&
			scopes.length > 0 &&
			(allItems || items.length > 0) &&
			addresses !== undefined &&
			timesOk
	);

	const published = $derived(myPublished() ?? []);

	function pick(id: string, on: boolean) {
		items = on ? [...items, id] : items.filter((item) => item !== id);
	}

	async function save() {
		if (!ready || busy || addresses === undefined) return;
		busy = true;
		const request: KeyRequest = {
			name: name.trim(),
			scopes,
			items: allItems ? null : items,
			addresses,
			startsAt: startsAt ?? null,
			expiresAt: expiresAt ?? null
		};
		const id = editing?.id;
		try {
			if (id) onSaved(await withIdentity(() => accountApi.updateKey(id, request)));
			else onMade(await withIdentity(() => accountApi.createKey(request)));
			open = false;
		} catch (e) {
			toast((e as Error).message);
		} finally {
			busy = false;
		}
	}
</script>

<Dialog
	bind:open
	title={editing
		? t('api-keys.editTitle', { name: editing.name })
		: t(admin ? 'api-keys.newAdmin' : 'api-keys.new')}
>
	<TextField plain label={t('api-keys.name')} bind:value={name} maxlength={KEY_NAME_MAX} />
	<section>
		<h3>{t('api-keys.permissions')}</h3>
		<AccessMatrix bind:grants {admin} />
	</section>
	{#if !admin}
		<section data-testid="key-items">
			<h3>{t('api-keys.workshopItems')}</h3>
			<Toggle
				label={t('api-keys.allItems')}
				checked={allItems}
				onChange={(on) => (allItems = on)}
			/>
			{#each published as item (item.id)}
				<div class="item">
					<Toggle
						label={item.name}
						checked={!allItems && items.includes(item.id)}
						disabled={allItems}
						onChange={(on) => pick(item.id, on)}
					/>
				</div>
			{:else}
				<NoneState icon="library" text={t('none.items')} />
			{/each}
		</section>
	{/if}
	<section>
		<h3>{t('api-keys.addresses')}</h3>
		<Toggle
			label={t('api-keys.anyAddress')}
			checked={anyAddress}
			onChange={(on) => (anyAddress = on)}
		/>
		<TextField
			label={t('api-keys.onlyFrom')}
			hideLabel
			bind:value={addressText}
			placeholder="203.0.113.0/24"
			disabled={anyAddress}
			invalid={!anyAddress && addressText.trim() !== '' && addresses === undefined}
		/>
	</section>
	<section class="limit">
		<h3>{t('api-keys.timeLimit')}</h3>
		<Toggle
			label={t('api-keys.startsLater')}
			checked={startsLater}
			onChange={(on) => (startsLater = on)}
		/>
		<DateField
			label={t('api-keys.startDate')}
			hideLabel
			value={startsLater ? startDate : today}
			min={today}
			disabled={!startsLater}
			testid="key-start"
			onChange={(value) => (startDate = value)}
		/>
		<Toggle
			label={t('api-keys.expires')}
			description={admin ? t('api-keys.mostDays', { count: MAX_ADMIN_KEY_DAYS }) : undefined}
			checked={expires}
			disabled={admin}
			onChange={(on) => (expires = on)}
		/>
		<DateField
			label={t('api-keys.endDate')}
			hideLabel
			value={expires ? endDate : ''}
			min={startsLater ? startDate : today}
			max={latest}
			disabled={!expires}
			testid="key-end"
			onChange={(value) => (endDate = value)}
		/>
	</section>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={save}
			confirmLabel={editing ? t('api-keys.save') : t('api-keys.make')}
			disabled={!ready || busy}
		/>
	{/snippet}
</Dialog>

<style>
	section {
		display: grid;
		gap: var(--space-1);
		margin-top: var(--space-3);
		padding-top: var(--space-2);
		border-top: 1px solid var(--border); /* px-ok: hairline */
	}
	h3 {
		margin: 0;
		color: var(--heading);
		font-size: 1rem;
	}
	.limit {
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2) var(--space-3);
		align-items: center;
	}
	.limit h3 {
		grid-column: 1 / -1;
	}
	.item {
		padding-left: var(--space-3);
	}
</style>
