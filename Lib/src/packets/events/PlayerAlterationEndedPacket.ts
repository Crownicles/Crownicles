import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { AlterationEndCause } from "../../constants/AlterationConstants";
import { HealthAffectionShare } from "../../types/AlterationTypes";
import { ShownAffectionEffect } from "../../constants/AffectionSheetConstants";

/**
 * An activity or an affection of the player left its slot
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class PlayerAlterationEndedPacket extends CrowniclesPacket {
	keycloakId!: string;

	alterationId!: string;

	cause!: AlterationEndCause;

	// The affection the player still has once this alteration ended
	remainingAffectionId?: string;

	remainingEffects?: ShownAffectionEffect[];

	// Health recovered when the alteration ended (the sleep)
	healthRecovered?: number;

	// Part of the health recovered due to the affection of the player
	healthAffectionShare?: HealthAffectionShare;
}
