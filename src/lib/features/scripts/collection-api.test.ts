import { describe, expect, it } from 'vitest';
import { collectionHeadingUrl, readCollectionDoc, readCollectionList } from './collection-api.ts';
import { CAROUSEL_COLLECTION } from './site-addresses.ts';

const ID = '1AVrIxWsrBMlATsoU-2M5X03jGeBaJYJb';

describe('script collections', () => {
	it('takes only the links to each script’s JSON, once each, in the doc’s order', () => {
		const html = `
			<h2 class="c4" id="h.gnrzqiid7k9x"><span>Contempt</span></h2>
			<p><a href="https://drive.google.com/file/d/${ID}/view"><span>Script JSON</span></a>
			<a href="https://drive.google.com/file/d/1d-ToSIRLvPfyQgwGX_rdSjfNwbigX1tH/view">Script PDF</a></p>
			<h2 id="h.second1"><span>Devout Theists</span></h2>
			<p><a href="https://drive.google.com/open?id=1_rxIlqzJnLgME8GTt3aFTrdQd9dhD41O">Script JSON</a>
			<a href="https://drive.google.com/file/d/${ID}/view">Script JSON</a></p>`;
		// Each with the heading it sits under, so it links to its own section of the doc.
		// The PDF beside it goes to Print as a link.
		expect(readCollectionDoc(html)).toEqual([
			{
				fileId: ID,
				heading: 'h.gnrzqiid7k9x',
				title: 'Contempt',
				pdf: '1d-ToSIRLvPfyQgwGX_rdSjfNwbigX1tH'
			},
			{ fileId: '1_rxIlqzJnLgME8GTt3aFTrdQd9dhD41O', heading: 'h.second1', title: 'Devout Theists' }
		]);
		expect(collectionHeadingUrl(CAROUSEL_COLLECTION, 'h.gnrzqiid7k9x')).toBe(
			'https://docs.google.com/document/d/1U_OQJQXyp5p0yuRaqqd44zWwQYRjvrql9D-4xIogQK4/edit#heading=h.gnrzqiid7k9x'
		);
	});

	it('reads each heading’s text, entities decoded, as the script’s listed name', () => {
		const html = `<h2 id="h.abc"><span>Harold Holt&#39;s</span> <span>Revenge</span></h2>
			<p><a href="https://drive.google.com/file/d/${ID}/view">Script JSON</a></p>`;
		expect(readCollectionDoc(html)).toEqual([
			{ fileId: ID, heading: 'h.abc', title: "Harold Holt's Revenge" }
		]);
	});

	it('checks the Worker’s answer', () => {
		const page = collectionHeadingUrl(CAROUSEL_COLLECTION, 'h.a');
		expect(
			readCollectionList({
				scripts: [{ link: 'x', page, json: [] }, { link: 1 }, { link: 'y', json: [] }]
			})
		).toEqual([
			{ link: 'x', page, json: [] },
			// Cached before pages were sent: the doc itself.
			{ link: 'y', page: collectionHeadingUrl(CAROUSEL_COLLECTION), json: [] }
		]);
		expect(readCollectionList({})).toBeUndefined();
		// A PDF is kept only when it is a Drive link.
		const pdf = `https://drive.google.com/file/d/${ID}/view`;
		expect(
			readCollectionList({
				scripts: [
					{ link: 'x', page, json: [], pdf },
					{ link: 'y', page, json: [], pdf: 'https://example.com/a.pdf' }
				]
			})
		).toEqual([
			{ link: 'x', page, json: [], pdf },
			{ link: 'y', page, json: [] }
		]);
	});

	it('reads the links from the doc’s mobile view, where hrefs are escaped', () => {
		const html = `<p><a href="https://www.google.com/url?q=https://drive.google.com/file/d/${ID}/view?usp%3Dsharing&amp;sa=D&amp;source=editors&amp;ust=1&amp;usg=x" class="c3">Script JSON</a></p>`;
		expect(readCollectionDoc(html)).toEqual([{ fileId: ID }]);
	});
});
