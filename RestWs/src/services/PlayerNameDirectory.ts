import { keycloakConfig } from "../index";
import { KeycloakUtils } from "../../../Lib/src/keycloak/KeycloakUtils";
import { KeycloakUser } from "../../../Lib/src/keycloak/KeycloakUser";
import { CrowniclesLogger } from "../../../Lib/src/logs/CrowniclesLogger";
import { PlayerSearchLimits } from "../constants/PlayerSearchLimits";

/** All that is kept of an account: neither its email nor its Discord identity ever stays in memory. */
type NamedAccount = {
	keycloakId: string;
	searchableName: string;
};

/** How well a name answers a search, best first. */
const MATCHES = {
	EXACT: 0,
	START: 1,
	INSIDE: 2
} as const;

/** Case and accents do not matter to whoever types a name on a phone. */
function toSearchable(name: string): string {
	return name.normalize("NFD").replaceAll(/\p{Diacritic}/gu, "")
		.toLowerCase()
		.trim();
}

/** The login of an account without a game name is left out: it can hold its Discord ID. */
function toNamedAccounts(users: KeycloakUser[]): NamedAccount[] {
	return users.flatMap(user => {
		const name = user.attributes?.gameUsername?.[0];
		return name
			? [
				{
					keycloakId: user.id, searchableName: toSearchable(name)
				}
			]
			: [];
	});
}

function matchOf(searchableName: string, search: string): number | null {
	if (searchableName === search) {
		return MATCHES.EXACT;
	}
	const index = searchableName.indexOf(search);
	if (index < 0) {
		return null;
	}
	return index === 0 ? MATCHES.START : MATCHES.INSIDE;
}

function bestMatches(accounts: NamedAccount[], search: string): NamedAccount[] {
	return accounts
		.flatMap(account => {
			const match = matchOf(account.searchableName, search);
			return match === null
				? []
				: [
					{
						account, match
					}
				];
		})
		.sort((a, b) => a.match - b.match || a.account.searchableName.localeCompare(b.account.searchableName))
		.slice(0, PlayerSearchLimits.MAX_CANDIDATES)
		.map(({ account }) => account);
}

async function readEveryName(): Promise<NamedAccount[]> {
	// By account: one created while the pages are read shifts the next ones
	const accounts = new Map<string, NamedAccount>();
	let users: KeycloakUser[];
	let first = 0;
	do {
		const page = await KeycloakUtils.getUsersPage(keycloakConfig, first, PlayerSearchLimits.PAGE_SIZE);
		if (page.isError) {
			throw new Error("Player names unavailable");
		}
		({ users } = page.payload);
		for (const account of toNamedAccounts(users)) {
			accounts.set(account.keycloakId, account);
		}
		first += PlayerSearchLimits.PAGE_SIZE;
	} while (users.length >= PlayerSearchLimits.PAGE_SIZE);
	return [...accounts.values()];
}

/**
 * The names of the players, kept in memory because Keycloak can only find one that is typed in full: its partial search
 * covers logins and emails, which must not be searchable.
 */
export abstract class PlayerNameDirectory {
	private static accounts: NamedAccount[] | null = null;

	private static readAt = 0;

	private static reading: Promise<NamedAccount[]> | null = null;

	public static warmUp(): void {
		PlayerNameDirectory.read().catch(error => CrowniclesLogger.errorWithObj("The names of the players could not be read", error));
	}

	/**
	 * The accounts whose name holds the text, best match first
	 * @param text
	 */
	public static async search(text: string): Promise<string[]> {
		const search = toSearchable(text);
		if (!search) {
			return [];
		}
		const matches = bestMatches(await PlayerNameDirectory.known(), search);
		const newcomers = matches[0]?.searchableName === search ? [] : await PlayerNameDirectory.findNewcomers(text);
		return [...new Set([...newcomers, ...matches].map(account => account.keycloakId))];
	}

	/** Names already read are served even when they are getting old, while they are read again. */
	private static known(): Promise<NamedAccount[]> {
		if (!PlayerNameDirectory.accounts) {
			return PlayerNameDirectory.read();
		}
		if (Date.now() - PlayerNameDirectory.readAt >= PlayerSearchLimits.NAMES_LIFETIME) {
			PlayerNameDirectory.warmUp();
		}
		return Promise.resolve(PlayerNameDirectory.accounts);
	}

	private static read(): Promise<NamedAccount[]> {
		PlayerNameDirectory.reading ??= readEveryName()
			.then(accounts => {
				PlayerNameDirectory.accounts = accounts;
				PlayerNameDirectory.readAt = Date.now();
				return accounts;
			})
			.finally(() => {
				PlayerNameDirectory.reading = null;
			});
		return PlayerNameDirectory.reading;
	}

	/** Someone who joined since the names were read is found by their whole name; failing to look for them hides no one else. */
	private static async findNewcomers(text: string): Promise<NamedAccount[]> {
		const found = await KeycloakUtils.getUsersByGameUsername(keycloakConfig, text.trim(), PlayerSearchLimits.MAX_CANDIDATES);
		return found.isError ? [] : toNamedAccounts(found.payload.users);
	}
}
