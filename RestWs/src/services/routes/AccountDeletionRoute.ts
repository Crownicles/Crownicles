import { keycloakConfig } from "../../index";
import { KeycloakUtils } from "../../../../Lib/src/keycloak/KeycloakUtils";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { verifyDeletionCode } from "../../../../Lib/src/utils/AccountDeletionCode";
import { forgetEveryDevice } from "../PushDeviceRegistry";
import { WebSocketServer } from "../WebSocketServer";
import { WEBSOCKET_ACCOUNT_DELETED_REASON } from "../../../../WsPackets/src/WebSocketCloseReasons";
import {
	DeletionRequest, notifyDeletionRequest
} from "../AccountDeletionNotifier";
import { KeycloakUser } from "../../../../Lib/src/keycloak/KeycloakUser";
import { AccountDeletionConfig } from "../../config/RestWsConfig";
import {
	FastifyInstance, FastifyReply, FastifyRequest
} from "fastify";
import { getRequestLoggerMetadata } from "../RestApi";
import {
	asHours, hoursToMilliseconds
} from "../../../../Lib/src/utils/TimeUtils";

const ACCOUNT_DELETION_ERRORS = { UNAVAILABLE: "Account deletion unavailable" } as const;

const REQUEST_REGISTERED = { message: "Deletion request registered" } as const;

/** The administrator was already told: asking again within the hour tells them nothing new, and must not flood them. */
const REQUEST_COOLDOWN = hoursToMilliseconds(asHours(1));

const recentRequests = new Map<string, NodeJS.Timeout>();

function askedRecently(keycloakId: string): boolean {
	return recentRequests.has(keycloakId);
}

function rememberRequest(keycloakId: string): void {
	const forget = setTimeout(() => recentRequests.delete(keycloakId), REQUEST_COOLDOWN);
	forget.unref();
	recentRequests.set(keycloakId, forget);
}

/**
 * Resolves the account the request is made for.
 *
 * The account is always the one the token belongs to, never an identifier sent by the client, so a
 * valid token cannot be used to act on somebody else's account.
 * @param request
 * @param reply
 */
async function authenticate(request: FastifyRequest, reply: FastifyReply): Promise<string | null> {
	const header = request.headers.authorization;
	const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
	if (!token) {
		reply.status(401).send({ error: "Missing bearer token" });
		return null;
	}

	const checkToken = await KeycloakUtils.checkTokenAndGetKeycloakId(keycloakConfig, token);
	if (checkToken.isError) {
		reply.status(401).send({ error: "Invalid token" });
		return null;
	}

	return checkToken.payload.keycloakId;
}

/**
 * The account asking, once its token is checked and deletion is open
 * @param request
 * @param reply
 * @param config
 */
async function deletionApplicant(request: FastifyRequest, reply: FastifyReply, config: AccountDeletionConfig): Promise<string | null> {
	const keycloakId = await authenticate(request, reply);
	if (!keycloakId) {
		return null;
	}
	if (!config.SECRET) {
		reply.status(503).send({ error: ACCOUNT_DELETION_ERRORS.UNAVAILABLE });
		return null;
	}
	return keycloakId;
}

/**
 * Who asks, as shown to the administrator handling the request
 * @param keycloakId
 * @param user
 */
function deletionRequestOf(keycloakId: string, user: KeycloakUser): DeletionRequest {
	const discordId = user.attributes?.discordId?.[0];
	return {
		keycloakId,
		username: user.attributes?.gameUsername?.[0] ?? user.username,
		...user.email ? { email: user.email } : {},
		...discordId ? { discordId } : {}
	};
}

/**
 * Nothing is read from this request. Fastify refuses an empty body announced as JSON, which is how the first
 * published apps ask: the body is ignored rather than turning their players away.
 * @param server
 */
function ignoreBody(server: FastifyInstance): void {
	server.removeAllContentTypeParsers();
	server.addContentTypeParser("*", { parseAs: "string" }, (_request, _body, done) => done(null));
}

/**
 * Registers the deletion request of a player and warns the administrator about it.
 * @param server
 * @param config
 */
function setupDeletionRequestRoute(server: FastifyInstance, config: AccountDeletionConfig): void {
	server.post("/account/deletion-request", async (request, reply) => {
		const keycloakId = await deletionApplicant(request, reply, config);
		if (!keycloakId) {
			return;
		}
		if (askedRecently(keycloakId)) {
			reply.send(REQUEST_REGISTERED);
			return;
		}

		const account = await KeycloakUtils.getUserByKeycloakId(keycloakConfig, keycloakId);
		if (account.isError) {
			CrowniclesLogger.error("Could not read the account asking for its deletion", {
				apiReturn: account,
				keycloakId,
				...getRequestLoggerMetadata(request)
			});
			reply.status(500).send({ error: "Deletion request failed" });
			return;
		}

		if (!await notifyDeletionRequest(deletionRequestOf(keycloakId, account.payload.user), config)) {
			reply.status(503).send({ error: ACCOUNT_DELETION_ERRORS.UNAVAILABLE });
			return;
		}

		rememberRequest(keycloakId);
		reply.send(REQUEST_REGISTERED);
	});
}

function isFilledString(value: unknown): value is string {
	return typeof value === "string" && value.length > 0;
}

/**
 * Without a configured secret no code can be valid, so deletion stays closed.
 * @param keycloakId
 * @param code
 * @param secret
 */
function isValidDeletionCode(keycloakId: string, code: unknown, secret: string): boolean {
	if (!secret || !isFilledString(code)) {
		return false;
	}
	return verifyDeletionCode(keycloakId, code, secret);
}

/**
 * Deletes the account once the player gives back the code they received.
 * @param server
 * @param config
 */
function setupDeletionRoute(server: FastifyInstance, config: AccountDeletionConfig): void {
	server.delete("/account", async (request, reply) => {
		const keycloakId = await deletionApplicant(request, reply, config);
		if (!keycloakId) {
			return;
		}

		const { code } = (request.body ?? {}) as { code?: unknown };
		if (!isValidDeletionCode(keycloakId, code, config.SECRET)) {
			reply.status(403).send({ error: "Invalid deletion code" });
			return;
		}

		const deletion = await KeycloakUtils.deleteUser(keycloakConfig, keycloakId);
		if (deletion.isError) {
			CrowniclesLogger.error("Failed to delete an account", {
				apiReturn: deletion,
				keycloakId,
				...getRequestLoggerMetadata(request)
			});
			reply.status(deletion.status).send({ error: "Account deletion failed" });
			return;
		}

		forgetEveryDevice(keycloakId);
		WebSocketServer.closeConnection(keycloakId, WEBSOCKET_ACCOUNT_DELETED_REASON);

		CrowniclesLogger.info("Account deleted", { keycloakId });
		reply.send({ message: "Account deleted" });
	});
}

/**
 * Sets up the account deletion routes for the API.
 *
 * Deletion takes two steps: the player asks for it from the app, then confirms with the code an
 * administrator sends them once the request has been checked.
 * @param server
 * @param config
 */
export function setupAccountDeletionRoutes(server: FastifyInstance, config: AccountDeletionConfig): void {
	server.register((scope, _options, done) => {
		ignoreBody(scope);
		setupDeletionRequestRoute(scope, config);
		done();
	});
	setupDeletionRoute(server, config);
}
