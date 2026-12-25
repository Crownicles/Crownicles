import { useEffect } from "react";
import { AppState } from "react-native";
import { AppPresenceReq } from "ws-packets/src/fromClient/AppPresenceReq";
import { makeFromClientPacket } from "ws-packets/src/MakePackets";
import { AuthStateEnum } from "@/src/authentication/AuthStateEnum";
import { WebSocketClient } from "@/src/networking/WebSocketClient";

/** Tells RestWs whether the player is looking at the app, so their other devices are not pushed what it shows, and in which language it speaks to them. */
export function useAppPresence(authState: AuthStateEnum, language: string): void {
	useEffect(() => {
		if (authState !== AuthStateEnum.LOGGED_IN) {
			return undefined;
		}
		const announce = (state: typeof AppState.currentState): void => {
			WebSocketClient.getInstance().sendIfOpen(makeFromClientPacket(AppPresenceReq, {
				foreground: state === "active", language
			}));
		};
		announce(AppState.currentState);
		const subscription = AppState.addEventListener("change", announce);
		return (): void => subscription.remove();
	}, [authState, language]);
}
