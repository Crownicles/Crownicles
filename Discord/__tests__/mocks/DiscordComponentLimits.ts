import { expect } from "vitest";
import { DiscordConstants } from "../../src/DiscordConstants";
import type { RenderedComponent } from "./DiscordRenderHarness";

function countTree(component: RenderedComponent): number {
	const children = component.components?.reduce((total, child) => total + countTree(child), 0) ?? 0;
	return 1 + children + (component.accessory ? countTree(component.accessory) : 0);
}

/** Count the wire payload independently of the menu builder, across all containers in one message. */
export function messageComponentCount(payload: unknown): number {
	if (!payload || typeof payload !== "object") {
		return 0;
	}
	if (!("components" in payload) || !Array.isArray(payload.components)) {
		return 0;
	}
	const components: RenderedComponent[] = JSON.parse(JSON.stringify(payload.components));
	return components.reduce((total, component) => total + countTree(component), 0);
}

export function checkMessageComponents(method: string, payload: unknown): void {
	const count = messageComponentCount(payload);
	if (count > 0) {
		// Send fallbacks can catch exceptions. A soft assertion still fails the test that produced the message.
		expect.soft(count, `${method}: Discord component limit exceeded (${count} components)`).toBeLessThanOrEqual(DiscordConstants.MAX_MESSAGE_COMPONENTS);
	}
}
