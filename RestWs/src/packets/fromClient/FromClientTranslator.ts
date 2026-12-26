import {
	CrowniclesPacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { readdirSync } from "fs";
import { FromClientPacket } from "../../../../WsPackets/src/fromClient/FromClientPacket";
import { FromClientPacketLike } from "../../../../WsPackets/src/MakePackets";

/**
 * Map of all client translators
 */
const clientTranslators = new Map<string, ClientTranslatorFunction<FromClientPacket, CrowniclesPacket | null>>();

/**
 * Function type of client translator. It resolves to null when it answered the app itself, leaving nothing to ask Core.
 */
type ClientTranslatorFunction<T extends FromClientPacket, U extends CrowniclesPacket | null> = (context: PacketContext, packet: T) => Promise<U>;

/**
 * Decorator to register a client translator
 * @param packet The packet type to translate from
 */
export const fromClientTranslator = <T extends FromClientPacket, U extends CrowniclesPacket | null>(packet: FromClientPacketLike<T>) =>
	<V>(_target: V, _prop: string, descriptor: TypedPropertyDescriptor<ClientTranslatorFunction<T, U>>): void => {
		// A translator only accepts its own packet type: the map cannot express the pairing between the wire name and T
		clientTranslators.set(packet.wireName, descriptor.value! as unknown as ClientTranslatorFunction<FromClientPacket, CrowniclesPacket | null>);
		CrowniclesLogger.info(`[ClientTranslator] Registered ${packet.wireName}`);
	};

/**
 * Register all client translators
 * It will import all files in the translators directory and register the translators
 * decorated with @fromClientTranslator
 */
export async function registerAllClientTranslators(): Promise<void> {
	for (const file of readdirSync("dist/RestWs/src/packets/fromClient/translators", {
		recursive: true
	})) {
		if (file.toString().endsWith(".js")) {
			await import(`./translators/${file.toString().substring(0, file.length - 3)}`);
		}
	}
}

/**
 * Get a client translator by name
 * @param protoName The name of the protobuf type
 */
export function getClientTranslator(protoName: string): ClientTranslatorFunction<FromClientPacket, CrowniclesPacket | null> | undefined {
	return clientTranslators.get(protoName);
}
