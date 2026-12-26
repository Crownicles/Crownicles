export abstract class WebSocketConstants {
	/**
	 * Purge closed connections interval in milliseconds
	 */
	static readonly PURGE_INTERVAL = 30000;

	/**
	 * Ping interval in milliseconds: a socket silent for two of them is closed
	 */
	static readonly HEARTBEAT_INTERVAL = 30000;

	/**
	 * How many messages a socket may send while its token is being checked: the app sends its whole queue as soon as it connects
	 */
	static readonly MAX_HELD_MESSAGES = 32;

	/**
	 * How much a socket may send while its token is being checked, so an unknown client cannot pile up memory
	 */
	static readonly MAX_HELD_BYTES = 64 * 1024;

	/**
	 * Size of the largest message a socket may send: the longest an app writes is a guild description
	 */
	static readonly MAX_MESSAGE_BYTES = 64 * 1024;

	/**
	 * How many messages a socket may send at once
	 */
	static readonly MESSAGE_RESERVE = 120;

	/**
	 * How many messages a socket may send per second once its reserve is spent
	 */
	static readonly MESSAGES_PER_SECOND = 10;

	static readonly MS_PER_SECOND = 1000;
}
