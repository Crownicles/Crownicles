import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../../src/core/report/ReportTravelService", async importOriginal => ({
	...await importOriginal<typeof import("../../../../src/core/report/ReportTravelService")>(),
	buildTravelSummary: vi.fn()
}));
vi.mock("../../../../src/core/utils/withLockedPlayerAndMissions", () => ({
	withLockedPlayerAndMissions: vi.fn()
}));
vi.mock("../../../../src/core/onboarding/RoyalMail", () => ({
	deliverRoyalLetter: vi.fn()
}));
vi.mock("../../../../src/commands/player/ReportCommand", async importOriginal => ({
	...await importOriginal<typeof import("../../../../src/commands/player/ReportCommand")>(),
	buildCitySnapshot: vi.fn()
}));

import {
	APP_CONTEXT, APP_KEYCLOAK_ID, dispatch
} from "../../packetHandlers/PacketDispatchFixture";
import {
	PlayerValues, setupPlayerRowHarness
} from "../../database/models/PlayerRowFixture";
import { serveCommandsFromRow } from "../../database/models/CommandPlayerRowFixture";
import {
	activityEndingIn, CITY_ID, citySnapshot, linkTo, mapOfCity, OTHER_CITY_ID, stayingIn
} from "../../report/ReportViewFixture";
import ReportViewCommand from "../../../../src/commands/player/ReportViewCommand";
import { buildCitySnapshot } from "../../../../src/commands/player/ReportCommand";
import { buildCityView } from "../../../../src/core/report/ReportViewService";
import { buildTravelSummary } from "../../../../src/core/report/ReportTravelService";
import { deliverRoyalLetter } from "../../../../src/core/onboarding/RoyalMail";
import { RoyalLetterPacket } from "../../../../../Lib/src/packets/events/RoyalLetterPacket";
import { BlockingUtils } from "../../../../src/core/utils/BlockingUtils";
import {
	Player, Players
} from "../../../../src/core/database/game/models/Player";
import {
	CrowniclesPacket, makePacket
} from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportCityActionReq, CommandReportCityActionRes, CommandReportViewReq, CommandReportViewRes
} from "../../../../../Lib/src/packets/commands/CommandReportViewPacket";
import { CommandReportTravelSummaryRes } from "../../../../../Lib/src/packets/commands/CommandReportPacket";
import { BlockedPacket } from "../../../../../Lib/src/packets/commands/BlockedPacket";
import { PlayerAlterationEndedPacket } from "../../../../../Lib/src/packets/events/PlayerAlterationEndedPacket";
import {
	ReactionCollectorDoctorReaction, ReactionCollectorHomeChestCloseReaction
} from "../../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import { REPORT_CITY_ACTION_RESULTS } from "../../../../../Lib/src/types/ReportView";
import { BlockingConstants } from "../../../../../Lib/src/constants/BlockingConstants";
import { Effect } from "../../../../../Lib/src/types/Effect";

const STALE = makePacket(CommandReportCityActionRes, { result: REPORT_CITY_ACTION_RESULTS.STALE });
const EXECUTED = makePacket(CommandReportCityActionRes, { result: REPORT_CITY_ACTION_RESULTS.EXECUTED });

