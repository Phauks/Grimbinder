/** Ten letters no other test has, for a name or code: none of them spell a word the app stops. */
export const randomLetters = (): string =>
	Array.from(
		crypto.getRandomValues(new Uint8Array(10)),
		(byte) => 'bdhjkmpqrtvwxz'[byte % 14]
	).join('');
