import {
	deleteStoredToken, readStoredToken, writeStoredToken
} from "@/src/authentication/TokenStorage";

/**
 * A phone short of memory closes the app while the player looks for the mailed link. What finishes the sign-in, its state and
 * its PKCE verifier, is then only in the device keychain, until it serves once or gets too old.
 */
export type SignInKey = {
	state: string; codeVerifier: string;
};

type StoredSignIn = SignInKey & { startedAt: number };

/** What Keycloak sends the app back with. */
export type SignInReturn = {
	state?: string; code?: string;
};

/** What a new start of the app finds of the sign-in it was closed on. */
export type InterruptedSignIn = {

	/** The code to finish it with, unless the player came back by themselves. */
	resume: {
		code: string; codeVerifier: string;
	} | null;
};

const STORAGE_KEY = "pending-sign-in";

/** As long as the mailed link is valid: past that, no answer can come any more. */
const LIFETIME_MS = 30 * 60_000;

/** The sign-in this very process started: its answer goes to whoever awaits it, never through here. */
let ownState: string | null = null;
let lastReturn: SignInReturn | null = null;

function parsed(stored: string | null): StoredSignIn | null {
	if (!stored) {
		return null;
	}
	try {
		const value = JSON.parse(stored) as Partial<StoredSignIn>;
		return typeof value.state === "string" && typeof value.codeVerifier === "string" && typeof value.startedAt === "number"
			? value as StoredSignIn
			: null;
	}
	catch {
		return null;
	}
}

function isLive({ startedAt }: StoredSignIn): boolean {
	const age = Date.now() - startedAt;
	return age >= 0 && age < LIFETIME_MS;
}

/** Without a keychain to write to, the sign-in still works for as long as the app stays open. */
export async function rememberSignIn(key: SignInKey): Promise<void> {
	ownState = key.state;
	lastReturn = null;
	await writeStoredToken(STORAGE_KEY, JSON.stringify({
		...key, startedAt: Date.now()
	})).catch((error: unknown): void => console.warn("The sign-in could not be kept", error));
}

export async function forgetSignIn(): Promise<void> {
	await deleteStoredToken(STORAGE_KEY).catch((error: unknown): void => console.warn("The sign-in could not be forgotten", error));
}

/** Keeps the answer the app was opened with, for the login screen to finish the sign-in. */
export function signInReturned(answer: SignInReturn): void {
	if (answer.state && answer.state !== ownState) {
		lastReturn = answer;
	}
}

/**
 * The sign-in a previous start of the app left unfinished, handed over once: whatever comes of it, nothing is kept.
 * An answer to another request than the one kept is no answer.
 */
export async function takeInterruptedSignIn(): Promise<InterruptedSignIn | null> {
	const answer = lastReturn;
	lastReturn = null;
	const kept = parsed(await readStoredToken(STORAGE_KEY).catch((): null => null));
	if (kept?.state === ownState && kept !== null) {
		return null;
	}
	if (kept) {
		await forgetSignIn();
	}
	if (!kept || !isLive(kept)) {
		return null;
	}
	return {
		resume: answer?.code && answer.state === kept.state
			? {
				code: answer.code, codeVerifier: kept.codeVerifier
			}
			: null
	};
}
