/** What the page and the sealed reader of a PDF say to each other (pdf-box.ts, pdf-reader.ts). */

/** A page's size as it is read, in points. */
export interface PageSize {
	width: number;
	height: number;
}

/** Some words in a line, where they are on a page that is 1 wide. */
export interface PageWords {
	text: string;
	x: number;
	/** Of its top. */
	y: number;
	width: number;
	height: number;
	/** Turned by so many degrees clockwise. */
	turn?: number;
	/** The line ends after it. */
	ends?: true;
}

/** A file the reader needs of our own (data-files.ts). */
export type DataKind = 'cMapUrl' | 'standardFontDataUrl' | 'wasmUrl';

export type ToReader =
	| { type: 'open'; file: ArrayBuffer }
	/** Draws a page so many pixels wide, as picture `id`. */
	| { type: 'draw'; id: number; page: number; width: number }
	| { type: 'stop'; id: number }
	| { type: 'words'; page: number }
	/** What it asked for; without `bytes`, there is none. */
	| { type: 'data'; id: number; bytes?: ArrayBuffer };

export type FromReader =
	| { type: 'opened'; pages: PageSize[] }
	| { type: 'failed'; why: 'locked' | 'broken' }
	| { type: 'drawn'; id: number; picture?: ImageBitmap }
	| { type: 'words'; page: number; words: PageWords[] }
	| { type: 'needs'; id: number; kind: DataKind; name: string };
