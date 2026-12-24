import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportCityOfferChangedRes, CommandReportDoctorRes, CommandReportNotEnoughMoneyRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { ErrorMoneyFrozenByDebtPacket } from "../../../../Lib/src/packets/commands/ErrorPacket";
import { Effect } from "../../../../Lib/src/types/Effect";
import {
	getDoctorPrice, handleDoctorReaction
} from "../../../src/core/report/ReportCityDoctorService";
import { withLockedPlayerAndMissions } from "../../../src/core/utils/withLockedPlayerAndMissions";
import { endAlterationUnderLock } from "../../../src/core/alterations/PlayerAlterations";
import { CityDataController } from "../../../src/data/City";
import { asPlayer } from "../ModelStubs";

vi.mock("../../../src/core/utils/withLockedPlayerAndMissions", () => ({ withLockedPlayerAndMissions: vi.fn() }));
vi.mock("../../../src/core/alterations/PlayerAlterations", () => ({ endAlterationUnderLock: vi.fn() }));

const city = CityDataController.instance.getById("ville_forte");
if (!city) {
	throw new Error("Missing Ville Forte");
}

const health = { current: 40, max: 100 };
const offer = { mapLocationId: 10, doctorPrice: 700, health };
const endTime = Date.now() + 60_000;
const affectionSheet = { affectionId: Effect.INJURED.id, endTime, effects: [], remedies: [] };

function patient() {
	const player = asPlayer({
		id: 7, level: 30, insideCity: true, money: 700, debt: 0, health: 40,
		getHealth: () => player.health,
		getMaxHealth: () => health.max,
		getDestinationId: () => 10,
		getActivity: () => Effect.NO_EFFECT,
		getAffection: () => null,
		getTreatableAffection: (): Effect | null => (player.getAffection()?.isBeneficial ? null : player.getAffection()),
		affectionRemainingTime: () => 0,
		effectRemainingTime: () => 1,
		isDead: () => false,
		isMoneyFrozen: () => player.debt > 0,
		spendMoney: vi.fn(),
		addHealth: vi.fn(({ amount }: { amount: number }) => {
			player.health += amount;
		})
	});
	return player;
}

describe("city doctor", () => {
	it.each([
		["ville_forte", [700, 1400, 2300]],
		["coco_village", [1650, 2150, 2600]],
		["boug_coton", [1700, 2200, 2650]],
		["seawynne", [1700, 2200, 2650]],
		["claire_de_ville", [1750, 2250, 2700]],
		["royal_castle", [5200, 5700, 6150]]
	] as const)("charges more than either alternative at %s", (id, prices) => {
		const location = CityDataController.instance.getById(id);
		if (!location) {
			throw new Error(`Missing city ${id}`);
		}
		expect([30, 80, 110].map(level => getDoctorPrice(level, location))).toEqual(prices);
	});

	let locked: ReturnType<typeof patient>;
	let response: CrowniclesPacket[];
	beforeEach(() => {
		vi.clearAllMocks();
		locked = patient();
		response = [];
		vi.mocked(withLockedPlayerAndMissions).mockImplementation((_id, body) => body(locked));
	});

	it("accepts the exact price for missing health alone and rejects the same quote once healed", async () => {
		await handleDoctorReaction(patient(), city, offer, response);
		await handleDoctorReaction(patient(), city, offer, response);
		expect(locked.spendMoney).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ amount: 700 }));
		expect(endAlterationUnderLock).not.toHaveBeenCalled();
		expect(response[0]).toBeInstanceOf(CommandReportDoctorRes);
		expect(response[0]).toMatchObject({ health: 100, moneySpent: 700 });
		expect(response[1]).toBeInstanceOf(CommandReportCityOfferChangedRes);
	});

	it("heals a well-fed patient without ending their digestion, and has nothing to sell them at full health", async () => {
		locked.getAffection = () => Effect.WELL_FED;
		await handleDoctorReaction(patient(), city, offer, response);

		expect(endAlterationUnderLock).not.toHaveBeenCalled();
		expect(response[0]).toMatchObject({ health: 100, moneySpent: 700 });

		await handleDoctorReaction(patient(), city, {
			...offer, health: { current: 100, max: 100 }
		}, response);

		expect(response[1]).toBeInstanceOf(CommandReportCityOfferChangedRes);
	});

	it("cures at full health without a redundant heal", async () => {
		locked.health = 100;
		locked.getAffection = () => Effect.INJURED;
		locked.affectionEndDate = new Date(endTime);
		vi.mocked(endAlterationUnderLock).mockResolvedValue(true);
		await handleDoctorReaction(patient(), city, {
			...offer, health: { current: 100, max: 100 }, affectionSheet
		}, response);
		expect(endAlterationUnderLock).toHaveBeenCalledOnce();
		expect(locked.addHealth).not.toHaveBeenCalled();
		expect(response[0]).toMatchObject({ curedAffectionId: Effect.INJURED.id, health: 100 });
	});

	it.each([
		{ insideCity: false },
		{ getDestinationId: () => 12 },
		{ isDead: () => true },
		{ getActivity: () => Effect.JAILED },
		{ getActivity: () => Effect.SLEEPING },
		{ health: 39 },
		{ getMaxHealth: () => 110 },
		{ level: 80 },
		{ getAffection: () => Effect.SICK }
	])("refuses a changed state %o under lock", async changes => {
		Object.assign(locked, changes);
		await handleDoctorReaction(patient(), city, offer, response);
		expect(response[0]).toBeInstanceOf(CommandReportCityOfferChangedRes);
		expect(locked.spendMoney).not.toHaveBeenCalled();
		expect(locked.addHealth).not.toHaveBeenCalled();
	});

	it("refuses an extended affection and never charges the old quote", async () => {
		locked.getAffection = () => Effect.INJURED;
		locked.affectionEndDate = new Date(endTime + 1);
		await handleDoctorReaction(patient(), city, { ...offer, affectionSheet }, response);
		expect(response[0]).toBeInstanceOf(CommandReportCityOfferChangedRes);
		expect(locked.spendMoney).not.toHaveBeenCalled();
		expect(endAlterationUnderLock).not.toHaveBeenCalled();
	});

	it("checks both frozen money and the current balance before treatment", async () => {
		locked.debt = 1;
		await handleDoctorReaction(patient(), city, offer, response);
		locked.debt = 0;
		locked.money = 699;
		await handleDoctorReaction(patient(), city, offer, response);
		expect(response[0]).toBeInstanceOf(ErrorMoneyFrozenByDebtPacket);
		expect(response[1]).toBeInstanceOf(CommandReportNotEnoughMoneyRes);
		expect(response[1]).toMatchObject({ missingMoney: 1 });
		expect(locked.spendMoney).not.toHaveBeenCalled();
		expect(locked.addHealth).not.toHaveBeenCalled();
	});
});
