/** Guest codes: the `c` of every personal link. */

/** No 0/O or 1/I/L, so a code read aloud or typed from a screenshot can't be misread. */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 6;

/** Codes are case-insensitive in links and stored upper-case. */
export const normalizeCode = (s: string | null | undefined): string =>
	(s ?? "").replace(/[^a-z0-9]/gi, "").toUpperCase();

/** A random code such as K7Q2M9. The database's unique index catches the rare repeat. */
export const newGuestCode = (): string => {
	// Bytes at or above the largest multiple of the alphabet size are skipped, so every
	// character is equally likely.
	const limit = 256 - (256 % CODE_ALPHABET.length);
	let code = "";
	while (code.length < CODE_LENGTH) {
		for (const b of crypto.getRandomValues(new Uint8Array(CODE_LENGTH))) {
			if (b < limit && code.length < CODE_LENGTH) code += CODE_ALPHABET[b % CODE_ALPHABET.length];
		}
	}
	return code;
};
