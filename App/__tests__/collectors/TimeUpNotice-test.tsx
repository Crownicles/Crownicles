import {
	render, screen
} from "@testing-library/react-native";
import {
	BIG_EVENT_DATA_KINDS, BIG_EVENT_END_POSSIBILITY_ID, CITY_DATA_KINDS
} from "ws-packets/src/fromServer/collectors";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import { eventSilence } from "@/src/collectors/EventSilence";
import { TimeUpNotice } from "@/src/collectors/TimeUpNotice";

const EVENT = { data: {
	type: BIG_EVENT_DATA_KINDS.COLLECTOR, data: { eventId: 18 }
} } as ReactionCollectorCreation;
const CITY = { data: {
	type: CITY_DATA_KINDS.CITY, data: {}
} } as unknown as ReactionCollectorCreation;

describe("an event that ran out of time", () => {
	beforeEach(() => eventSilence.reset());

	it("tells the player they did not answer", async () => {
		eventSilence.ask(EVENT);
		await render(<TimeUpNotice possibilityId={BIG_EVENT_END_POSSIBILITY_ID} />);
		expect(screen.getByText("Temps écoulé")).toBeTruthy();
		expect(screen.getByText("Vous n'avez pas répondu à temps.")).toBeTruthy();
	});

	it("still tells it once another menu has been opened and answered", async () => {
		eventSilence.ask(EVENT);
		eventSilence.ask(CITY);
		eventSilence.answer(CITY);
		await render(<TimeUpNotice possibilityId={BIG_EVENT_END_POSSIBILITY_ID} />);
		expect(screen.getByTestId("event-time-up")).toBeTruthy();
	});

	it.each([
		{
			case: "the player chose to do nothing",
			before: (): void => {
				eventSilence.ask(EVENT);
				eventSilence.answer(EVENT);
			},
			possibilityId: BIG_EVENT_END_POSSIBILITY_ID
		},
		{
			case: "this session never showed the event", before: (): void => undefined, possibilityId: BIG_EVENT_END_POSSIBILITY_ID
		},
		{
			case: "an affection chose for the player", before: (): void => eventSilence.ask(EVENT), possibilityId: BIG_EVENT_END_POSSIBILITY_ID, drawnAtRandom: true
		},
		{
			case: "the event ended on a choice", before: (): void => eventSilence.ask(EVENT), possibilityId: "search"
		}
	])("says nothing when $case", async ({
		before, possibilityId, drawnAtRandom = false
	}) => {
		before();
		await render(<TimeUpNotice possibilityId={possibilityId} drawnAtRandom={drawnAtRandom} />);
		expect(screen.queryByTestId("event-time-up")).toBeNull();
	});
});
