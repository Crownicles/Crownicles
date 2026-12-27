import { ReactElement } from "react";
import { Text } from "react-native";
import {
	act, fireEvent, screen, waitFor
} from "@testing-library/react-native";
import {
	COMMAND_REJECTIONS, CommandRejection, UNAVAILABILITY_CAUSES
} from "ws-packets/src/objects/CommandRejection";
import { CommandRejected } from "ws-packets/src/fromServer/common/CommandRejected";
import { TopRes } from "ws-packets/src/fromServer/fight/RankingsRes";
import { AppConstants } from "@/src/AppConstants";
import { GameClient } from "@/src/networking/GameClient";
import { GameQueryContent } from "@/src/components/GameQueryContent";
import { GAME_ENTITIES } from "@/src/store/GameEntities";
import {
	RankingSelection, useRankings
} from "@/src/store/useRankings";
import { renderWithGameQuery } from "@/src/testing/testUtils";

jest.mock("@/src/networking/GameClient", () => ({ GameClient: { request: jest.fn() } }));
jest.mock("@/src/gameServices/GameServices", () => ({ gameServicesStore: { recordRanking: (): Promise<void> => Promise.resolve() } }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string): string => key } }));

const SELECTION = {
	dataType: "score", timing: "week"
} as unknown as RankingSelection;

function refuse(rejection: CommandRejection): void {
	jest.mocked(GameClient.request).mockResolvedValue({
		kind: "rejected", packet: Object.assign(new CommandRejected(), { rejection })
	});
}

function resume(): void {
	jest.mocked(GameClient.request).mockResolvedValue({
		kind: "answer", packet: new TopRes()
	});
}

function Board(): ReactElement {
	const state = useRankings(SELECTION);
	return <GameQueryContent state={state} entity={GAME_ENTITIES.RANKINGS}>{(): ReactElement => <Text>board</Text>}</GameQueryContent>;
}

describe("a screen the game refuses to fill", () => {
	it.each([
		{
			cause: UNAVAILABILITY_CAUSES.RESET, message: "error:resetIsNow"
		},
		{
			cause: UNAVAILABILITY_CAUSES.SEASON_END, message: "error:seasonEndIsNow"
		},
		{
			cause: UNAVAILABILITY_CAUSES.MAINTENANCE, message: "error:maintenance"
		},
		{
			cause: UNAVAILABILITY_CAUSES.INTERNAL, message: "app:requirements.internal"
		}
	])("says why and lets the player ask again when it may pass ($cause)", async ({
		cause, message
	}) => {
		refuse({
			type: COMMAND_REJECTIONS.UNAVAILABLE, cause
		});
		await renderWithGameQuery(<Board />);
		expect(await screen.findByText(message)).toBeTruthy();
		resume();
		await fireEvent.press(screen.getByRole("button", { name: "app:common.retry" }));
		expect(await screen.findByText("board")).toBeTruthy();
	});

	it.each<CommandRejection>([
		{
			type: COMMAND_REJECTIONS.UNAVAILABLE, cause: UNAVAILABILITY_CAUSES.BANNED
		},
		{
			type: COMMAND_REJECTIONS.LEVEL, requiredLevel: 8
		}
	])("offers no second try against a rule of the game ($type)", async rejection => {
		refuse(rejection);
		await renderWithGameQuery(<Board />);
		await waitFor(() => expect(screen.queryByText("app:common.loading")).toBeNull());
		expect(screen.queryByRole("button")).toBeNull();
	});

	it("brings the rankings back by itself after the weekly reset", async () => {
		jest.useFakeTimers();
		try {
			refuse({
				type: COMMAND_REJECTIONS.UNAVAILABLE, cause: UNAVAILABILITY_CAUSES.RESET
			});
			await renderWithGameQuery(<Board />);
			expect(await screen.findByText("error:resetIsNow")).toBeTruthy();
			resume();
			await act(async () => {
				await jest.advanceTimersByTimeAsync(AppConstants.GAME_PAUSE_RETRY_TIME);
			});
			expect(screen.getByText("board")).toBeTruthy();
		}
		finally {
			jest.useRealTimers();
		}
	});
});
