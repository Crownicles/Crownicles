import { NotificationPacket } from "./NotificationPacket";
import { FighterAffectionEffects } from "../../types/FightAffection";

export class PlayerWasAttackedNotificationPacket extends NotificationPacket {
	/**
	 * The Keycloak ID of the player who attacked the player.
	 */
	attackedByPlayerKeycloakId!: string;

	/**
	 * What the affection of the defender did in the fight, absent when it did nothing
	 */
	defenderAffection?: FighterAffectionEffects;
}
