/** Words the app says itself about someone, who then has that job or gave that support. */
const ROLES =
	/^(owner|admin|administrator|mod|moderator|staff|team|support|supporter|official|developer|dev|pro|host|storyteller)s?$/;
/** Whether a word would pass for a role here, such as "Site Admin". */
export const looksLikeRole = (word: string): boolean =>
	word
		.normalize('NFKD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.split(/[^\p{L}\p{N}]+/u)
		.some((part) => ROLES.test(part));
