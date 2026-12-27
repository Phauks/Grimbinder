import { describe, expect, it } from 'vitest';
import {
	liveNews,
	newsFiles,
	newsId,
	paragraphs,
	readSaveNews,
	savedNews,
	unseenNews,
	waitingNews,
	type AdminNewsPost
} from './news.ts';

const FILE = '0123456789abcdef0123456789abcdef';
const post = (id: string, at: number | null): AdminNewsPost => ({ id, title: id, text: 'x', at });

describe('what an admin sends', () => {
	const good = { title: ' Hello ', text: 'One\r\n\r\nTwo', at: 'now' };

	it('is read, with its files', () => {
		expect(readSaveNews(good)).toEqual({ title: 'Hello', text: 'One\n\nTwo', at: 'now' });
		const video = { file: `${FILE}.mp4`, seconds: 59.6, captions: `${FILE}.vtt` };
		expect(readSaveNews({ ...good, video, picture: `${FILE}.jpg`, at: null })).toMatchObject({
			at: null,
			video: { ...video, seconds: 60 },
			picture: `${FILE}.jpg`
		});
	});

	it.each([
		['no title', { title: ' ' }],
		['no text', { text: '' }],
		['no time', { at: undefined }],
		['a time in words', { at: 'tomorrow' }],
		['another kind of file', { picture: `${FILE}.mp4` }],
		['a file elsewhere', { video: { file: 'https://example.com/a.mp4', seconds: 1 } }],
		['a video without its length', { video: { file: `${FILE}.mp4` } }],
		['an id that isn’t one', { id: '../posts' }]
	])('is refused with %s', (_, wrong) => {
		expect(readSaveNews({ ...good, ...wrong })).toBeUndefined();
	});
});

it('names a post after its title, numbered when taken', () => {
	expect(newsId('Version 1.0 is here!', [])).toBe('version-1-0-is-here');
	expect(newsId('It’s café time', [])).toBe('its-cafe-time');
	expect(newsId('Hello', ['hello', 'hello-2'])).toBe('hello-3');
	expect(newsId('你好', [])).toBe('post');
	expect(newsId('a'.repeat(59) + ' b', [])).toBe('a'.repeat(59));
});

it('shows a post once its time has passed, and keeps the rest for the admins', () => {
	const posts = [post('old', 10), post('draft', null), post('late', 90), post('soon', 60)];
	expect(liveNews(posts, 59).map(({ id }) => id)).toEqual(['old']);
	expect(waitingNews(posts, 59).map(({ id }) => id)).toEqual(['soon', 'late', 'draft']);
	expect(liveNews(posts, 60).map(({ id }) => id)).toEqual(['soon', 'old']);
});

describe('saving', () => {
	const content = { title: 'New', text: 'Words' };

	it('adds one, live now, on a date or as a draft', () => {
		const at = (time: 'now' | number | null) =>
			savedNews([], { ...content, at: time }, 100)?.[0].at;
		expect([at('now'), at(500), at(null)]).toEqual([100, 500, null]);
	});

	it('changes one, keeping its link and the day it went live', () => {
		const posts = [post('a', 10), post('b', 500)];
		expect(savedNews(posts, { ...content, id: 'a', at: 'now' }, 100)?.[0]).toEqual({
			...content,
			id: 'a',
			at: 10
		});
		expect(savedNews(posts, { ...content, id: 'b', at: 'now' }, 100)?.[1].at).toBe(100);
	});

	it('changes nothing when the post is gone', () => {
		expect(savedNews([], { ...content, id: 'a', at: 'now' }, 100)).toBeUndefined();
	});
});

it('lists a post’s files', () => {
	const video = { file: 'v', seconds: 1, small: 's' };
	expect(newsFiles({ title: '', text: '', video, picture: 'p' })).toEqual(['v', 's', 'p']);
	expect(newsFiles({ title: '', text: '' })).toEqual([]);
});

it('splits its text at empty lines', () => {
	expect(paragraphs('One\nstill\n\n\n Two \n\n')).toEqual(['One\nstill', 'Two']);
});

it('marks what is new since the last visit, and one on a new device', () => {
	const posts = [{ at: 30 }, { at: 20 }, { at: 10 }];
	expect([undefined, 10, 30].map((seen) => unseenNews(posts, seen))).toEqual([1, 2, 0]);
	expect(unseenNews([], undefined)).toBe(0);
});
