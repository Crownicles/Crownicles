import { NotificationPacket } from "./NotificationPacket";

export class AlterationsEndedNotificationPacket extends NotificationPacket {
	alterationIds!: string[];
}
