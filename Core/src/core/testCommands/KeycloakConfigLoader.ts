import { parse } from "toml";
import {
	existsSync, readFileSync
} from "node:fs";
import { KeycloakConfig } from "../../../../Lib/src/keycloak/KeycloakConfig";

/**
 * Load Keycloak config from config/keycloak.toml, or null on the servers which do not have it
 */
export function loadKeycloakConfig(): KeycloakConfig | null {
	const configPath = `${process.cwd()}/config/keycloak.toml`;
	if (!existsSync(configPath)) {
		return null;
	}
	const config = parse(readFileSync(configPath, "utf-8")) as { keycloak: KeycloakConfig };
	return config.keycloak;
}
