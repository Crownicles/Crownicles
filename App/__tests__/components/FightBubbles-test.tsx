import {
	act, fireEvent, render, screen, within
} from "@testing-library/react-native";
import { ScrollView } from "react-native";
import { FightLogEntry } from "ws-packets/src/objects/Fight";
import { FightBubbles } from "@/src/components/FightBubbles";
import { FightEventStory } from "@/src/components/FightDetails";
import { useLargeText } from "@/src/design/useLargeText";
import { fightNarrative } from "@/src/display/Fight";
import { plainStory } from "@/src/display/Markdown";
import { fightStoriesPreference } from "@/src/preferences/FightPreference";
import { FightLogRecord } from "@/src/store/FightStore";

jest.mock("@/src/design/useLargeText", () => ({ useLargeText: jest.fn(() => false) }));

function event(sequence: number, isSelf: boolean, entry: Partial<FightLogEntry> = {}): FightLogRecord {
	return {
		sequence,
		entry: {
			fightId: "thread",
			fighter: {
				isSelf, name: isSelf ? "Aster" : "Brume"
			},
			fightActionId: "simpleAttack",
			status: "normal",
			...entry
		}
	};
}

const FIGHT = [
	event(1, true),
	event(2, false),
	event(3, true, {
		status: "critical", fightActionEffectDealt: { damages: 60 }
	}),
	event(4, false, {
		fightActionId: "poisoned", status: "active", fightActionEffectDealt: { damages: 17 }
	})
];

function thread(records: FightLogRecord[], ownTurn = true, resumed = false): React.JSX.Element {
	return <FightBubbles records={records} resumed={resumed} landed opponentName="Brume" ownTurn={ownTurn} />;
}

/** The end of a drag, that far from the end of the thread. */
function draggedTo(fromEnd: number): object {
	return { nativeEvent: {
		contentOffset: { y: 1000 - 300 - fromEnd }, contentSize: { height: 1000 }, layoutMeasurement: { height: 300 }
	} };
}

describe("the thread of a fight (#5303)", () => {
	afterEach(async () => {
		jest.mocked(useLargeText).mockReturnValue(false);
		await act(async () => fightStoriesPreference.set(true));
	});

	it("says at its top that the start is missing from a fight taken up on its way", async () => {
		const view = await render(thread(FIGHT, true, true));
		expect(screen.getByText(/Combat repris/u)).toBeTruthy();
		await view.rerender(thread(FIGHT));
		expect(screen.queryByText(/Combat repris/u)).toBeNull();
	});

	it("tells a critical in the very words of the journal, where only a screen reader needs to hear who acts", async () => {
		await render(<FightEventStory record={FIGHT[2]} />);
		const journal = plainStory(fightNarrative(FIGHT[2].entry, FIGHT[2].sequence));
		expect(journal).toMatch(/^Aster .*attaque simple/iu);
		expect(screen.getByText(journal)).toBeTruthy();

		await render(thread(FIGHT));
		const bubble = screen.getAllByTestId("fight-bubble-self")[1];
		expect(bubble.props.accessibilityLabel).toContain(journal);
		const told = journal.slice("Aster ".length);
		expect(within(bubble).getByText(`${told[0].toUpperCase()}${told.slice(1)}`)).toBeTruthy();
	});

	it("only names the great blows for a player who wants a quieter fight, and still says how they went", async () => {
		await act(async () => fightStoriesPreference.set(false));
		await render(thread([...FIGHT, event(5, true, { status: "missed" })]));
		const [
			, critical, , missed
		] = screen.getAllByTestId("fight-bubble-self");
		expect(within(critical).getByText("Attaque simple")).toBeTruthy();
		expect(within(critical).getByText("Critique !")).toBeTruthy();
		expect(within(missed).getByText("Manqué")).toBeTruthy();
		expect(screen.queryByText(/souffre/u)).toBeNull();
	});

	it("does not take its own movement for the player going back up", async () => {
		const toEnd = jest.spyOn(ScrollView.prototype, "scrollToEnd").mockImplementation(() => undefined);
		await render(thread(FIGHT));
		toEnd.mockClear();
		await fireEvent(screen.getByTestId("fight-bubbles"), "momentumScrollEnd", draggedTo(400));
		await fireEvent(screen.getByTestId("fight-bubbles"), "contentSizeChange", 300, 1000);
		expect(toEnd).toHaveBeenCalledTimes(1);
		toEnd.mockRestore();
	});

	it("names the fighter a state gnaws, whose bubble is on the other side", async () => {
		await render(thread(FIGHT));
		expect(within(screen.getAllByTestId("fight-bubble-self")[2]).getByText(/Brume souffre de son empoisonnement/u)).toBeTruthy();
	});

	it("keeps a sign on the line of its figure", async () => {
		await render(thread([event(1, true, { fightActionEffectReceived: { breath: -2 } })]));
		expect(screen.getByTestId("fight-bubble-self").props.accessibilityLabel).toContain(":\u00a0\u2212\u00a02");
	});

	it("follows the blows, waits for a player who went back up to read, and comes back when they have to play", async () => {
		const toEnd = jest.spyOn(ScrollView.prototype, "scrollToEnd").mockImplementation(() => undefined);
		const view = await render(thread(FIGHT.slice(0, 2), false));
		const scroll = screen.getByTestId("fight-bubbles");
		const grown = (): Promise<void> => fireEvent(scroll, "contentSizeChange", 300, 1000);
		toEnd.mockClear();
		await grown();
		expect(toEnd).toHaveBeenCalledTimes(1);

		await fireEvent(scroll, "scrollBeginDrag");
		await fireEvent(scroll, "scrollEndDrag", draggedTo(400));
		await grown();
		expect(toEnd).toHaveBeenCalledTimes(1);

		await fireEvent(scroll, "scrollEndDrag", draggedTo(5));
		await grown();
		expect(toEnd).toHaveBeenCalledTimes(2);

		await fireEvent(scroll, "scrollBeginDrag");
		await view.rerender(thread(FIGHT.slice(0, 2)));
		expect(toEnd).toHaveBeenCalledTimes(3);
		toEnd.mockRestore();
	});

	it("only lays the exchange going on in a page which scrolls already", async () => {
		jest.mocked(useLargeText).mockReturnValue(true);
		await render(thread(FIGHT));
		expect(screen.getAllByTestId(/^fight-bubble-(self|opponent)$/u)).toHaveLength(2);
	});
});
