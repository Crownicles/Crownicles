import { KeycloakUtils } from "../../../../Lib/src/keycloak/KeycloakUtils";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { keycloakConfig } from "../../index";

/** The name of a player, or null when Keycloak does not know it or cannot be reached: a name never holds back what it goes with. */
export async function resolvePlayerName(keycloakId?: string): Promise<string | null> {
	if (!keycloakId) {
		return null;
	}
	try {
		const result = await KeycloakUtils.getUserByKeycloakId(keycloakConfig, keycloakId);
		return result.isError ? null : result.payload.user.attributes?.gameUsername?.[0] ?? result.payload.user.username;
	}
	catch (error) {
		CrowniclesLogger.errorWithObj("Could not read the name of a player", error);
		return null;
	}
}
