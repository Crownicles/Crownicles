import { FromServerPacket } from "../FromServerPacket";
import { KarmaTier } from "../../objects/Karma";
import {
	AffectionNotice, ExtraDamage
} from "../../objects/Affection";
import { MaterialQuantity } from "../../objects/MaterialQuantity";

/** The consequences applied after the player chooses a possibility in a big event. */
export class ReportBigEventResultRes extends FromServerPacket {
	public static readonly wireName = "ReportBigEventResultRes";

	eventId!: number;

	possibilityId!: string;

	outcomeId!: string;

	score!: number;

	experience!: number;

	effect?: {
		name: string;
		time: number;
	};

	health!: number;

	money!: number;

	energy!: number;

	gems!: number;

	tokens!: number;

	moneyBlessingBonus?: number;

	extraDamage?: ExtraDamage;

	/** The money won is enough to repay the debt at the next notary. */
	debtNowRepayable?: boolean;

	affectionNotice?: AffectionNotice;

	/** Materials won, or consumed when the quantity is negative. */
	materials?: MaterialQuantity[];

	/** Only its sign is told: the bond with the pet grows or weakens. */
	petLove?: number;

	/** Only its sign is told. */
	karma?: number;

	/** What people think of the player after that change, sent with it; a server of before it says nothing of it. */
	karmaTier?: KarmaTier;

	/** The affection that drew the possibility at random instead of the choice of the player. */
	randomChoiceAffectionId?: string;
}

/** How the fight an outcome of a big event started ended. */
export class ReportBigEventFightResultRes extends FromServerPacket {
	public static readonly wireName = "ReportBigEventFightResultRes";

	eventId!: number;

	possibilityId!: string;

	outcomeId!: string;

	monsterId!: string;

	won!: boolean;

	/** The affection that made the player flee: it counts as a defeat. */
	fledAffectionId?: string;

	experience!: number;

	effect?: {
		name: string;
		time: number;
	};

	health!: number;

	money!: number;

	/** Score shown with the outcome and lost, the player having died in the fight. */
	lostScore?: number;

	moneyBlessingBonus?: number;

	extraDamage?: ExtraDamage;

	debtNowRepayable?: boolean;

	affectionNotice?: AffectionNotice;
}
