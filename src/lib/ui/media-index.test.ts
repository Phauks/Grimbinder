import { expect, it } from 'vitest';
import { mediaChanged, mediaIndex, mediaQuietly, onMediaChanged } from './media-index.ts';

const item = { ref: 'art:a', type: 'application/json', text: '{}' };

it('tells of a change made here and forgets what it knew, but not while the account writes', async () => {
	const heard: string[] = [];
	onMediaChanged((ref) => heard.push(ref));
	mediaIndex.set(item, true);
	expect(mediaIndex.waiting('art:a')).toBe(true);

	await mediaQuietly('art:a', async () => mediaChanged('art:a'));
	expect(heard).toEqual([]);
	expect(mediaIndex.items()).toEqual([item]);

	mediaChanged('art:a');
	expect(heard).toEqual(['art:a']);
	expect(mediaIndex.get('art:a')).toBeUndefined();
});
