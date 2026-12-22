import {
	DataTypes, QueryInterface
} from "sequelize";
import { NotificationSendTypeEnum } from "../../../notifications/NotificationSendType";

export async function up({ context }: { context: QueryInterface }): Promise<void> {
	await context.addColumn("notifications", "alterationsEndedEnabled", {
		type: DataTypes.BOOLEAN,
		defaultValue: false
	});
	await context.addColumn("notifications", "alterationsEndedSendType", {
		type: DataTypes.INTEGER,
		defaultValue: NotificationSendTypeEnum.DM
	});
	await context.addColumn("notifications", "alterationsEndedChannelId", {
		// eslint-disable-next-line new-cap
		type: DataTypes.STRING(32)
	});
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	await context.removeColumn("notifications", "alterationsEndedEnabled");
	await context.removeColumn("notifications", "alterationsEndedSendType");
	await context.removeColumn("notifications", "alterationsEndedChannelId");
}
