import {
	useEffect, useRef, useState
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { makeFromClientPacket } from "ws-packets/src/MakePackets";
import {
	PetCaressReq, PetNickReq
} from "ws-packets/src/fromClient/PetCareReq";
import {
	PetCaressRes, PetNickRes
} from "ws-packets/src/fromServer/pet/PetCareRes";
import { Blocked } from "ws-packets/src/fromServer/common/Blocked";
import { OwnedPet } from "ws-packets/src/objects/OwnedPet";
import {
	GameAnswer, GameClient
} from "@/src/networking/GameClient";
import {
	GAME_ENTITIES, gameKey
} from "@/src/store/GameEntities";
import { commandRejectionMessage } from "@/src/display/CommandRejection";
import { caressReaction } from "@/src/display/PetDisplay";
import { blockedAnswerMessage } from "@/src/display/BlockedAction";
import { i18n } from "@/src/translations/i18n";

type PetCareAction = {
	type: "caress"; pet: OwnedPet;
} | {
	type: "rename"; nickname: string;
};
export type PetActions = {
	pending: boolean;
	message: string | null;

	/** The message says why the server turned the care down, rather than what it did. */
	failed: boolean;
	care: (action: PetCareAction) => Promise<boolean>;
	clearMessage: () => void;
};
function requestCare(action: PetCareAction): Promise<GameAnswer<PetCaressRes | PetNickRes>> {
	if (action.type === "caress") {
		return GameClient.request(makeFromClientPacket(PetCaressReq, {}), PetCaressRes, [Blocked]);
	}
	return GameClient.request(makeFromClientPacket(PetNickReq, { newNickname: action.nickname }), PetNickRes, [Blocked]);
}

function careFailure(answer: Exclude<GameAnswer<PetCaressRes | PetNickRes>, { kind: "answer" }>): string {
	if (answer.kind === "rejected") {
		return commandRejectionMessage(answer.packet.rejection);
	}
	return answer.kind === "alternative" ? blockedAnswerMessage(answer) : i18n.t("app:common.connectionError");
}

/** A caress is answered by the pet itself, in Discord's words; a renaming says what became of the name. */
function careResult(action: PetCareAction, packet: PetCaressRes | PetNickRes): string | null {
	if (action.type === "caress") {
		return caressReaction(action.pet);
	}
	if (!("foundPet" in packet)) {
		return null;
	}
	if (!packet.foundPet) {
		return i18n.t("app:pet.noPet");
	}
	if (!packet.nickNameIsAcceptable) {
		return i18n.t("app:pet.care.invalidNickname");
	}
	return packet.newNickname ? i18n.t("app:pet.care.renamed", { nickname: packet.newNickname }) : i18n.t("app:pet.care.cleared");
}

function careSucceeded(packet: PetCaressRes | PetNickRes): boolean {
	if (!("foundPet" in packet)) {
		return true;
	}
	return Boolean(packet.foundPet && packet.nickNameIsAcceptable);
}

export function usePetActions(): PetActions {
	const queryClient = useQueryClient();
	const [pending, setPending] = useState(false);
	const [message, setMessage] = useState<string | null>(null);
	const [failed, setFailed] = useState(false);
	const inFlight = useRef(false);
	const active = useRef(true);
	useEffect(() => {
		active.current = true;
		return (): void => {
			active.current = false;
		};
	}, []);
	const say = (text: string | null, refused: boolean): void => {
		if (!active.current) {
			return;
		}
		setMessage(text);
		setFailed(refused);
	};
	const care = async (action: PetCareAction): Promise<boolean> => {
		if (inFlight.current) {
			return false;
		}
		inFlight.current = true;
		setPending(true);
		try {
			const answer = await requestCare(action);
			if (answer.kind !== "answer") {
				say(careFailure(answer), true);
				return false;
			}
			for (const entity of [
				GAME_ENTITIES.PET,
				GAME_ENTITIES.PROFILE,
				GAME_ENTITIES.MISSIONS
			]) {
				await queryClient.invalidateQueries({ queryKey: gameKey(entity) });
			}
			const succeeded = careSucceeded(answer.packet);
			say(careResult(action, answer.packet), !succeeded);
			return succeeded;
		}
		catch {
			say(i18n.t("app:common.connectionError"), true);
			return false;
		}
		finally {
			inFlight.current = false;
			if (active.current) {
				setPending(false);
			}
		}
	};
	return {
		pending, message, failed, care, clearMessage: (): void => setMessage(null)
	};
}
