import {
	CommandPushDevicesForgetReq, CommandPushDeviceUnregisterReq
} from "../../../Lib/src/packets/commands/CommandPushDevicePacket";
import {
	CrowniclesPacket, makePacket
} from "../../../Lib/src/packets/CrowniclesPacket";
import { ContextConstants } from "../constants/ContextConstants";
import { MqttManager } from "../mqtt/MqttManager";

function tellCore(keycloakId: string, packet: CrowniclesPacket): void {
	MqttManager.globalMqttClient.sendToBackEnd({
		frontEndOrigin: ContextConstants.FRONT_END_ORIGIN,
		frontEndSubOrigin: ContextConstants.FRONT_END_SUB_ORIGIN,
		keycloakId,
		webSocket: {}
	}, packet);
}

/** Core forgets the device through the same packet the app sends when logging out. */
export function forgetDevice(keycloakId: string, token: string): void {
	tellCore(keycloakId, makePacket(CommandPushDeviceUnregisterReq, { token }));
}

/** The account was deleted: the devices it was used on must not be told of a game they left. */
export function forgetEveryDevice(keycloakId: string): void {
	tellCore(keycloakId, makePacket(CommandPushDevicesForgetReq, {}));
}
