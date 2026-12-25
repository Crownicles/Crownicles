import {
	asMinutes, minutesToMilliseconds
} from "../../../Lib/src/utils/TimeUtils";

export abstract class PlayerSearchLimits {
	/** Searches a player can make in a row: an app sends one at each pause in the typing */
	static readonly RESERVE = 15;

	/** Searches given back per second once some were made */
	static readonly PER_SECOND = 0.5;

	/** A player who stopped searching for this long has their whole reserve back: nothing is left to remember */
	static readonly FORGET_AFTER = minutesToMilliseconds(asMinutes(1));

	/** Names whose accounts are handed to Core, which drops those who never played */
	static readonly MAX_CANDIDATES = 50;

	/** Names read from Keycloak at once */
	static readonly PAGE_SIZE = 500;

	/** Age from which the names are read again, at the next search */
	static readonly NAMES_LIFETIME = minutesToMilliseconds(asMinutes(15));
}
