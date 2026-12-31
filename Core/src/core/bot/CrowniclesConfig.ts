import { parse } from "toml";
import { readFileSync } from "fs";
import {
	DatabaseConfiguration, DatabasePoolConfiguration
} from "../../../../Lib/src/database/DatabaseConfiguration";
import {
	createMqttPrefix, MqttPrefix
} from "../../../../Lib/src/utils/MqttTopicUtils";

/**
 * Represents the main constants of the bot
 */
export interface CrowniclesConfig {
	MODE_MAINTENANCE: boolean;
	TEST_MODE: boolean;
	PREFIX: MqttPrefix;
	MARIADB_HOST: string;
	MARIADB_USER: string;
	MARIADB_PASSWORD: string;
	MARIADB_ROOT_PASSWORD: string;
	MARIADB_PORT: number;
	MQTT_HOST: string;
	WEB_SERVER_PORT: number;
	LOG_LEVEL: string;
	LOG_LOCATIONS: string[];
	LOKI_HOST?: string;
	LOKI_USERNAME?: string;
	LOKI_PASSWORD?: string;

	/** Key of api.nasa.gov, for the solar storms of the sky calendar */
	NASA_API_KEY: string;

	/** Key of the Claude API, for the /ai test command. Empty when the command is not configured */
	ANTHROPIC_API_KEY: string;

	/** What each tester can spend per month with the /ai test command, in dollars */
	AI_MONTHLY_BUDGET: number;
}

type ConfigStructure = {
	bot: {
		maintenance: boolean;
		test_mode: boolean;
		prefix: string;
	};
	others: {
		webserver_port: number;
		log_packets: boolean;
	};
	database: {
		host: string;
		user: string;
		password: string;
		root_password: string;
		port: number;
	};
	mqtt: { host: string };
	sky?: { nasa_api_key?: string };
	ai?: {
		anthropic_api_key?: string;
		monthly_budget?: number;
	};
	logs: {
		level: string;
		locations: string[];
		loki?: {
			host: string;
			username: string;
			password: string;
		};
	};
};

/**
 * Key NASA lets anyone use, with a very low quota
 */
const NASA_DEMO_KEY = "DEMO_KEY";

const DEFAULT_AI_MONTHLY_BUDGET = 5;

/**
 * Loads the config from the config file
 */
export function loadConfig(): CrowniclesConfig {
	const config = parse(readFileSync(`${process.cwd()}/config/config.toml`, "utf-8")) as ConfigStructure;
	return {
		MODE_MAINTENANCE: config.bot.maintenance,
		TEST_MODE: config.bot.test_mode,
		PREFIX: createMqttPrefix(config.bot.prefix),
		MARIADB_HOST: config.database.host,
		MARIADB_USER: config.database.user,
		MARIADB_PASSWORD: config.database.password,
		MARIADB_ROOT_PASSWORD: config.database.root_password,
		MARIADB_PORT: config.database.port,
		MQTT_HOST: config.mqtt.host,
		WEB_SERVER_PORT: config.others.webserver_port,
		LOG_LEVEL: config.logs.level,
		LOG_LOCATIONS: config.logs.locations,
		LOKI_HOST: config.logs.loki?.host,
		LOKI_USERNAME: config.logs.loki?.username,
		LOKI_PASSWORD: config.logs.loki?.password,
		NASA_API_KEY: config.sky?.nasa_api_key || NASA_DEMO_KEY,
		ANTHROPIC_API_KEY: config.ai?.anthropic_api_key ?? "",
		AI_MONTHLY_BUDGET: config.ai?.monthly_budget ?? DEFAULT_AI_MONTHLY_BUDGET
	};
}

export function getDatabaseConfiguration(config: CrowniclesConfig, databaseName: string, pool: DatabasePoolConfiguration): DatabaseConfiguration {
	return {
		host: config.MARIADB_HOST,
		port: config.MARIADB_PORT,
		rootUser: "root",
		rootPassword: config.MARIADB_ROOT_PASSWORD,
		user: config.MARIADB_USER,
		userPassword: config.MARIADB_PASSWORD,
		databaseName,
		prefix: config.PREFIX,
		pool
	};
}
