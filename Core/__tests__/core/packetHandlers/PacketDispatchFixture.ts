import { PacketListenerServer } from "../../../../Lib/src/packets/PacketListener";
import {
	CrowniclesPacket, PacketContext, PacketLike
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { setCrowniclesInstanceForTests } from "../../../src/app";
import { Crownicles } from "../../../src/core/bot/Crownicles";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";

// Every registration is logged, and so are the refusals: a silent logger, since the spies of a test are restored after it
CrowniclesLogger.init("error", ["console"], {});
CrowniclesLogger.silenceForTests();

const packetListener = new PacketListenerServer();

/*
 * The handlers register themselves when their file is loaded: this fixture must be imported before them.
 * They only reach the bot through its packet listener, a partial one is enough
 */
setCrowniclesInstanceForTests({ packetListener } as unknown as Crownicles);

export const APP_KEYCLOAK_ID = "keycloak-7";

export const APP_CONTEXT: PacketContext = {
	frontEndOrigin: "websocket",
	frontEndSubOrigin: "",
	keycloakId: APP_KEYCLOAK_ID,
	webSocket: {}
};

/**
 * Send a packet to the handler registered for it, as MQTT does: nothing guarantees the content of the fields
 */
export async function dispatch<T extends CrowniclesPacket>(
	PacketClass: PacketLike<T>,
	fields: object = {},
	context: PacketContext = APP_CONTEXT
): Promise<CrowniclesPacket[]> {
	const response: CrowniclesPacket[] = [];
	await packetListener.getListener(PacketClass.name)(response, context, Object.assign(new PacketClass(), fields));
	return response;
}
