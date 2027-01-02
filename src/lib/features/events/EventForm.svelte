<script lang="ts">
	import { untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import {
		daysFit,
		EVENT_AGES,
		EVENT_COUNTRIES,
		EVENT_TYPES,
		eventPicturePath,
		lastToday,
		MAX_EVENT_ABOUT,
		MAX_EVENT_LINE,
		MAX_EVENT_NAME,
		type EventAges,
		type EventPlace,
		type EventType
	} from '#lib/core/events/events.ts';
	import { MAX_LINKS, parseLink, type ProfileLink } from '#lib/core/profile/links.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import LinksField from '#lib/features/player/LinksField.svelte';
	import type { ChosenPictures } from '#lib/features/workshop/item-pictures.ts';
	import PublishPictures from '#lib/features/workshop/PublishPictures.svelte';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import Combobox from '#lib/ui/primitives/Combobox.svelte';
	import DateField from '#lib/ui/primitives/DateField.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { countryText } from './event-text.ts';
	import { events, isWaiting, type ListedEvent } from './events.svelte.ts';

	/**
	 * Suggests an event, or changes one (`start`): what its own site says of it, a logo, pictures
	 * and links. An admin's shows at once; anyone else's waits for an admin.
	 */
	interface Props {
		open: boolean;
		start?: ListedEvent;
		onSaved: (id: string) => void;
	}
	let { open = $bindable(), start, onSaved }: Props = $props();

	const wide = new MediaQuery('min-width: 56rem', true);
	const now = Date.now();

	let name = $state('');
	let types = $state.raw<readonly EventType[]>([]);
	let site = $state('');
	let from = $state('');
	let to = $state('');
	let online = $state(false);
	let country = $state<EventPlace['country']>();
	let venue = $state('');
	let city = $state('');
	let tickets = $state('');
	let ages = $state<EventAges | 'none'>('none');
	let conduct = $state('');
	let about = $state('');
	let quoted = $state('');
	let links = $state.raw<readonly ProfileLink[]>([]);
	let typed = $state('');
	let pictures = $state.raw<ChosenPictures>({ pictures: [] });
	let reading = $state(false);
	let sending = $state(false);
	let linksField = $state<LinksField>();

	// Each time it opens: the event being changed, or an empty one.
	$effect.pre(() => {
		if (!open) return;
		const old = start;
		untrack(() => {
			name = old?.name ?? '';
			types = old?.types ?? [];
			site = old?.site ?? '';
			from = old?.from ?? '';
			to = old?.to ?? '';
			online = old !== undefined && !old.place;
			country = old?.place?.country;
			venue = old?.place?.venue ?? '';
			city = old?.place?.city ?? '';
			tickets = old?.tickets ?? '';
			ages = old?.ages ?? 'none';
			conduct = old?.conduct ?? '';
			about = old?.about ?? '';
			quoted = old?.quoted ?? '';
			links = old?.links ?? [];
			typed = '';
			const kept = (hash: string) => ({
				src: eventPicturePath(old!.id, hash),
				sent: hash,
				hash
			});
			pictures = {
				...(old?.logo && { logo: kept(old.logo) }),
				pictures: (old?.pictures ?? []).map(kept)
			};
		});
	});

	const siteLink = $derived(parseLink(site));
	const conductLink = $derived(parseLink(conduct));
	const quotedLink = $derived(parseLink(quoted));
	const place = $derived<EventPlace | undefined>(
		country && venue.trim() && city.trim()
			? { venue: venue.trim(), city: city.trim(), country }
			: undefined
	);
	const ready = $derived(
		Boolean(name.trim() && types.length && siteLink && (online || place)) &&
			(!conduct.trim() || conductLink !== undefined) &&
			(!quoted.trim() || quotedLink !== undefined) &&
			daysFit(from, to, now) &&
			!reading &&
			!sending
	);
	const countries = EVENT_COUNTRIES.map((value) => ({ value, label: countryText(value) })).sort(
		(a, b) => intl.compare(a.label, b.label)
	);

	const pick = (type: EventType) =>
		(types = types.includes(type) ? types.filter((each) => each !== type) : [...types, type]);

	async function save() {
		if (!ready || !siteLink || !linksField?.settle()) return;
		sending = true;
		try {
			const saved = await events.save({
				...(start && { id: start.id }),
				name,
				types: [...types],
				about,
				...(quotedLink && { quoted: quotedLink }),
				from,
				to,
				...(!online && place && { place }),
				site: siteLink,
				...(tickets.trim() && { tickets }),
				...(ages !== 'none' && { ages }),
				...(conductLink && { conduct: conductLink }),
				links: [...links],
				...(pictures.logo && { logo: pictures.logo.sent }),
				pictures: pictures.pictures.map(({ sent }) => sent)
			});
			open = false;
			onSaved(saved);
		} catch (e) {
			toast(t('events.failedSave'), errorMessage(e));
		} finally {
			sending = false;
		}
	}

	/** Someone else's suggestion: what an admin changes goes back to them. */
	const asks = $derived(
		start && isWaiting(start) && account.admin && start.by !== account.user?.username
			? start
			: undefined
	);
	const title = $derived(
		t(start ? 'events.editEvent' : account.admin ? 'events.addNew' : 'events.suggest')
	);
</script>

{#snippet fields()}
	<div class="form" data-testid="event-form">
		<div class="column">
			<TextField label={t('events.name')} bind:value={name} maxlength={MAX_EVENT_NAME} />
			<fieldset>
				<legend>{t('events.types')}</legend>
				{#each EVENT_TYPES as type (type)}
					<Chip pressed={types.includes(type)} onclick={() => pick(type)}
						>{t(`events.types.${type}`)}</Chip
					>
				{/each}
			</fieldset>
			<TextField
				label={t('events.site')}
				type="url"
				inputmode="url"
				bind:value={site}
				invalid={site.trim() !== '' && !siteLink}
			/>
			<div class="pair">
				<DateField
					label={t('events.first')}
					value={from}
					min={lastToday(now)}
					onChange={(value) => {
						from = value;
						if (!to || to < value) to = value;
					}}
					testid="event-first"
				/>
				<DateField
					label={t('events.last')}
					value={to}
					min={from || lastToday(now)}
					onChange={(value) => (to = value)}
					testid="event-last"
				/>
			</div>
			<Select
				label={t('events.where')}
				value={online ? 'online' : 'person'}
				options={[
					{ value: 'person', label: t('events.inPerson') },
					{ value: 'online', label: t('events.online') }
				]}
				onChange={(value) => (online = value === 'online')}
			/>
			<Combobox
				label={t('events.country')}
				value={country}
				options={countries}
				disabled={online}
				onChange={(value) => (country = value)}
				testid="event-country"
			/>
			<div class="noted">
				<TextField
					label={t('events.venue')}
					bind:value={venue}
					maxlength={MAX_EVENT_LINE}
					disabled={online}
				/>
				<p class="note">{t('events.publicOnly')}</p>
			</div>
			<TextField
				label={t('events.city')}
				bind:value={city}
				maxlength={MAX_EVENT_LINE}
				disabled={online}
			/>
			<div class="pair">
				<TextField label={t('events.price')} bind:value={tickets} maxlength={MAX_EVENT_LINE} />
				<Select
					label={t('events.ages')}
					value={ages}
					options={[
						{ value: 'none', label: t('events.notGiven') },
						...EVENT_AGES.map((value) => ({ value, label: t(`events.ages.${value}`) }))
					]}
					onChange={(value) => (ages = value)}
				/>
			</div>
		</div>
		<div class="column">
			<TextField
				label={t('events.about')}
				bind:value={about}
				multiline
				rows={5}
				maxlength={MAX_EVENT_ABOUT}
			/>
			{#if account.admin}
				<TextField
					label={t('events.quoted')}
					type="url"
					inputmode="url"
					bind:value={quoted}
					invalid={quoted.trim() !== '' && !quotedLink}
				/>
			{/if}
			<TextField
				label={t('events.conductLink')}
				type="url"
				inputmode="url"
				bind:value={conduct}
				invalid={conduct.trim() !== '' && !conductLink}
			/>
			<PublishPictures bind:chosen={pictures} bind:reading />
			<LinksField
				bind:this={linksField}
				bind:links
				bind:typed
				note={t('events.linksNote', { max: MAX_LINKS })}
			/>
		</div>
	</div>
	<p class="rule">
		{#if !asks}{t('events.rule')}{:else if asks.by}{t('events.editRule', {
				name: asks.by
			})}{:else}{t('events.editRuleUnnamed')}{/if}
	</p>
{/snippet}
{#snippet buttons()}
	<ModalActions
		onCancel={() => (open = false)}
		onConfirm={() => void save()}
		disabled={!ready}
		confirmLabel={t(start ? 'common.save' : account.admin ? 'events.add' : 'events.send')}
	/>
{/snippet}

{#if wide.current}
	<Dialog bind:open {title} size="wide" scroll actions={buttons}>{@render fields()}</Dialog>
{:else}
	<BottomSheet bind:open {title} height="92dvh">
		{@render fields()}
		<div class="sheet-actions">{@render buttons()}</div>
	</BottomSheet>
{/if}

<style>
	.form {
		display: grid;
		gap: var(--space-4) var(--space-5);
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
	fieldset {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		margin-block-end: var(--space-1);
		padding: 0;
	}
	.pair {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-3);
	}
	.noted {
		display: grid;
		gap: var(--space-1);
	}
	.rule,
	.note {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.95rem;
	}
	.rule {
		margin-block-start: var(--space-3);
	}
	.sheet-actions {
		padding-block-start: var(--space-4);
	}
</style>
