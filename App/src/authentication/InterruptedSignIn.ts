import {
	getLinkingURL, parse
} from "expo-linking";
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
const returnListeners = new Set<() => void>();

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
	if (!answer.state || answer.state === ownState) {
		return;
	}
	lastReturn = answer;
	for (const listener of returnListeners) {
		listener();
	}
}

/** The answer can also come once the login screen is there: the player opened the app first, then went back to the browser. */
export function onSignInReturned(listener: () => void): () => void {
	returnListeners.add(listener);
	return (): void => {
		returnListeners.delete(listener);
	};
}

function single(parameter: string | string[] | undefined): string | undefined {
	return typeof parameter === "string" ? parameter : undefined;
}

/**
 * The address the app was opened with, read from the system: Android recreates a closed app before handing it the answer, which
 * then reaches no screen.
 */
function answerOfAppAddress(): SignInReturn | null {
	const url = getLinkingURL();
	const parameters = url ? parse(url).queryParams : null;
	const state = single(parameters?.state);
	const code = single(parameters?.code);
	return state && code
		? {
			state, code
		}
		: null;
}

/**
 * The sign-in a previous start of the app left unfinished. It is handed over with its code once, then forgotten; without its
 * code it waits until it gets too old or another one starts. An answer to another request than the one kept is no answer.
 */
export async function interruptedSignIn(): Promise<InterruptedSignIn | null> {
	const answer = lastReturn ?? answerOfAppAddress();
	lastReturn = null;
	const kept = parsed(await readStoredToken(STORAGE_KEY).catch((): null => null));
	if (!kept || kept.state === ownState) {
		return null;
	}
	if (!isLive(kept)) {
		await forgetSignIn();
		return null;
	}
	if (!answer?.code || answer.state !== kept.state) {
		return { resume: null };
	}
	await forgetSignIn();
	return { resume: {
		code: answer.code, codeVerifier: kept.codeVerifier
	} };
}
