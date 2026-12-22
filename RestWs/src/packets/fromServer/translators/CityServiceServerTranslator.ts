import { fromServerTranslator } from "../FromServerTranslator";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportCityInventoryFullRes, CommandReportCityOfferChangedRes, CommandReportDoctorRes, CommandReportNotaryDebtRepaidRes,
	CommandReportRoyalBlacksmithVeilSettingRes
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
}
