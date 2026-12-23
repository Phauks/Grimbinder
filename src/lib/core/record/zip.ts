/**
 * A zip file of files kept as they are (no compression: sound and video are compressed
 * already), for a recording's owner to save to their own computer. Written from the zip
 * format's published description (PKWARE APPNOTE): a local header before each file, then a
 * central directory and its end record. Each file and the whole stay under 4 GB, as zip without
 * its 64-bit extension allows.
 */

export interface ZipEntry {
	/** The path inside the zip, with `/` between folders. */
	name: string;
	data: Uint8Array<ArrayBuffer>;
	modified: Date;
}

const LIMIT = 0xffff_ffff;

const CRC_TABLE = (() => {
	const table = new Uint32Array(256);
	for (let n = 0; n < 256; n++) {
		let c = n;
		for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb8_8320 ^ (c >>> 1) : c >>> 1;
		table[n] = c >>> 0;
	}
	return table;
})();

/** The CRC-32 a zip keeps of each file. */
export function crc32(data: Uint8Array): number {
	let crc = 0xffff_ffff;
	for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
	return (crc ^ 0xffff_ffff) >>> 0;
}

/** A date and time as a zip keeps them: two-second steps, from 1980. */
function dosTime(at: Date): { time: number; date: number } {
	const year = Math.max(1980, at.getFullYear());
	return {
		time: (at.getHours() << 11) | (at.getMinutes() << 5) | Math.floor(at.getSeconds() / 2),
		date: ((year - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate()
	};
}

/** The zip's bytes, in pieces to join (a Blob takes them as they are). */
export function zipStored(entries: readonly ZipEntry[]): Uint8Array<ArrayBuffer>[] {
	const encoder = new TextEncoder();
	const parts: Uint8Array<ArrayBuffer>[] = [];
	const central: Uint8Array<ArrayBuffer>[] = [];
	let offset = 0;
	for (const entry of entries) {
		const name = new Uint8Array(encoder.encode(entry.name));
		const crc = crc32(entry.data);
		const size = entry.data.length;
		const { time, date } = dosTime(entry.modified);
		if (size > LIMIT || offset > LIMIT) throw new RangeError('Too big for a zip file');

		const local = new DataView(new ArrayBuffer(30));
		local.setUint32(0, 0x0403_4b50, true);
		local.setUint16(4, 20, true); // version needed: 2.0
		local.setUint16(6, 0x0800, true); // names are UTF-8
		local.setUint16(8, 0, true); // stored
		local.setUint16(10, time, true);
		local.setUint16(12, date, true);
		local.setUint32(14, crc, true);
		local.setUint32(18, size, true);
		local.setUint32(22, size, true);
		local.setUint16(26, name.length, true);
		local.setUint16(28, 0, true);

		const record = new DataView(new ArrayBuffer(46));
		record.setUint32(0, 0x0201_4b50, true);
		record.setUint16(4, 20, true); // made by: 2.0
		record.setUint16(6, 20, true);
		record.setUint16(8, 0x0800, true);
		record.setUint16(10, 0, true);
		record.setUint16(12, time, true);
		record.setUint16(14, date, true);
		record.setUint32(16, crc, true);
		record.setUint32(20, size, true);
		record.setUint32(24, size, true);
		record.setUint16(28, name.length, true);
		record.setUint32(42, offset, true);

		parts.push(new Uint8Array(local.buffer), name, entry.data);
		central.push(new Uint8Array(record.buffer), name);
		offset += 30 + name.length + size;
	}
	const centralSize = central.reduce((sum, part) => sum + part.length, 0);
	if (offset + centralSize > LIMIT || entries.length > 0xffff)
		throw new RangeError('Too big for a zip file');
	const end = new DataView(new ArrayBuffer(22));
	end.setUint32(0, 0x0605_4b50, true);
	end.setUint16(8, entries.length, true);
	end.setUint16(10, entries.length, true);
	end.setUint32(12, centralSize, true);
	end.setUint32(16, offset, true);
	return [...parts, ...central, new Uint8Array(end.buffer)];
}
