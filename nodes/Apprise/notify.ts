export type Destination = { url: string; label: string };
export type SendResult = { ok: true } | { ok: false; reason: string };

/** Split the credential's destination list. Errors give the position, never the entry: it is a secret. */
export function parseDestinations(raw: string): Destination[] {
	const urls = raw.split(/[\s,]+|;(?=[a-z][a-z0-9]*:\/\/)/i).filter((url) => url !== '');
	if (urls.length === 0) throw new Error('No destination URL in the credential');
	return urls.map((url, index) => {
		const scheme = /^([a-z][a-z0-9]*):\/\/.+/i.exec(url)?.[1];
		if (scheme === undefined) {
			throw new Error(
				`Destination #${index + 1} is not an Apprise URL (expected service://…, with %2C for a comma)`,
			);
		}
		return { url, label: `#${index + 1} (${scheme.toLowerCase()})` };
	});
}

/** Read apprise-api's answer to POST /notify/ for one destination. */
export function interpretResponse(statusCode: number, body: unknown): SendResult {
	const isJson = typeof body === 'object' && body !== null;
	if (statusCode === 200) {
		return isJson
			? { ok: true }
			: { ok: false, reason: 'The server did not answer in JSON: check the server URL' };
	}
	const { error, details } = (isJson ? body : {}) as { error?: unknown; details?: unknown };
	// details: [level, time, message] log lines of this delivery
	const problems = (Array.isArray(details) ? details : [])
		.filter((line) => Array.isArray(line) && line[0] !== 'INFO' && line[0] !== 'DEBUG')
		.map((line) => String(line[2]));
	if (problems.length > 0) return { ok: false, reason: problems.join(' ') };
	if (typeof error !== 'string' || error === '') {
		return { ok: false, reason: `Apprise answered HTTP ${statusCode}` };
	}
	if (error.includes('no valid URLs')) {
		return { ok: false, reason: 'Invalid URL, or service not allowed by the Apprise server' };
	}
	return { ok: false, reason: error };
}
