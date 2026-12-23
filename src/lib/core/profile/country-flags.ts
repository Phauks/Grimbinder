/**
 * The countries and territories whose flags a person can show (Trevor, 2026-12-23: "Flags with an
 * emoji"). It is Unicode's own list, whole, with its English names (emoji-test.txt, version 18),
 * so the app never decides who counts: change it only when Unicode does. By Unicode's code, in
 * the order of their names (`country-names.ts`). Each has a picture in `static/data/flags/`, since many Windows
 * browsers draw a flag emoji as two letters.
 */
// prettier-ignore
export const COUNTRY_CODES = [
	'af', 'ax', 'al', 'dz', 'as', 'ad', 'ao', 'ai', 'aq', 'ag', 'ar', 'am', 'aw', 'ac',
	'au', 'at', 'az', 'bs', 'bh', 'bd', 'bb', 'by', 'be', 'bz', 'bj', 'bm', 'bt', 'bo',
	'ba', 'bw', 'bv', 'br', 'io', 'vg', 'bn', 'bg', 'bf', 'bi', 'kh', 'cm', 'ca', 'ic',
	'cv', 'bq', 'ky', 'cf', 'ea', 'td', 'cl', 'cn', 'cx', 'cp', 'cc', 'co', 'km', 'cg',
	'cd', 'ck', 'cr', 'ci', 'hr', 'cu', 'cw', 'cy', 'cz', 'dk', 'dg', 'dj', 'dm', 'do',
	'ec', 'eg', 'sv', 'gb-eng', 'gq', 'er', 'ee', 'sz', 'et', 'eu', 'fk', 'fo', 'fj', 'fi',
	'fr', 'gf', 'pf', 'tf', 'ga', 'gm', 'ge', 'de', 'gh', 'gi', 'gr', 'gl', 'gd', 'gp',
	'gu', 'gt', 'gg', 'gn', 'gw', 'gy', 'ht', 'hm', 'hn', 'hk', 'hu', 'is', 'in', 'id',
	'ir', 'iq', 'ie', 'im', 'il', 'it', 'jm', 'jp', 'je', 'jo', 'kz', 'ke', 'ki', 'xk',
	'kw', 'kg', 'la', 'lv', 'lb', 'ls', 'lr', 'ly', 'li', 'lt', 'lu', 'mo', 'mg', 'mw',
	'my', 'mv', 'ml', 'mt', 'mh', 'mq', 'mr', 'mu', 'yt', 'mx', 'fm', 'md', 'mc', 'mn',
	'me', 'ms', 'ma', 'mz', 'mm', 'na', 'nr', 'np', 'nl', 'nc', 'nz', 'ni', 'ne', 'ng',
	'nu', 'nf', 'kp', 'mk', 'mp', 'no', 'om', 'pk', 'pw', 'ps', 'pa', 'pg', 'py', 'pe',
	'ph', 'pn', 'pl', 'pt', 'pr', 'qa', 're', 'ro', 'ru', 'rw', 'ws', 'sm', 'st', 'cq',
	'sa', 'gb-sct', 'sn', 'rs', 'sc', 'sl', 'sg', 'sx', 'sk', 'si', 'sb', 'so', 'za', 'gs',
	'kr', 'ss', 'es', 'lk', 'bl', 'sh', 'kn', 'lc', 'mf', 'pm', 'vc', 'sd', 'sr', 'sj',
	'se', 'ch', 'sy', 'tw', 'tj', 'tz', 'th', 'tl', 'tg', 'tk', 'to', 'tt', 'ta', 'tn',
	'tr', 'tm', 'tc', 'tv', 'um', 'vi', 'ug', 'ua', 'ae', 'gb', 'un', 'us', 'uy', 'uz',
	'vu', 'va', 've', 'vn', 'gb-wls', 'wf', 'eh', 'ye', 'zm', 'zw'
] as const;
export type CountryCode = (typeof COUNTRY_CODES)[number];

/** A country's flag, apart from the drawn ones: "bi" is Burundi's code and Bisexual's id. */
export type CountryFlagId = `country-${CountryCode}`;

const PREFIX = 'country-';
export const COUNTRY_FLAG_IDS = COUNTRY_CODES.map((code): CountryFlagId => `${PREFIX}${code}`);

export function isCountryFlag(id: string): id is CountryFlagId {
	return COUNTRY_FLAG_IDS.some((country) => country === id);
}

/** The flag's picture, four wide and three high. */
export function countryFlagPath(id: CountryFlagId): string {
	return `/data/flags/${id.slice(PREFIX.length)}.svg`;
}
