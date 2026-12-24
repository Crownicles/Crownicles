import { FromServerPacket } from "../FromServerPacket";
import {
	AffectionNotice, AlterationEndCause, HealthAffectionShare
} from "../../objects/Affection";

export const AFFECTION_NEWS = {
	FALLEN: "fallen",
	ENDED: "ended",
	HEALTH_LOST: "healthLost",
	HEALTH_AFFECTED: "healthAffected"
} as const;

export type AffectionNews =
	| {
		type: typeof AFFECTION_NEWS.FALLEN; notice: AffectionNotice;
	}
	| {
		type: typeof AFFECTION_NEWS.ENDED;
		alterationId: string;
		cause: AlterationEndCause;
		remainingAffectionId?: string;

		/** The affection caught at the natural end of this one (a cold after wet clothes). */
		caughtAffectionId?: string;

		/** The affection weakened the heals: they work again. */
		healingRestored?: true;

		/** Health recovered when the alteration ended (the sleep). */
		healthRecovered?: number;
		healthAffectionShare?: HealthAffectionShare;
	}

	// Health the affection takes little by little, applied at each stop
	| {
		type: typeof AFFECTION_NEWS.HEALTH_LOST; affectionId: string; healthLost: number;
	}

	// A heal or a loss the affection changed
	| {
		type: typeof AFFECTION_NEWS.HEALTH_AFFECTED; share: HealthAffectionShare;
	};

/** Pushed when something happens to the alterations of the player, whatever they were doing. */
export class AffectionNewsRes extends FromServerPacket {
	public static readonly wireName = "AffectionNewsRes";

	/** False when it happened to somebody else, such as a member the player healed. */
	self!: boolean;

	news!: AffectionNews;
}

/** Pushed once the player carries enough money to repay their debt at the next notary. */
export class DebtRepayableRes extends FromServerPacket {
	public static readonly wireName = "DebtRepayableRes";

	/** False when somebody else can now pay their debt. */
	self!: boolean;
}

/** Pushed when the player dies. */
export class PlayerDeathRes extends FromServerPacket {
	public static readonly wireName = "PlayerDeathRes";

	/** When the rest while down gives back the whole health. */
	fullRecoveryAt!: number;
}
