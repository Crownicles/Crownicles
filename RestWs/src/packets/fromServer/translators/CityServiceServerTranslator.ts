import {
	fromServerTranslator, registerServerTranslator
} from "../FromServerTranslator";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportCityInventoryFullRes, CommandReportCityOfferChangedRes, CommandReportDoctorRes, CommandReportNotaryDebtRepaidRes,
	CommandReportRoyalBlacksmithVeilSettingRes, CommandReportItemEnchantedRes,
	CommandReportApartmentAlreadyOwnedRes, CommandReportApartmentClaimRentTooLowRes, CommandReportApartmentRequiresHomeRes, CommandReportBlacksmithMissingMaterialsRes,
	CommandReportBlacksmithNotEnoughMoneyRes, CommandReportEnchantNotEnoughCurrenciesRes, CommandReportItemCannotBeEnchantedRes, CommandReportRoyalBlacksmithMissingMaterialsRes,
	CommandReportRoyalBlacksmithNotEnoughGemsRes, CommandReportRoyalBlacksmithNotEnoughMoneyRes, CommandReportUpgradeItemMaxLevelRes, CommandReportUpgradeItemMissingMaterialsRes
} from "../../../../../Lib/src/packets/commands/CommandReportPacket";
import { asyncMakeFromServerPacket } from "../../../../../WsPackets/src/MakePackets";
import {
	CITY_SERVICE_OUTCOMES, CityServiceOutcome, CityServiceRes
} from "../../../../../WsPackets/src/fromServer/report/CityServiceRes";

function answer(outcome: CityServiceOutcome): Promise<CityServiceRes> {
	return asyncMakeFromServerPacket(CityServiceRes, { outcome });
}

export default class CityServiceServerTranslator {
	@fromServerTranslator(CommandReportDoctorRes, CityServiceRes)
	public static doctor(_context: PacketContext, packet: CommandReportDoctorRes): Promise<CityServiceRes> {
		return answer({
			type: CITY_SERVICE_OUTCOMES.DOCTOR,
			health: packet.health,
			moneySpent: packet.moneySpent,
			...packet.curedAffectionId ? { curedAffectionId: packet.curedAffectionId } : {}
		});
	}

	@fromServerTranslator(CommandReportNotaryDebtRepaidRes, CityServiceRes)
	public static debtRepaid(_context: PacketContext, packet: CommandReportNotaryDebtRepaidRes): Promise<CityServiceRes> {
		return answer({
			type: CITY_SERVICE_OUTCOMES.DEBT_REPAID, repaid: packet.repaid, debt: packet.debt
		});
	}

	@fromServerTranslator(CommandReportRoyalBlacksmithVeilSettingRes, CityServiceRes)
	public static veilSet(_context: PacketContext, packet: CommandReportRoyalBlacksmithVeilSettingRes): Promise<CityServiceRes> {
		return answer({
			type: CITY_SERVICE_OUTCOMES.VEIL_SET, price: packet.price
		});
	}

	@fromServerTranslator(CommandReportCityOfferChangedRes, CityServiceRes)
	public static offerChanged(_context: PacketContext, _packet: CommandReportCityOfferChangedRes): Promise<CityServiceRes> {
		return answer({ type: CITY_SERVICE_OUTCOMES.OFFER_CHANGED });
	}

	@fromServerTranslator(CommandReportCityInventoryFullRes, CityServiceRes)
	public static inventoryFull(_context: PacketContext, _packet: CommandReportCityInventoryFullRes): Promise<CityServiceRes> {
		return answer({ type: CITY_SERVICE_OUTCOMES.INVENTORY_FULL });
	}

	@fromServerTranslator(CommandReportItemEnchantedRes, CityServiceRes)
	public static enchanted(_context: PacketContext, packet: CommandReportItemEnchantedRes): Promise<CityServiceRes> {
		return answer({
			type: CITY_SERVICE_OUTCOMES.ENCHANTED, enchantmentId: packet.enchantmentId, enchantmentType: packet.enchantmentType
		});
	}
}

/*
 * The app closes an offer the player cannot take before they tap it: Core only refuses one of these when the wallet, the
 * bag or the home changed since the city was shown, whatever it then lacks.
 */
for (const refusal of [
	CommandReportApartmentAlreadyOwnedRes,
	CommandReportApartmentClaimRentTooLowRes,
	CommandReportApartmentRequiresHomeRes,
	CommandReportBlacksmithMissingMaterialsRes,
	CommandReportBlacksmithNotEnoughMoneyRes,
	CommandReportEnchantNotEnoughCurrenciesRes,
	CommandReportItemCannotBeEnchantedRes,
	CommandReportRoyalBlacksmithMissingMaterialsRes,
	CommandReportRoyalBlacksmithNotEnoughGemsRes,
	CommandReportRoyalBlacksmithNotEnoughMoneyRes,
	CommandReportUpgradeItemMaxLevelRes,
	CommandReportUpgradeItemMissingMaterialsRes
]) {
	registerServerTranslator(refusal, CityServiceRes, () => answer({ type: CITY_SERVICE_OUTCOMES.OFFER_CHANGED }));
}
