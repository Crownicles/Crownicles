import {
	CITY_REACTION_KINDS, CityMobileSnapshot, ReactionCollectorReaction
} from "ws-packets/src/fromServer/collectors";
import {
	ALTERATION_REMEDIES, AlterationRemedy
} from "ws-packets/src/objects/Affection";
import { Lock } from "@/src/design/Sections";
import {
	CircleAlert, Coins
} from "@/src/design/FightIcons";
import { affectionRefusalMessage } from "@/src/display/CommandRejection";
import { i18n } from "@/src/translations/i18n";

type ReactionKind = ReactionCollectorReaction["type"];

/** What the notary sells to the player themself, as opposed to the domain their guild pays for. */
const PERSONAL_PURCHASES: ReadonlySet<ReactionKind> = new Set([
	CITY_REACTION_KINDS.BUY_HOME,
	CITY_REACTION_KINDS.UPGRADE_HOME,
	CITY_REACTION_KINDS.MOVE_HOME,
	CITY_REACTION_KINDS.APARTMENT_BUY
]);

const NOTARY_PURCHASES: ReadonlySet<ReactionKind> = new Set([...PERSONAL_PURCHASES, CITY_REACTION_KINDS.GUILD_DOMAIN_NOTARY]);

/** Everything paid with the coins of the player, which a debt at the notary freezes. */
const PAID_BY_PLAYER: ReadonlySet<ReactionKind> = new Set([
	...PERSONAL_PURCHASES,
	CITY_REACTION_KINDS.INN_MEAL,
	CITY_REACTION_KINDS.INN_ROOM,
	CITY_REACTION_KINDS.DOCTOR,
	CITY_REACTION_KINDS.ENCHANT,
	CITY_REACTION_KINDS.BLACKSMITH_UPGRADE,
	CITY_REACTION_KINDS.BLACKSMITH_ENCHANTMENT_TRANSFER,
	CITY_REACTION_KINDS.ROYAL_BLACKSMITH_UPGRADE,
	CITY_REACTION_KINDS.ROYAL_BLACKSMITH_VEIL_SETTING
]);

/** What the state of the player closes to them, whatever the offer: a debt freezing their coins, or an affection the notary will not deal with. */
export function cityStateLock(reaction: ReactionCollectorReaction, snapshot: CityMobileSnapshot | undefined): Lock | undefined {
	const refusal = snapshot?.notaryPurchaseRefusal;
	if (refusal && NOTARY_PURCHASES.has(reaction.type)) {
		return {
			reason: affectionRefusalMessage(refusal.refusal, refusal.affectionId), icon: CircleAlert
		};
	}
	return snapshot?.notaryDebt && PAID_BY_PLAYER.has(reaction.type)
		? {
			reason: i18n.t("commands:report.city.frozen"), icon: Coins
		}
		: undefined;
}

export function curesAffection(snapshot: CityMobileSnapshot | undefined, remedy: AlterationRemedy): boolean {
	return snapshot?.affectionSheet?.remedies.some(candidate => candidate.remedy === remedy) ?? false;
}

export function bedCuresAffection(snapshot: CityMobileSnapshot | undefined): boolean {
	return curesAffection(snapshot, ALTERATION_REMEDIES.BED);
}

/** Whether the city has something to treat: an affection, or a health the doctor can give back. */
export function needsCare(snapshot: CityMobileSnapshot | undefined): boolean {
	return Boolean(snapshot?.affectionSheet ?? snapshot?.doctorPrice);
}

export function missingHealth(snapshot: Pick<CityMobileSnapshot, "health"> | undefined): number {
	return snapshot?.health ? snapshot.health.max - snapshot.health.current : 0;
}

/** What the player pays now: the whole debt, or every coin they carry when it is not enough. */
export function debtRepayment({
	debt, money
}: NonNullable<CityMobileSnapshot["notaryDebt"]>): {
	amount: number; remaining: number;
} {
	const amount = Math.min(debt, money);
	return {
		amount, remaining: debt - amount
	};
}
