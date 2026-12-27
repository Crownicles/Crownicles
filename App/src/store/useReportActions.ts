import { useEffect } from "react";
import {
	QueryClient, useQueryClient
} from "@tanstack/react-query";
import { makeFromClientPacket } from "ws-packets/src/MakePackets";
import { ReportReq } from "ws-packets/src/fromClient/ReportReq";
import {
	ReportCityActionReq, ReportViewReq
} from "ws-packets/src/fromClient/ReportViewReq";
import {
	ReportCityActionRes, ReportViewRes
} from "ws-packets/src/fromServer/report/ReportViewRes";
import { ReportReinforceSailReq } from "ws-packets/src/fromClient/ReportReinforceSailReq";
import { ReportReinforceSailRes } from "ws-packets/src/fromServer/report/ReportReinforceSailRes";
import { ReportTravelSummaryRes } from "ws-packets/src/fromServer/report/ReportTravelSummaryRes";
import {
	SetOffReq, WakeUpReq
} from "ws-packets/src/fromClient/ActivityExitReq";
import {
	ACTIVITY_EXIT_OUTCOMES, ActivityExitOutcome, ActivityExitRes
} from "ws-packets/src/fromServer/report/ActivityExitRes";
import {
	AffectionSheet, SET_OFF_REFUSALS
} from "ws-packets/src/objects/Affection";
import { CITY_DATA_KINDS } from "ws-packets/src/fromServer/collectors";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import { FromServerPacket } from "ws-packets/src/fromServer/FromServerPacket";
import { SmallEventResultRes } from "ws-packets/src/fromServer/smallEvents/SmallEventResultRes";
import { Blocked } from "ws-packets/src/fromServer/common/Blocked";
import { REPORT_CITY_ACTION_RESULTS } from "ws-packets/src/objects/ReportView";
import {
	GameAnswer, GameClient
} from "@/src/networking/GameClient";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import {
	GameMutation, useGameMutation
} from "@/src/store/useGameMutation";
import {
	RequestState, useGameQuery
} from "@/src/store/useGameQuery";
import {
	GAME_ENTITIES, gameKey
} from "@/src/store/GameEntities";
import { commandRejectionMessage } from "@/src/display/CommandRejection";
import { blockedAnswerMessage } from "@/src/display/BlockedAction";
import { i18n } from "@/src/translations/i18n";

function activityExitRefusal(outcome: ActivityExitOutcome): string | null {
	switch (outcome.type) {
		case ACTIVITY_EXIT_OUTCOMES.WAKE_UP_REFUSED:
			return i18n.t("commands:report.wakeUpRefused");
		case ACTIVITY_EXIT_OUTCOMES.SET_OFF_REFUSED:
			return outcome.cost
				? i18n.t("app:adventure.exits.tooWeak", { health: outcome.cost.healthCost })
				: i18n.t(`commands:report.setOffRefused.${SET_OFF_REFUSALS.NOT_SORE_FEET}`);
		default:
			return null;
	}
}

/** Why a request changed nothing, or null when Core did something with it. */
function answerRefusal<Packet extends FromServerPacket>(answer: GameAnswer<Packet>): string | null {
	switch (answer.kind) {
		case "rejected": return commandRejectionMessage(answer.packet.rejection);
		case "timeout": return i18n.t("app:common.connectionError");
		case "alternative": return answer.packetName === Blocked.wireName ? blockedAnswerMessage(answer) : null;
		default: return null;
	}
}

const REPORT_UPDATED_ENTITIES = [
	GAME_ENTITIES.REPORT,
	GAME_ENTITIES.PROFILE,
	GAME_ENTITIES.INVENTORY,
	GAME_ENTITIES.MISSIONS,
	GAME_ENTITIES.MAP
];

async function refreshReport(queryClient: QueryClient): Promise<void> {
	await Promise.all(REPORT_UPDATED_ENTITIES.map(entity => queryClient.invalidateQueries({ queryKey: gameKey(entity) })));
}

export function requestReportView(): Promise<GameAnswer<ReportViewRes>> {
	return GameClient.request(makeFromClientPacket(ReportViewReq, {}), ReportViewRes);
}

export function useReportView(): RequestState<ReportViewRes> {
	const queryClient = useQueryClient();
	useEffect(() => WebSocketClient.getInstance().registerPushedPacketHandler<ReportViewRes>(ReportViewRes.wireName, packet => {
		queryClient.setQueryData(gameKey(GAME_ENTITIES.REPORT), (): GameAnswer<ReportViewRes> => ({
			kind: "answer", packet
		}));
	}), [queryClient]);
	return useGameQuery(GAME_ENTITIES.REPORT, requestReportView);
}

/** The affection of the player, told by their journey or by the city they stand in. */
export function useAffectionSheet(): AffectionSheet | null {
	const report = useReportView();
	if (report.status !== "ready") {
		return null;
	}
	const {
		travel, city
	} = report.data;
	const citySheet = city?.data.type === CITY_DATA_KINDS.CITY ? city.data.data.snapshot?.affectionSheet : undefined;
	return travel?.affectionSheet ?? citySheet ?? null;
}

export function useReportAdvance(): GameMutation<void> {
	const queryClient = useQueryClient();
	return useGameMutation(async (): Promise<string | null> => {
		const answer = await GameClient.request(makeFromClientPacket(ReportReq, {}), ReportTravelSummaryRes, [
			ReactionCollectorCreation,
			SmallEventResultRes,
			Blocked
		]);
		const refusal = answerRefusal(answer);
		if (refusal !== null) {
			return refusal;
		}
		await refreshReport(queryClient);
		return null;
	});
}

/** Leaves a sleep or a rest before its end: what came of it is told by the report event store. */
export function useActivityExit(): GameMutation<typeof WakeUpReq | typeof SetOffReq> {
	const queryClient = useQueryClient();
	return useGameMutation(async (request): Promise<string | null> => {
		const answer = await GameClient.request(makeFromClientPacket(request, {}), ActivityExitRes, [Blocked]);
		const refusal = answerRefusal(answer);
		if (refusal !== null || answer.kind !== "answer") {
			return refusal;
		}
		await refreshReport(queryClient);
		return activityExitRefusal(answer.packet.outcome);
	});
}

/** Asks to reinforce the sail of the boat: the confirmation Core answers with opens over the report. */
export function useSailReinforcement(): GameMutation<void> {
	return useGameMutation(async (): Promise<string | null> => answerRefusal(
		await GameClient.request(makeFromClientPacket(ReportReinforceSailReq, {}), ReactionCollectorCreation, [ReportReinforceSailRes, Blocked])
	));
}

export function useReportCityAction(): GameMutation<ReportCityActionReq> {
	const queryClient = useQueryClient();
	return useGameMutation(async (choice: ReportCityActionReq): Promise<string | null> => {
		const answer = await GameClient.request(makeFromClientPacket(ReportCityActionReq, choice), ReportCityActionRes, [Blocked]);
		const refusal = answerRefusal(answer);
		if (refusal !== null || answer.kind !== "answer") {
			return refusal;
		}
		await refreshReport(queryClient);
		return answer.packet.result === REPORT_CITY_ACTION_RESULTS.STALE ? i18n.t("app:city.staleAction") : null;
	});
}
