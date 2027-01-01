import { Coins } from "@/src/design/FightIcons";
import { Lock } from "@/src/design/Sections";
import {
	AmountUnit, formatAmount
} from "@/src/display/Amounts";
import { i18n } from "@/src/translations/i18n";

/** What the purse lacks to pay a price, said before the button is pressed. */
export function missingMoneyLock(price: number, available: number, currency: AmountUnit): Lock | undefined {
	return price > available
		? {
			reason: i18n.t("app:city.locks.missingMoney", { amount: formatAmount(price - available, currency) }), icon: Coins
		}
		: undefined;
}
