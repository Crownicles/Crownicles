import { ReportBigEventResultRes } from "ws-packets/src/fromServer/report/ReportBigEventResultRes";
import { SmallEventLotteryWinRes } from "ws-packets/src/fromServer/smallEvents/SmallEventLotteryRes";
import { SmallEventResultRes } from "ws-packets/src/fromServer/smallEvents/SmallEventResultRes";
import { SmallEventChoiceResultRes } from "ws-packets/src/fromServer/smallEvents/SmallEventChoiceResultRes";
import {
	SmallEventWitchResultRes, WITCH_OUTCOMES
} from "ws-packets/src/fromServer/smallEvents/SmallEventWitchResultRes";
import { ReportUseTokensAcceptedRes } from "ws-packets/src/fromServer/report/ReportTokenRes";
import { ActivityExitRes } from "ws-packets/src/fromServer/report/ActivityExitRes";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import { reportEventStore } from "@/src/collectors/ReportEventStore";

function outcome(): ReportBigEventResultRes {
	return {
		eventId: 19,
		possibilityId: "cook",
		outcomeId: "success",
		score: 15,
		experience: 10,
		health: -3,
		money: 20,
		energy: -2,
		gems: 1,
		tokens: 0,
		oneshot: false
	};
}

describe("ReportEventStore", () => {
	beforeEach((): void => {
		reportEventStore.reset();
	});

	it("keeps a pushed event result until the player continues", () => {
		const listener = jest.fn();
		const unsubscribe = reportEventStore.subscribe(listener);
		const registry = Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry");
		const result = outcome();

		registry.dispatch(ReportBigEventResultRes.wireName, result);

		expect(reportEventStore.getSnapshot()).toBe(result);
		expect(listener).toHaveBeenCalledTimes(1);
		reportEventStore.clear();
		expect(reportEventStore.getSnapshot()).toBeNull();
		expect(listener).toHaveBeenCalledTimes(2);
		unsubscribe();
	});

	it("keeps the lottery resolution until the player continues", () => {
		const registry = Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry");
		const result: SmallEventLotteryWinRes = {
			lostTime: 300_000,
			winAmount: 40,
			winReward: "money",
			level: "medium"
		};

		registry.dispatch(SmallEventLotteryWinRes.wireName, result);

		expect(reportEventStore.getLotterySnapshot()).toEqual({
			kind: "win", packet: result
		});
		reportEventStore.clearLottery();
		expect(reportEventStore.getLotterySnapshot()).toBeNull();
	});

	it("keeps a token result until the player continues", () => {
		const registry = Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry");
		const result: ReportUseTokensAcceptedRes = {
			tokensSpent: 2, isArrived: true
		};

		registry.dispatch(ReportUseTokensAcceptedRes.wireName, result);

		expect(reportEventStore.getTokenSnapshot()).toEqual({
			kind: "used", packet: result
		});
		reportEventStore.clearTokens();
		expect(reportEventStore.getTokenSnapshot()).toBeNull();
	});

	it("absorbs a generic mini-event marker without creating UI state", () => {
		const listener = jest.fn();
		const unsubscribe = reportEventStore.subscribe(listener);
		const registry = Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry");
		const result = {
			eventName: "SmallEventShopRefusePacket", data: {}
		} as SmallEventResultRes;

		registry.dispatch(SmallEventResultRes.wireName, result);

		expect(listener).not.toHaveBeenCalled();
		unsubscribe();
	});

	it("shows the astronomer at once instead of waiting for his result in silence", () => {
		const registry = Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry");
		const searching = {
			eventName: "SmallEventSpaceInitialPacket", data: {}
		} as SmallEventResultRes;
		const found = {
			eventName: "SmallEventSpaceResultPacket",
			data: {
				chosenEvent: "neoWS", values: { mainValue: 3 }
			}
		} as SmallEventResultRes;

		registry.dispatch(SmallEventResultRes.wireName, searching);
		expect(reportEventStore.getAutomaticSnapshot()).toBe(searching);
		registry.dispatch(SmallEventResultRes.wireName, found);
		expect(reportEventStore.getAutomaticSnapshot()).toBe(found);
	});

	it.each([
		{
			name: "an automatic mini-event result",
			wireName: SmallEventResultRes.wireName,
			result: {
				eventName: "SmallEventWinHealthPacket", data: { amount: 12 }
			} as SmallEventResultRes,
			snapshot: (): unknown => reportEventStore.getAutomaticSnapshot(),
			clear: (): void => reportEventStore.clearAutomatic()
		},
		{
			name: "the detailed witch result",
			wireName: SmallEventWitchResultRes.wireName,
			result: {
				ingredientId: "greenApple",
				isIngredient: true,
				forceEffect: false,
				effectId: "sick",
				timeLostMinutes: 0,
				lifeLoss: 10,
				outcome: WITCH_OUTCOMES.POTION
			} as SmallEventWitchResultRes,
			snapshot: (): unknown => reportEventStore.getWitchSnapshot(),
			clear: (): void => reportEventStore.clearWitch()
		},
		{
			name: "an interactive small-event result",
			wireName: SmallEventChoiceResultRes.wireName,
			result: { result: {
				event: "fightPet", outcome: "success", actionId: "attack", isFemale: false
			} } as SmallEventChoiceResultRes,
			snapshot: (): unknown => reportEventStore.getChoiceSnapshot(),
			clear: (): void => reportEventStore.clearChoice()
		}
	])("keeps $name until the player continues", ({
		wireName, result, snapshot, clear
	}) => {
		const registry = Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry");

		registry.dispatch(wireName, result);

		expect(snapshot()).toBe(result);
		clear();
		expect(snapshot()).toBeNull();
	});

	it("leaves a refused way out to the screen that asked for it", () => {
		const registry = Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry");
		registry.dispatch(ActivityExitRes.wireName, { outcome: { type: "wakeUpRefused" } });

		expect(reportEventStore.getActivityExitSnapshot()).toBeNull();
	});

	it("clears every pending result when the player session ends", () => {
		const registry = Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry");
		registry.dispatch(ReportBigEventResultRes.wireName, outcome());
		registry.dispatch(SmallEventResultRes.wireName, {
			eventName: "SmallEventDoNothingPacket", data: {}
		});
		registry.dispatch(ActivityExitRes.wireName, { outcome: {
			type: "setOff",
			healthLost: 5,
			affection: {
				id: "slow", endTime: 1
			}
		} });
		expect(reportEventStore.getActivityExitSnapshot()).not.toBeNull();

		reportEventStore.reset();

		expect(reportEventStore.getSnapshot()).toBeNull();
		expect(reportEventStore.getAutomaticSnapshot()).toBeNull();
		expect(reportEventStore.getActivityExitSnapshot()).toBeNull();
	});
});
