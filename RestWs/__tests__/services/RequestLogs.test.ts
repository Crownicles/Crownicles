import {describe, expect, it, vi} from "vitest";
import type {FastifyRequest} from "fastify";
import {getRequestLoggerMetadata} from "../../src/services/RestApi";

vi.mock("../../src/index", () => ({keycloakConfig: {}, restWsConfig: {PREFIX: "test"}}));

describe("requests written to the logs", () => {
	it("never carry what would let someone replay them", () => {
		const request = {ip: "127.0.0.1", method: "GET", url: "/account", query: {}, headers: {authorization: "Bearer test-token", cookie: "session=test", accept: "*/*"}} as unknown as FastifyRequest;
		const logged = getRequestLoggerMetadata(request);
		expect(logged.req.headers).toEqual({accept: "*/*"});
		expect(JSON.stringify(logged)).not.toContain("test-token");
	});
});
