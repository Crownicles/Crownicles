import Player from "../database/game/models/Player";
import { LogsPlayers } from "../database/logs/models/LogsPlayers";
import { KeycloakUtils } from "../../../../Lib/src/keycloak/KeycloakUtils";
import { KeycloakUser } from "../../../../Lib/src/keycloak/KeycloakUser";
import { loadKeycloakConfig } from "./KeycloakConfigLoader";

/**
 * Update keycloakId in logs database if the old keycloakId exists there
 */
async function updateLogsKeycloakId(oldKeycloakId: string | null, newKeycloakId: string): Promise<boolean> {
	if (!oldKeycloakId) {
		return false;
	}
	const logsPlayer = await LogsPlayers.findOne({ where: { keycloakId: oldKeycloakId } });
	if (!logsPlayer) {
		return false;
	}
	await LogsPlayers.update({ keycloakId: newKeycloakId }, { where: { keycloakId: oldKeycloakId } });
	return true;
}

/**
 * Link a player to a specific Discord ID by looking up the Keycloak user
 */
export async function linkPlayerToDiscordId(
	targetPlayer: Player,
	targetScore: number,
	discordId: string
): Promise<string> {
	const keycloakConfig = loadKeycloakConfig();
	if (!keycloakConfig) {
		throw new Error("Keycloak config not found (config/keycloak.toml). Cannot link by Discord ID.");
	}

	// Look up the Keycloak user by Discord ID
	const getUser = await KeycloakUtils.getDiscordUser(keycloakConfig, discordId, null);
	if (getUser.isError) {
		throw new Error(`Utilisateur Keycloak non trouvé pour Discord ID ${discordId}. L'utilisateur doit s'être connecté au moins une fois au jeu.`);
	}

	const { user: keycloakUser } = getUser.payload as { user: KeycloakUser };
	const oldKeycloakId = targetPlayer.keycloakId;
	const newKeycloakId = keycloakUser.id;

	const logsUpdated = await updateLogsKeycloakId(oldKeycloakId, newKeycloakId);

	targetPlayer.keycloakId = newKeycloakId;
	await targetPlayer.save();

	return `✅ Joueur #${targetPlayer.id} (score: ${targetScore}) lié au Discord ${discordId} !\n`
		+ `Nouveau keycloakId: ${newKeycloakId}\n`
		+ `Ancien keycloakId: ${oldKeycloakId ?? "null"}\n`
		+ `Logs mis à jour: ${logsUpdated ? "oui" : "non (ancien keycloak non trouvé dans logs)"}\n`
		+ "✅ Lien mis à jour dans Keycloak.";
}

/**
 * Transfer the current player's session to the target player
 */
export async function transferSessionToPlayer(
	player: Player,
	targetPlayer: Player,
	identifier: string
): Promise<string> {
	const oldKeycloakId = targetPlayer.keycloakId;
	const myKeycloakId = player.keycloakId;

	const logsUpdated = await updateLogsKeycloakId(oldKeycloakId, myKeycloakId);

	// Remove keycloakId from current player (to avoid duplicates)
	player.keycloakId = `old-${player.id}-${Date.now()}`;
	await player.save();

	// Assign my keycloakId to target player
	targetPlayer.keycloakId = myKeycloakId;
	await targetPlayer.save();

	return `✅ Vous contrôlez maintenant le joueur #${targetPlayer.id} (${identifier}) !\n`
		+ `Ancien keycloakId de la cible: ${oldKeycloakId ?? "null"}\n`
		+ `Logs mis à jour: ${logsUpdated ? "oui" : "non (ancien keycloak non trouvé dans logs)"}\n`
		+ `Votre ancien joueur (#${player.id}) a été dissocié.\n`
		+ "⚠️ Relancez une commande pour charger votre nouveau profil.";
}
