import { expect, it } from 'vitest';
import { steamItem } from './steam-game.ts';

it.each([
	'https://steamcommunity.com/sharedfiles/filedetails/?id=3385562324',
	'https://steamcommunity.com/workshop/filedetails/?id=3385562324&searchtext=gang',
	' http://www.steamcommunity.com/sharedfiles/filedetails?l=german&id=3385562324 ',
	'steamcommunity.com/sharedfiles/filedetails/?id=3385562324'
])('finds the item in %s', (link) => expect(steamItem(link)).toBe('3385562324'));

it.each([
	'',
	'3385562324',
	'https://steamcommunity.com/app/286160/workshop/',
	'https://steamcommunity.com/sharedfiles/filedetails/?id=abc',
	'https://steamcommunity.com.example.org/sharedfiles/filedetails/?id=3385562324',
	'{"SaveName":"The Frozen Inn"}'
])('finds none in %j', (link) => expect(steamItem(link)).toBeUndefined());
