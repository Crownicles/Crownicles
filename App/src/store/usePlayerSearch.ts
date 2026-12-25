import {
	useCallback, useEffect, useRef, useState
} from "react";
import { makeFromClientPacket } from "ws-packets/src/MakePackets";
import { PlayerSearchReq } from "ws-packets/src/fromClient/PlayerSearchReq";
import { PlayerSearchRes } from "ws-packets/src/fromServer/common/PlayerSearchRes";
import {
	FoundPlayer, PlayerSearchPurpose
} from "ws-packets/src/objects/PlayerSearch";
import {
	GameAnswer, GameClient
} from "@/src/networking/GameClient";
import { commandRejectionMessage } from "@/src/display/CommandRejection";
import { i18n } from "@/src/translations/i18n";

/** The pause in the typing after which the name is looked for, so that each letter does not cost a search. */
export const TYPING_PAUSE_MS = 400;

export type PlayerSearchState =

	/** Not enough letters to look for anyone. */
	| { status: "idle" }
	| { status: "searching" }
	| {
		status: "found"; players: FoundPlayer[];
	}
	| {
		status: "failed"; message: string;
	};

function searchState(answer: GameAnswer<PlayerSearchRes>): PlayerSearchState {
	if (answer.kind === "rejected") {
		return {
			status: "failed", message: commandRejectionMessage(answer.packet.rejection)
		};
	}
	if (answer.kind !== "answer") {
		return {
			status: "failed", message: i18n.t("app:common.connectionError")
		};
	}
	const { outcome } = answer.packet;
	return outcome.type === "found"
		? {
			status: "found", players: outcome.players
		}
		: {
			status: "failed", message: i18n.t(`app:playerSearch.${outcome.type}`)
		};
}

/** Looks for players by name as the player types: only the answer to the last text counts. */
export function usePlayerSearch(purpose: PlayerSearchPurpose, minLength: number): {
	text: string; state: PlayerSearchState; type: (text: string) => void; retry: () => void;
} {
	const [text, setText] = useState("");
	const [state, setState] = useState<PlayerSearchState>({ status: "idle" });
	const latest = useRef(0);
	const pause = useRef<ReturnType<typeof setTimeout>>(undefined);

	/** Whatever is still on its way answers a text that is no longer the one shown. */
	const forgetPending = useCallback((): void => {
		clearTimeout(pause.current);
		latest.current++;
	}, []);
	useEffect(() => forgetPending, [forgetPending]);

	const search = (name: string): void => {
		const current = latest.current;
		GameClient.request(makeFromClientPacket(PlayerSearchReq, {
			search: name, purpose
		}), PlayerSearchRes)
			.then(answer => {
				if (current === latest.current) {
					setState(searchState(answer));
				}
			})
			.catch(console.error);
	};

	const lookFor = (typed: string, delay: number): void => {
		forgetPending();
		const name = typed.trim();
		if (name.length < minLength) {
			setState({ status: "idle" });
			return;
		}
		setState({ status: "searching" });
		pause.current = setTimeout(() => search(name), delay);
	};

	return {
		text,
		state,
		type: (typed): void => {
			setText(typed);

			// A space added at the end looks for the same name.
			if (typed.trim() !== text.trim()) {
				lookFor(typed, TYPING_PAUSE_MS);
			}
		},
		retry: (): void => lookFor(text, 0)
	};
}
