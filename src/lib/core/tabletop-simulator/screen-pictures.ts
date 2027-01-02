/** The pictures a table's own screens use, by the names their XML gives them. */
import { objects, pictureLink, type Json } from './save-json.ts';

/** The link of each, by its name, as a file or a script lists them (`CustomUIAssets`). */
export const assetsOf = (raw: unknown): Map<string, string> =>
	new Map(
		objects(raw).flatMap((one): [string, string][] => {
			const link = pictureLink(one.URL ?? one.url);
			return link ? [[String(one.Name ?? one.name ?? ''), link]] : [];
		})
	);

/** The links of all of them in a table's file, for the room to have a copy of each. */
export function screenPictures(json: Json): string[] {
	const links = new Set<string>();
	const look = (own: Json) => {
		if (typeof own.XmlUI === 'string' && own.XmlUI.trim())
			for (const link of assetsOf(own.CustomUIAssets).values()) links.add(link);
		for (const inside of [...objects(own.ObjectStates), ...objects(own.ContainedObjects)])
			look(inside);
	};
	look(json);
	return [...links];
}
