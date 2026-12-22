export const WEBSOCKET_SESSION_REPLACED_REASON = "New connection opened for this account";

export const WEBSOCKET_ACCOUNT_DELETED_REASON = "Account deleted";
export const WEBSOCKET_ACCOUNT_COLLISION_REASON = "Account collision requires resolution";
export const WEBSOCKET_AUTH_UNAVAILABLE_REASON = "Authentication unavailable";

export const WEBSOCKET_UNAUTHORIZED_REASON = "Unauthorized";
export const WEBSOCKET_FLOOD_REASON = "Too many messages";

export const WEBSOCKET_APP_OUTDATED_REASON = "App outdated";

export const WEBSOCKET_SERVER_OUTDATED_REASON = "Server outdated";

export type WebSocketCloseReason = typeof WEBSOCKET_SESSION_REPLACED_REASON
	| typeof WEBSOCKET_UNAUTHORIZED_REASON
	| typeof WEBSOCKET_FLOOD_REASON
	| typeof WEBSOCKET_ACCOUNT_DELETED_REASON
	| typeof WEBSOCKET_ACCOUNT_COLLISION_REASON
	| typeof WEBSOCKET_AUTH_UNAVAILABLE_REASON
	| typeof WEBSOCKET_APP_OUTDATED_REASON
	| typeof WEBSOCKET_SERVER_OUTDATED_REASON;
