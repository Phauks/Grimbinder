import { describe, expect, it } from 'vitest';
import type { ConverterFile } from '#lib/core/converters/converter-file.ts';
import { libraryConverters } from '#lib/features/converters/library-converters.svelte.ts';
import { LibraryContents } from './library-contents.svelte.ts';
import { converterKey } from './library-items.ts';
import { removeItem } from './remove-item.ts';

describe('deleting a Library item by its key', () => {
	it('deletes a converter, which Select several used to leave', async () => {
		const converter = {
			kind: 'converter',
			format: 1,
			id: 'a-to-b',
			name: 'A to B',
			from: 'A',
			to: { id: 'b', name: 'B' },
			pairs: []
		} as unknown as ConverterFile;
		libraryConverters.add(converter);
		await removeItem(converterKey('a-to-b'), new LibraryContents(() => undefined));
		expect(libraryConverters.get('a-to-b')).toBeUndefined();
	});
});
