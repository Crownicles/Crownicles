import { BlessingType } from "../../../Lib/src/constants/BlessingConstants";
import { Language } from "../../../Lib/src/Language";
import i18n from "../translations/i18n";
import { StringUtils } from "./StringUtils";

export function baseMoney(total: number, bonus?: number): number;
export function baseMoney(total: number | undefined, bonus?: number): number | undefined;
export function baseMoney(total: number | undefined, bonus?: number): number | undefined {
	return total === undefined ? undefined : total - (bonus ?? 0);
}

export function withMoneyBlessing(text: string, bonus: number | undefined, lng: Language): string {
	if (!bonus) {
		return text;
	}
	return StringUtils.joinLines([
		text,
		i18n.t("bot:moneyBlessingBonus", {
			lng, blessingId: BlessingType.MONEY_BOOST, amount: bonus
		})
	]);
}
