import {
	useEffect, useRef, useState
} from "react";

type AnswerLock = {
	answered: boolean;

	/** Takes the lock before answering; false when an answer already left. */
	take: () => boolean;
};

/**
 * Lets a collector be answered once: two taps in the same frame send a single answer. An answer the
 * network lost gives the buttons back, once the store stops waiting for it.
 */
export function useAnswerLock(submitting: boolean): AnswerLock {
	const [answered, setAnswered] = useState(false);
	const [wasSubmitting, setWasSubmitting] = useState(submitting);
	const sent = useRef(false);
	if (wasSubmitting !== submitting) {
		setWasSubmitting(submitting);
		if (!submitting) {
			setAnswered(false);
		}
	}
	useEffect(() => {
		if (!submitting) {
			sent.current = false;
		}
	}, [submitting]);
	return {
		answered,
		take: (): boolean => {
			if (sent.current || submitting) {
				return false;
			}
			sent.current = true;
			setAnswered(true);
			return true;
		}
	};
}