describe("the report as the app shows it", () => {
	const harness = setupPlayerRowHarness();

	function givePlayer(values: PlayerValues): void {
		Object.assign(harness.row, values);
	}

	beforeEach(() => {
		BlockingUtils.unblockPlayer(APP_KEYCLOAK_ID, BlockingConstants.REASONS.REPORT_COMMAND);
		serveCommandsFromRow(harness);
		vi.spyOn(Player.prototype, "markActive").mockResolvedValue(undefined);
		vi.spyOn(Player.prototype, "reload").mockImplementation(function(this: Player) {
			return Promise.resolve(Object.assign(this, harness.caller()));
		});
		vi.mocked(buildTravelSummary).mockImplementation((_player, _date, effect) => Promise.resolve({
			effect: effect ?? undefined, nextStopTime: Number.MAX_SAFE_INTEGER
		} as CommandReportTravelSummaryRes));
		vi.mocked(buildCitySnapshot).mockReset()
			.mockImplementation(() => Promise.resolve(citySnapshot()));
		givePlayer(stayingIn(CITY_ID));
	});

	describe("consulted", () => {
		function viewsOf(response: CrowniclesPacket[]): CommandReportViewRes[] {
			return response.filter(packet => packet instanceof CommandReportViewRes);
		}

		it("shows the city and what can be done there", async () => {
			const response = await dispatch(CommandReportViewReq);

			expect(response).toHaveLength(1);
			expect(viewsOf(response)[0].city).toEqual(buildCityView(citySnapshot()));
		});

		it("shows no city on the road", async () => {
			givePlayer({ insideCity: false });

			const [view] = viewsOf(await dispatch(CommandReportViewReq));

			expect(view.travel).toBeDefined();
			expect(view.city).toBeUndefined();
		});

		it("hands over the letter of the king its notification announced, before the view that counts its gifts", async () => {
			const letter = makePacket(RoyalLetterPacket, {
				keycloakId: APP_KEYCLOAK_ID, letter: 1, letters: 7, tokens: 2, money: 50, gems: 0
			});
			vi.mocked(deliverRoyalLetter).mockImplementationOnce((_player, response) => {
				response.push(letter);
				return Promise.resolve();
			});

			const response = await dispatch(CommandReportViewReq);

			expect(response[0]).toBe(letter);
			expect(viewsOf(response)).toHaveLength(1);
		});

		it("does not start the mail of a player who has not set off yet", async () => {
			vi.mocked(deliverRoyalLetter).mockClear();
			givePlayer({
				effectId: Effect.NOT_STARTED.id, insideCity: false
			});

			await dispatch(CommandReportViewReq);

			expect(deliverRoyalLetter).not.toHaveBeenCalled();
		});

		it("wakes a rested player up in their city, and tells it once", async () => {
			givePlayer(activityEndingIn(Effect.SLEEPING.id, -1));

			const first = await dispatch(CommandReportViewReq);
			const second = await dispatch(CommandReportViewReq);

			expect(first[0]).toBeInstanceOf(PlayerAlterationEndedPacket);
			expect(viewsOf(first)[0].city).toBeDefined();
			expect(harness.row.effectId).toBe(Effect.NO_EFFECT.id);
			expect(second).toEqual(viewsOf(second));
		});

		it("lets a player sleep in the city, closed until they wake up", async () => {
			givePlayer(activityEndingIn(Effect.SLEEPING.id, 1));

			const response = await dispatch(CommandReportViewReq);

			expect(response).toHaveLength(1);
			expect(viewsOf(response)[0]).toMatchObject({ travel: { effect: Effect.SLEEPING.id } });
			expect(viewsOf(response)[0].city).toBeUndefined();
			expect(harness.row.effectId).toBe(Effect.SLEEPING.id);
		});

		it("leaves on the road an activity over to the report, which tells its end", async () => {
			givePlayer({
				...activityEndingIn(Effect.OCCUPIED.id, -1), insideCity: false
			});

			const response = await dispatch(CommandReportViewReq);

			expect(response).toEqual(viewsOf(response));
			expect(harness.row.effectId).toBe(Effect.OCCUPIED.id);
		});
	});

	describe("acted on, in a city", () => {
		function actionRequest(reactionType: string): object {
			return {
				mapLocationId: mapOfCity(CITY_ID),
				actionId: buildCityView(citySnapshot()).actions.find(action => action.reaction.type === reactionType)?.id
			};
		}

		it("does the action, and sends the refreshed city before its result when the action returns to it", async () => {
			const refreshed = citySnapshot({ doctorPrice: 250 });
			vi.mocked(buildCitySnapshot).mockResolvedValueOnce(citySnapshot())
				.mockResolvedValueOnce(refreshed);

			const response = await dispatch(CommandReportCityActionReq, actionRequest(ReactionCollectorHomeChestCloseReaction.name));

			expect(response).toHaveLength(2);
			expect(response[0]).toMatchObject({ city: buildCityView(refreshed) });
			expect(response[1]).toEqual(EXECUTED);
			expect(BlockingUtils.isPlayerBlocked(APP_KEYCLOAK_ID)).toBe(false);
		});

		it("does nothing when the offer changed since it was shown", async () => {
			const request = actionRequest(ReactionCollectorDoctorReaction.name);
			vi.mocked(buildCitySnapshot).mockResolvedValue(citySnapshot({ doctorPrice: 9999 }));
			givePlayer({ money: 10_000 });

			expect(await dispatch(CommandReportCityActionReq, request)).toEqual([STALE]);
			expect(harness.row.money).toBe(10_000);
		});

		it.each([
			["left the city", { insideCity: false }],
			["moved to another city", { mapLinkId: linkTo(mapOfCity(OTHER_CITY_ID)) }]
		])("does nothing when the player %s from another front end", async (_what, moved) => {
			vi.mocked(Players.getByKeycloakId).mockImplementationOnce(() => {
				const beforeMoving = harness.caller();
				givePlayer(moved);
				return Promise.resolve(beforeMoving);
			});

			expect(await dispatch(CommandReportCityActionReq, actionRequest(ReactionCollectorHomeChestCloseReaction.name))).toEqual([STALE]);
		});

		it("holds the player while the action runs, and frees them even when it fails", async () => {
			let reasons: string[] = [];
			vi.mocked(buildCitySnapshot).mockImplementation(() => {
				reasons = BlockingUtils.getPlayerBlockingReason(APP_KEYCLOAK_ID);
				return Promise.reject(new Error("database gone"));
			});

			await expect(dispatch(CommandReportCityActionReq, actionRequest(ReactionCollectorHomeChestCloseReaction.name)))
				.rejects.toThrow("database gone");
			expect(reasons).toEqual([BlockingConstants.REASONS.REPORT_COMMAND]);
			expect(BlockingUtils.isPlayerBlocked(APP_KEYCLOAK_ID)).toBe(false);
		});

		it("refuses a player whose menu opened on Discord while their requirements were checked, and leaves it open", async () => {
			BlockingUtils.blockPlayer(APP_KEYCLOAK_ID, BlockingConstants.REASONS.REPORT_COMMAND);
			const response: CrowniclesPacket[] = [];

			await ReportViewCommand.cityAction(
				response,
				harness.caller(),
				Object.assign(new CommandReportCityActionReq(), actionRequest(ReactionCollectorHomeChestCloseReaction.name)),
				APP_CONTEXT
			);

			expect(response).toEqual([
				makePacket(BlockedPacket, {
					keycloakId: APP_KEYCLOAK_ID, reasons: [BlockingConstants.REASONS.REPORT_COMMAND]
				})
			]);
			expect(BlockingUtils.isPlayerBlocked(APP_KEYCLOAK_ID)).toBe(true);
		});
	});
});
