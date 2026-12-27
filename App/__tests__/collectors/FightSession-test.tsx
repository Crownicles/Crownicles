import {
	act, fireEvent, render, screen
} from "@testing-library/react-native";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import { FightIntroductionRes } from "ws-packets/src/fromServer/fight/FightRes";
import { ReportBigEventResultRes } from "ws-packets/src/fromServer/report/ReportBigEventResultRes";
import { FightSession } from "@/src/collectors/FightCollector";
import {
	reportEventStore, useBigEventOutcome
} from "@/src/collectors/ReportEventStore";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import {
	fightStore, useFightHolds
} from "@/src/store/FightStore";

const mockNavigate = jest.fn();
jest.mock("expo-router", () => ({ useRouter: (): object => ({ navigate: mockNavigate }) }));
const mockOpen: { value: ReactionCollectorCreation[] } = { value: [] };
jest.mock("@/src/collectors/CollectorsContext", () => ({ useCollectors: (): object => ({
	open: mockOpen.value, react: jest.fn(), isAnswerPending: (): boolean => false
}) }));
jest.mock("@tanstack/react-query", () => ({ useQueryClient: (): object => ({ invalidateQueries: jest.fn().mockResolvedValue(undefined) }) }));
jest.mock("@/src/design/Sections", () => ({
	FULL_SCREEN_KINDS: {}, FullScreen: ({ children }: { children: React.ReactNode }): React.ReactNode => children
}));
jest.mock("@/src/components/FightBattle", () => {
	const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
	return { FightLiveView: ({ onClose }: { onClose: () => void }): React.ReactNode => <Text onPress={onClose}>battle</Text> };
});

const TURN_MS = 120_000;

/** The game answers a choice with its story and the start of the fight it leads to, all at once. */
function startEventFight(): void {
	const registry = Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry");
	registry.dispatch(ReportBigEventResultRes.wireName, Object.assign(new ReportBigEventResultRes(), {
		eventId: 1, possibilityId: "fight", outcomeId: "0"
	}));
	registry.dispatch(FightIntroductionRes.wireName, { introduction: {
		fightId: "event",
		initiator: { isSelf: true },
		opponent: {
			isSelf: false, monsterId: "veteran"
		},
		initiatorActions: [],
		opponentActions: []
	} });
	mockOpen.value = [
		Object.assign(new ReactionCollectorCreation(), {
			id: "turn",
			endTime: Date.now() + TURN_MS,
			data: {
				type: "fightAction", data: { fightId: "event" }
			},
			reactions: []
		})
	];
}

describe("the fight of an event", () => {
	beforeEach(() => jest.useFakeTimers());
	afterEach(async () => {
		await act(async () => {
			reportEventStore.reset();
			fightStore.reset();
		});
		mockOpen.value = [];
		jest.useRealTimers();
	});

	it("opens once the story which leads to it has been read", async () => {
		startEventFight();
		await render(<FightSession />);
		expect(screen.queryByText("battle")).toBeNull();
		await act(async () => reportEventStore.clear());
		expect(screen.getByText("battle")).toBeTruthy();
	});

	it("holds the player from the story to the fight, without a moment when the news could slip in", async () => {
		const held: boolean[] = [];
		function Probe(): null {
			const holds = useFightHolds();
			const reading = useBigEventOutcome() !== null;
			held.push(holds || reading);
			return null;
		}
		startEventFight();
		await render(<><Probe /><FightSession /></>);
		await act(async () => reportEventStore.clear());
		expect(screen.getByText("battle")).toBeTruthy();
		expect(held).not.toContain(false);
	});

	it("opens over a story left open while there still is time to play", async () => {
		startEventFight();
		await render(<FightSession />);
		await act(async () => jest.advanceTimersByTime(TURN_MS / 2 - 1_000));
		expect(screen.queryByText("battle")).toBeNull();
		await act(async () => jest.advanceTimersByTime(2_000));
		expect(screen.getByText("battle")).toBeTruthy();
	});
});

describe("the way out of a fight", () => {
	afterEach(async () => {
		await act(async () => fightStore.reset());
		mockNavigate.mockClear();
	});

	it.each([
		{
			name: "a duel to the arena, whatever tab the app opened on", opponent: { isSelf: false }, friendly: false, route: "/arena"
		},
		{
			name: "a friendly fight to where it was asked", opponent: { isSelf: false }, friendly: true, route: null
		},
		{
			name: "a boss to the road",
			opponent: {
				isSelf: false, monsterId: "veteran"
			},
			friendly: false,
			route: null
		}
	])("leads from $name", async ({
		opponent, friendly, route
	}) => {
		Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry").dispatch(FightIntroductionRes.wireName, { introduction: {
			fightId: "duel", initiator: { isSelf: true }, opponent, friendly, initiatorActions: [], opponentActions: []
		} });
		await render(<FightSession />);
		await fireEvent.press(screen.getByText("battle"));
		expect(screen.queryByText("battle")).toBeNull();
		expect(mockNavigate.mock.calls).toEqual(route ? [[route]] : []);
	});
});
