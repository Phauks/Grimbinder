import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { emptyDraft, writeListingDraft } from './listing-draft.ts';
import ListingDialog from './ListingDialog.svelte';

describe('ListingDialog', () => {
	// Opening it ran its effect until Svelte stopped it (effect_update_depth_exceeded, tester
	// report, 2026-12-20); an error nothing catches fails the run.
	it('opens with the listing as last written, and keeps what is typed', async () => {
		const draft = emptyDraft();
		draft.listing.name = 'Friday town';
		draft.listing.rules = { text: 'Be kind.', at: 1 };
		writeListingDraft(draft);
		const screen = render(ListingDialog, { open: true });
		const name = screen.getByLabelText('Name');
		await expect.element(name).toHaveValue('Friday town');
		await expect.element(screen.getByLabelText('Rules', { exact: true })).toHaveValue('Be kind.');
		await name.fill('Saturday town');
		await expect.element(name).toHaveValue('Saturday town');
	});
});
