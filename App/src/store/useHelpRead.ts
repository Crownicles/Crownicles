import { useEffect } from "react";
import { HelpReq } from "ws-packets/src/fromClient/HelpReq";
import { makeFromClientPacket } from "ws-packets/src/MakePackets";
import { WebSocketClient } from "@/src/networking/WebSocketClient";

/** Reading the guide is what the campaign counts as asking for help; Core only answers through the missions it completes. */
export function useHelpRead(): void {
	useEffect(() => {
		WebSocketClient.getInstance().sendPacket(makeFromClientPacket(HelpReq, {}), {});
	}, []);
}
