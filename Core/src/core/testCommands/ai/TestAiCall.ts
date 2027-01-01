import {
	DataTypes, Model, Op, Sequelize
} from "sequelize";
import { TestAiConstants } from "../../../../../Lib/src/constants/TestAiConstants";

/**
 * A paid call to the Claude API made by the /ai test command. It belongs to the account of the tester and not to their
 * player, whom the test commands can replace or destroy
 */
export class TestAiCall extends Model {
	declare readonly id: number;

	declare readonly keycloakId: string;

	declare readonly model: string;

	declare readonly request: string;

	declare readonly inputTokens: number;

	declare readonly cacheWriteTokens: number;

	declare readonly cacheReadTokens: number;

	declare readonly outputTokens: number;

	/** Millionths of a dollar: a price per million tokens is the cost of a token in this unit */
	declare readonly costMicroDollars: number;

	declare updatedAt: Date;

	declare createdAt: Date;
}

export type TestAiCallData = Pick<TestAiCall, "keycloakId" | "model" | "request" | "inputTokens" | "cacheWriteTokens" | "cacheReadTokens" | "outputTokens" | "costMicroDollars">;

export class TestAiCalls {
	static async record(call: TestAiCallData): Promise<void> {
		await TestAiCall.create({ ...call });
	}

	static getSince(date: Date): Promise<TestAiCall[]> {
		return TestAiCall.findAll({ where: { createdAt: { [Op.gte]: date } } });
	}

	static async getCostSince(keycloakId: string, date: Date): Promise<number> {
		return Number(await TestAiCall.sum("costMicroDollars", {
			where: {
				keycloakId, createdAt: { [Op.gte]: date }
			}
		}) ?? 0);
	}
}

/**
 * Create the table of the calls if it is missing. There is no migration for it, so that it only exists on the test
 * servers: only call it in test mode
 */
export async function initTestAiCalls(sequelize: Sequelize): Promise<void> {
	TestAiCall.init({
		id: {
			type: DataTypes.INTEGER,
			primaryKey: true,
			autoIncrement: true
		},
		keycloakId: {
			type: DataTypes.STRING(64), // eslint-disable-line new-cap
			allowNull: false
		},
		model: {
			type: DataTypes.STRING(64), // eslint-disable-line new-cap
			allowNull: false
		},
		request: {
			type: DataTypes.STRING(TestAiConstants.MAX_REQUEST_LENGTH), // eslint-disable-line new-cap
			allowNull: false
		},
		inputTokens: {
			type: DataTypes.INTEGER,
			allowNull: false
		},
		cacheWriteTokens: {
			type: DataTypes.INTEGER,
			allowNull: false
		},
		cacheReadTokens: {
			type: DataTypes.INTEGER,
			allowNull: false
		},
		outputTokens: {
			type: DataTypes.INTEGER,
			allowNull: false
		},
		costMicroDollars: {
			type: DataTypes.INTEGER,
			allowNull: false
		},
		updatedAt: { type: DataTypes.DATE },
		createdAt: { type: DataTypes.DATE }
	}, {
		sequelize,
		tableName: "test_ai_calls",
		freezeTableName: true,
		indexes: [{ fields: ["keycloakId", "createdAt"] }]
	});
	await TestAiCall.sync();
}
