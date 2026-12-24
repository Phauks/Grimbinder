/** A language in its own words ("Deutsch"), so a reader finds theirs whatever the app's. */
export function languageName(language: string): string {
	const name = new Intl.DisplayNames([language], { type: 'language' }).of(language) ?? language;
	return name.charAt(0).toLocaleUpperCase(language) + name.slice(1);
}

/** Drop-down options for `languages`, by their own names in alphabetical order. */
export const languageChoices = <T extends string>(languages: readonly T[]) =>
	languages
		.map((language) => ({ value: language, label: languageName(language) }))
		.sort((a, b) => a.label.localeCompare(b.label));
