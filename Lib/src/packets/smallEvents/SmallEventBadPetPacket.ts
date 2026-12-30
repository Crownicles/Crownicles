import {
	PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { SmallEventWithKarma } from "./SmallEventPacket";

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class SmallEventBadPetPacket extends SmallEventWithKarma {
	loveLost!: number;

	interactionType!: string;

	petId!: number;

	sex!: string;

	petNickname?: string;
}
