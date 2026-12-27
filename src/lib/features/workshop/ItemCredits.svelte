<script lang="ts">
	import { withProfile, type CreditedAccount } from '#lib/core/workshop/credited-accounts.ts';
	import {
		creditableParts,
		creditsByWork,
		groupOf,
		picturePlace,
		type Contributor,
		type PartCredits
	} from '#lib/core/workshop/item-credits.ts';
	import { picturePath } from '#lib/core/workshop/workshop-pictures.ts';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { partPicture } from '#lib/features/credits/credit-rows.ts';
	import CreditNames from '#lib/features/credits/CreditNames.svelte';
	import { workName } from '#lib/features/credits/credit-text.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import PictureDialog from './PictureDialog.svelte';
	import YourCredit from './YourCredit.svelte';
	import { fetchItemFile } from './workshop-api.ts';

	/**
	 * Who made an item, by what they did (Trevor, 2026-12-26, "Credit every part, as drawn"): each
	 * person once for each kind of work, with the parts they did it on, and an artist's pictures,
	 * which open full size. An item that credits nobody has no section.
	 */
	interface Props {
		item: WorkshopItem;
		hidden: boolean;
		/** Whose account each name is. */
		accounts: readonly CreditedAccount[];
		/** The reader accepted being credited here, and may take it back. */
		you: boolean;
		onChanged: () => Promise<void>;
	}
	let { item, hidden, accounts, you, onChanged }: Props = $props();

	/** The credits of what the item still has: a picture taken out leaves its own behind. */
	const credits = $derived.by(() => {
		const pictures = [item.logo, ...(item.pictures ?? [])].flatMap((hash) =>
			hash ? [picturePlace(hash)] : []
		);
		return (item.credits ?? []).filter(
			({ place }) => groupOf(place) !== 'pictures' || pictures.includes(place)
		);
	});
	const work = $derived(creditsByWork(credits));

	/** The pictures the item's file holds, by their place; read once the page is up. */
	let inFile = $state.raw<ReadonlyMap<string, string | undefined>>(new Map());
	const needsFile = $derived(
		!hidden &&
			credits.some(
				({ place, people }) =>
					!['item', 'pictures', 'sounds'].includes(groupOf(place) ?? 'item') &&
					people.some((credit) => credit.work === 'art')
			)
	);
	$effect(() => {
		const { id, kind } = item;
		if (!needsFile) return;
		void fetchItemFile(id)
			.then(({ file }) => {
				if (id !== item.id) return;
				const parts = creditableParts(kind, file);
				inFile = new Map(parts.map((part) => [part.place, partPicture(part)]));
			})
			// The names stay; Add to Library says what went wrong.
			.catch(() => undefined);
	});

	const isIcon = (place: string) => ['characters', 'art'].includes(groupOf(place) ?? '');
	const isLogo = (place: string) => item.logo !== undefined && place === picturePlace(item.logo);
	const pictureOf = (place: string) =>
		groupOf(place) === 'pictures'
			? picturePath(item.id, place.slice('pictures.'.length))
			: inFile.get(place);

	/** What someone did it on: an artist's pictures counted, as they show beside, else each by name. */
	function on({ parts, details }: Contributor, art: boolean): string {
		const names = parts.flatMap(({ name }) => name ?? []);
		if (!art) return [...details, names.join(', ')].filter(Boolean).join(' · ');
		const places = parts.map(({ place }) => place);
		const icons = places.filter(isIcon).length;
		const pictures = places.filter((place) => !isIcon(place) && !isLogo(place)).length;
		return [
			...details,
			places.some(isLogo) ? t('workshop.pictures.logo') : '',
			icons ? t('credits.icons', { count: icons }) : '',
			pictures ? t('credits.pictures', { count: pictures }) : ''
		]
			.filter(Boolean)
			.join(' · ');
	}

	let open = $state(false);
	let shown = $state.raw<PartCredits>();
	const artists = $derived(
		(shown?.people ?? [])
			.filter((credit) => credit.work === 'art')
			.map((person) => withProfile(accounts, person))
	);
</script>

{#if work.length}
	<PageSection title={t('credits.title')}>
		<dl data-testid="item-credits">
			{#each work as { work: did, people } (did)}
				{@const art = did === 'art'}
				<div class="row">
					<dt>{workName(did)}</dt>
					<dd class:art>
						{#each people as person (person.name)}
							{@const note = on(person, art)}
							<div class="person">
								<span class="who">
									<span class="name"><CreditNames people={[withProfile(accounts, person)]} /></span>
									{#if note}<span class="note">{note}</span>{/if}
								</span>
								{#if art && person.parts.length}
									<span class="strip">
										{#each person.parts as part (part.place)}
											{@const src = pictureOf(part.place)}
											<button
												type="button"
												class:icon={isIcon(part.place)}
												aria-label={part.name}
												disabled={!src}
												onclick={() => {
													shown = part;
													open = true;
												}}
												>{#if src}<img {src} alt="" loading="lazy" draggable="false" />{/if}</button
											>
										{/each}
									</span>
								{/if}
							</div>
						{/each}
					</dd>
				</div>
			{/each}
		</dl>
		{#if you}<YourCredit {item} {onChanged} />{/if}
	</PageSection>
	<PictureDialog
		bind:open
		name={shown?.name ?? ''}
		src={shown && pictureOf(shown.place)}
		people={artists}
	/>
{/if}

<style>
	dl {
		margin: 0;
	}
	.row {
		display: grid;
		grid-template-columns: 8rem minmax(0, 1fr);
		gap: var(--space-1) var(--space-3);
		padding-block: var(--space-3);
		border-bottom: var(--card-border);
	}
	dt,
	.note {
		color: var(--on-surface-muted);
	}
	dd {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2) var(--space-5);
		min-width: 0;
		margin: 0;
	}
	.art {
		display: grid;
		gap: var(--space-3);
	}
	.art .person {
		display: grid;
		grid-template-columns: 10rem minmax(0, 1fr);
		align-items: center;
		gap: var(--space-2) var(--space-3);
	}
	.who {
		display: grid;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.name {
		color: var(--heading);
	}
	.note {
		font-size: 0.9em;
	}
	.strip {
		display: flex;
		gap: var(--space-2);
		overflow-x: auto;
	}
	button {
		flex: none;
		min-width: var(--tap-target);
		height: 3.2rem;
		padding: 0;
		border: var(--card-border);
		border-radius: var(--radius-md);
		background: var(--artwork-ground);
		overflow: hidden;
		cursor: pointer;
	}
	img {
		display: block;
		height: 100%;
	}
	.icon {
		width: 3.2rem;
	}
	.icon img {
		width: 100%;
		padding: 0.3rem;
		box-sizing: border-box;
		object-fit: contain;
	}
	@media (max-width: 40rem) {
		.row,
		.art .person {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
