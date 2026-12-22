import {
	CrowniclesPacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { readdirSync } from "fs";
import { FromServerPacket } from "../../../../WsPackets/src/fromServer/FromServerPacket";
import { FromServerPacketLike } from "../../../../WsPackets/src/MakePackets";

/**
 * Properties saved for each server translator
 */
type ServerTranslatorProperties = {
	translatorFunc: ServerTranslatorFunction<CrowniclesPacket, FromServerPacket>;
	protoName: string;
};

/**
 * Map of all server translators
 */
const serverTranslators = new Map<string, ServerTranslatorProperties>();

/**
 * Class type of a packet coming from Core over MQTT. Core is not minified, so its class name is
 * the identifier the broker carries.
 */
type CrowniclesPacketLike<Packet extends CrowniclesPacket> = new () => Packet;

/**
 * Function type of server translator
 */
type ServerTranslatorFunction<T extends CrowniclesPacket, U extends FromServerPacket> = (context: PacketContext, packet: T) => Promise<U>;

/**
 * Register how a packet of Core is translated for the app
 * @param packet The packet type to translate from
 * @param proto The packet type to translate to
 * @param translate
 */
export function registerServerTranslator<T extends CrowniclesPacket, U extends FromServerPacket>(
	packet: CrowniclesPacketLike<T>,
	proto: FromServerPacketLike<U>,
	translate: ServerTranslatorFunction<T, U>
): void {
	serverTranslators.set(packet.name, {
		translatorFunc: translate as unknown as ServerTranslatorFunction<CrowniclesPacket, FromServerPacket>,
		protoName: proto.wireName
	});
	CrowniclesLogger.info(`[ServerTranslator] Registered ${packet.name}`);
}

/**
 * Decorator to register a server translator
 * @param packet The packet type to translate from
 * @param proto The protobuf type to translate to
 */
export const fromServerTranslator = <T extends CrowniclesPacket, U extends FromServerPacket>(packet: CrowniclesPacketLike<T>, proto: FromServerPacketLike<U>) =>
	<V>(_target: V, _prop: string, descriptor: TypedPropertyDescriptor<ServerTranslatorFunction<T, U>>): void => {
		registerServerTranslator(packet, proto, descriptor.value!);
	};

/**
 * Register all server translators
 * It will import all files in the translators directory and register the translators
 * decorated with @fromServerTranslator
 */
export async function registerAllServerTranslators(): Promise<void> {
	for (const file of readdirSync("dist/RestWs/src/packets/fromServer/translators", {
		recursive: true
	})) {
		if (file.toString().endsWith(".js")) {
			await import(`./translators/${file.toString().substring(0, file.length - 3)}`);
		}
	}
}

/**
 * Get a server translator by name
 * @param packetName Server packet name
 */
export function getServerTranslator(packetName: string): ServerTranslatorProperties | undefined {
	return serverTranslators.get(packetName);
}
