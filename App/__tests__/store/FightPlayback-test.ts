import {
	act, renderHook
} from "@testing-library/react-native";
import {
	FightLogRecord, FightSnapshot
} from "@/src/store/FightStore";
import { useFightPlayback } from "@/src/store/useFightPlayback";

const LONGEST_READING_MS = 6_500;

function blow(sequence: number): FightLogRecord {
	return {
		sequence,
		entry: {
			fightId: "fight", fighter: { isSelf: true }, fightActionId: "simpleAttack", status: "critical"
		}
	};
}

const FIGHT = {
	introduction: { fightId: "fight" }, logs: [blow(1), blow(2)], status: null, visible: true, playedSequence: 0
} as unknown as FightSnapshot;

describe("the playback of a fight", () => {
	beforeEach(() => jest.useFakeTimers());
	afterEach(() => jest.useRealTimers());

	it.each([
		[
			"the motion",
			"the reading",
			true
		],
		[
			"the reading",
			"the motion",
			false
		]
	])("moves on when %s ends before %s", async (_first, _second, motionFirst) => {
		const { result } = await renderHook(() => useFightPlayback(FIGHT));
		const parts = [
			(): void => result.current.finishMotion(),
			(): void => {
				jest.advanceTimersByTime(LONGEST_READING_MS);
			}
		];
		const [first, second] = motionFirst ? parts : parts.reverse();
		await act(async () => first());
		expect(result.current.record?.sequence).toBe(1);
		await act(async () => second());
		expect(result.current.record?.sequence).toBe(2);
	});

	it("moves on when a busy phone delivers both ends at once", async () => {
		const { result } = await renderHook(() => useFightPlayback(FIGHT));
		await act(async () => {
			result.current.finishMotion();
			jest.advanceTimersByTime(LONGEST_READING_MS);
		});
		expect(result.current.record?.sequence).toBe(2);
	});
});
