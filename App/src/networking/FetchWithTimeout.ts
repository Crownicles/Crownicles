export const REST_TIMEOUT_MS = 15_000;

/** A network that swallows packets never answers nor fails on its own: every request gives up after a while. */
export async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = REST_TIMEOUT_MS): Promise<Response> {
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), timeoutMs);
	try {
		return await fetch(url, {
			...init, signal: controller.signal
		});
	}
	finally {
		clearTimeout(timeout);
	}
}
