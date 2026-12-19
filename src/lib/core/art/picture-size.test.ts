import { describe, expect, it } from 'vitest';
import { dataPictureSize, isSafeDataPicture } from './picture-size.ts';

// 3 by 2 pixels in each format, as an image library writes them.
const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAFUlEQVR4nGM8wcXFwMDAwMDAxAADABByAOAp6i43AAAAAElFTkSuQmCC';
const JPEG =
	'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAMDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDgqKKK8M/VD//Z';
const WEBP_LOSSY =
	'data:image/webp;base64,UklGRjwAAABXRUJQVlA4IDAAAADQAQCdASoDAAIAAUAmJaACdLoB+AADsAD+9hNf/izkYjs83/4E78Cd+BO/8AAAAAA=';
const WEBP_LOSSLESS = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAkAAAAdQhSJXof+BiOh/AAA=';
const WEBP_EXTENDED =
	'data:image/webp;base64,UklGRl4AAABXRUJQVlA4WAoAAAAQAAAAAgAAAQAAQUxQSAcAAAAAZGRkZGRkAFZQOCAwAAAA0AEAnQEqAwACAAFAJiWgAnS6AfgAA7AA/vYTX/4s5GI7PN/+BO/AnfgTv/AAAAAA';
// The PNG above with its header claiming 20,000 pixels across.
const HUGE_PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAATiAAAAACCAIAAAASFvFNAAAAFUlEQVR4nGM8wcXFwMDAwMDAxAADABByAOAp6i43AAAAAElFTkSuQmCC';

describe('dataPictureSize', () => {
	it('reads PNG, JPEG and every kind of WebP without unpacking them', () => {
		for (const picture of [PNG, JPEG, WEBP_LOSSY, WEBP_LOSSLESS, WEBP_EXTENDED]) {
			expect(dataPictureSize(picture)).toEqual({ width: 3, height: 2 });
		}
	});

	it('has no size for SVG, GIF, a link, or a header that is not its type', () => {
		expect(dataPictureSize('data:image/svg+xml;base64,PHN2Zz4=')).toBeUndefined();
		expect(dataPictureSize('data:image/gif;base64,R0lGODlhAQABAAAAACw=')).toBeUndefined();
		expect(dataPictureSize('https://example.org/a.png')).toBeUndefined();
		expect(dataPictureSize(PNG.replace('image/png', 'image/jpeg'))).toBeUndefined();
		expect(dataPictureSize('data:image/png;base64,iVBORw0KGgo=')).toBeUndefined();
	});
});

describe('isSafeDataPicture', () => {
	it('refuses a picture that claims more than 1024 pixels a side', () => {
		expect(dataPictureSize(HUGE_PNG)).toEqual({ width: 20000, height: 2 });
		expect(isSafeDataPicture(HUGE_PNG)).toBe(false);
		expect(isSafeDataPicture(PNG)).toBe(true);
	});
});
