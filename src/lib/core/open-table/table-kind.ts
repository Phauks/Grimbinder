/** Knows a table's file by its kind, apart from table-file.ts, whose reader most screens never need. */
import { isObject } from '../data/validate.ts';

export const TABLE_KIND = 'table';

export const isSavedTable = (json: unknown): boolean => isObject(json) && json.kind === TABLE_KIND;
