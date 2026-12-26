import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import { useSecondsLeft } from "@/src/collectors/CollectorPrompt";
import { useAnswerLock } from "@/src/collectors/useAnswerLock";

type CollectorAnswer = {
	locked: boolean; answered: boolean; secondsLeft: number; answer: (index: number) => void;
};

export function useCollectorAnswer(collector: ReactionCollectorCreation, onChoose: (index: number) => void, submitting: boolean): CollectorAnswer {
	const {
		answered, take
	} = useAnswerLock(submitting);
	const secondsLeft = useSecondsLeft(collector.endTime);
	const locked = submitting || answered || secondsLeft === 0;
	const answer = (index: number): void => {
		if (index < 0 || Date.now() >= collector.endTime) {
			return;
		}
		if (!locked && take()) {
			onChoose(index);
		}
	};
	return {
		locked, answered, secondsLeft, answer
	};
}
