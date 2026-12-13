const maxBodyBytes = 32 * 1024;
const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
const sites = new Map([
	['https://teluis.com', 'teluis'],
	['https://chiisoku.com', 'ちいそく'],
	['https://cook.teluis.com', 'teluis cook'],
	['https://qaaix.com', 'QAAIX'],
	['https://tavi-navi.net', 'tavi-navi'],
	['https://biz.teluis.com', 'telubiz'],
	['https://tech.teluis.com', 'teluis tech'],
	['https://yomileeblog.com', 'よみとく'],
]);

async function readFields(request) {
	const reader = request.body?.getReader();
	if (!reader) return null;

	const decoder = new TextDecoder('utf-8', { fatal: true });
	let bytes = 0;
	let body = '';
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;

			bytes += value.byteLength;
			if (bytes > maxBodyBytes) {
				await reader.cancel();
				return null;
			}
			body += decoder.decode(value, { stream: true });
		}
		return new URLSearchParams(body + decoder.decode());
	} catch {
		return null;
	} finally {
		reader.releaseLock();
	}
}

export default {
	async fetch(request, env) {
		const origin = request.headers.get('Origin');
		const site = sites.get(origin);
		const headers = { 'Cache-Control': 'no-store', Vary: 'Origin' };
		if (site) {
			headers['Access-Control-Allow-Origin'] = origin;
		}

		const respond = (status, code) => Response.json(
			code ? { ok: false, code } : { ok: true },
			{ status, headers },
		);

		if (new URL(request.url).pathname !== '/contact') return respond(404, 'not_found');
		if (request.method !== 'POST') {
			headers.Allow = 'POST';
			return respond(405, 'method_not_allowed');
		}
		if (!site) return respond(403, 'forbidden_origin');
		if (request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/x-www-form-urlencoded') {
			return respond(415, 'unsupported_content_type');
		}
		if (!env.TURNSTILE_SECRET_KEY || !env.CONTACT_FROM || !env.CONTACT_TO || !env.EMAIL) {
			return respond(503, 'unavailable');
		}

		const fields = await readFields(request);
		const name = fields?.get('name')?.trim();
		const email = fields?.get('email')?.trim();
		const message = fields?.get('message')?.trim();
		const token = fields?.get('cf-turnstile-response');
		if (!name || name.length > 100 || !email || email.length > 254 || !emailPattern.test(email)
			|| !message || message.length > 3000 || !token || token.length > 2048) {
			return respond(400, 'invalid_input');
		}

		try {
			const verify = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
				method: 'POST',
				body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token }),
				signal: AbortSignal.timeout(10000),
			});
			if (!verify.ok) return respond(503, 'unavailable');

			const challenge = await verify.json();
			if (challenge.success !== true || challenge.hostname !== new URL(origin).hostname || challenge.action !== 'contact') {
				return respond(403, 'verification_failed');
			}

			await env.EMAIL.send({
				from: env.CONTACT_FROM,
				to: env.CONTACT_TO,
				replyTo: email,
				subject: `[${site}] お問い合わせ`,
				text: `お名前: ${name}\n返信先: ${email}\n\n${message}`,
			});
			return respond(200);
		} catch {
			console.error('Contact form delivery failed');
			return respond(503, 'unavailable');
		}
	},
};
