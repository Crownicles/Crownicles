import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer } from "node:http";
import { createHash, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const require = createRequire(import.meta.url);
const { KeycloakUtils } = require("../../Lib/dist/src/keycloak/KeycloakUtils.js");
const { KeycloakUtils: ServiceKeycloakUtils } = require("../../RestWs/dist/Lib/src/keycloak/KeycloakUtils.js");
const { AccountCollisionService } = require("../../RestWs/dist/RestWs/src/services/AccountCollisionService.js");
const requireApp = createRequire(new URL("../../App/package.json", import.meta.url));
const { JSDOM } = requireApp("jsdom");
const { CookieJar } = requireApp("tough-cookie");
const BASE = "http://127.0.0.1:18180";
const REALM = "crownicles-discord-identity-proof";
const PROVIDER_PORT = 18181;
const CALLBACK = "http://127.0.0.1:18182/callback";
const MAILPIT = "http://127.0.0.1:18025";
const MAX_REDIRECTS = 20;
const DISCORD_ID = "123456789012345679";
const EMAIL = "collision@example.test";
const CONFIG = {url: BASE, realm: REALM, clientId: "proof-service", clientSecret: "proof-service-local-only"};
const DRIFT_CLIENT = {clientId: "proof-realm-drift", clientSecret: "proof-realm-drift-local-only"};
let adminToken;
let provider;
let legacyId;
let emailId;
let profile = {id: DISCORD_ID, username: "proof-discord", global_name: "Historical player", email: EMAIL, verified: true};

async function admin(route, method = "GET", body) {
	const response = await fetch(`${BASE}/admin/realms${route}`, {
		method,
		headers: {Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json"},
		...(body ? {body: JSON.stringify(body)} : {})
	});
	assert.ok(response.ok, `${method} ${route}: HTTP ${response.status}`);
	return [201, 204].includes(response.status) ? null : response.json();
}

async function createUser(user) {
	await admin(`/${REALM}/users`, "POST", user);
	const users = await admin(`/${REALM}/users?username=${encodeURIComponent(user.username)}&exact=true`);
	assert.equal(users.length, 1);
	return users[0].id;
}

function providerRequest(request, response) {
	const url = new URL(request.url, `http://127.0.0.1:${PROVIDER_PORT}`);
	if (url.pathname === "/authorize") {
		const redirect = new URL(url.searchParams.get("redirect_uri"));
		redirect.searchParams.set("code", "synthetic-discord-code");
		redirect.searchParams.set("state", url.searchParams.get("state"));
		response.writeHead(302, {Location: redirect.href});
		response.end();
		return;
	}
	response.setHeader("Content-Type", "application/json");
	if (url.pathname === "/token") {
		response.end(JSON.stringify({access_token: "synthetic-discord-token", token_type: "Bearer", expires_in: 300}));
		return;
	}
	if (url.pathname === "/userinfo") {
		response.end(JSON.stringify(profile));
		return;
	}
	response.writeHead(404);
	response.end("{}");
}

function authorizationUrl({register, credentials, state, verifier}) {
	const url = new URL(`${BASE}/realms/${REALM}/protocol/openid-connect/auth`);
	url.search = new URLSearchParams({client_id: "proof-app", redirect_uri: CALLBACK, response_type: "code", scope: "openid", kc_idp_hint: "discord", prompt: "login", state, code_challenge_method: "S256", code_challenge: createHash("sha256").update(verifier).digest("base64url")}).toString();
	if (register) {
		url.searchParams.delete("kc_idp_hint");
		url.searchParams.set("prompt", "create");
	}
	if (credentials) url.searchParams.delete("kc_idp_hint");
	return url.href;
}

async function exchangeCode(current, {state, verifier}) {
	const callback = new URL(current);
	assert.equal(callback.searchParams.get("state"), state);
	const token = await fetch(`${BASE}/realms/${REALM}/protocol/openid-connect/token`, {
		method: "POST",
		body: new URLSearchParams({client_id: "proof-app", grant_type: "authorization_code", code: callback.searchParams.get("code"), redirect_uri: CALLBACK, code_verifier: verifier})
	});
	assert.equal(token.status, 200);
	const payload = await token.json();
	const userInfo = await fetch(`${BASE}/realms/${REALM}/protocol/openid-connect/userinfo`, {headers: {Authorization: `Bearer ${payload.access_token}`}}).then(response => response.json());
	return {sub: userInfo.sub, provider: userInfo.identity_provider, accessToken: payload.access_token};
}

// Keycloak marks its cookies Secure, and browsers send them to a loopback address over plain HTTP: the jar only does over HTTPS
function cookieHeader(jar, url) {
	return jar.getCookieString(url.startsWith(BASE) ? url.replace(/^http:/, "https:") : url);
}

async function browse(jar, current, formBody) {
	const response = await fetch(current, {method: formBody ? "POST" : "GET", redirect: "manual", headers: {Cookie: await cookieHeader(jar, current)}, ...(formBody ? {body: formBody} : {})});
	for (const cookie of response.headers.getSetCookie()) await jar.setCookie(cookie, current);
	return response;
}

function loginSubmission(document, credentials, current) {
	const form = document.querySelector("form");
	if (!form) return null;
	const formBody = new URLSearchParams([...form.querySelectorAll("input[name]")].map(input => [input.name, input.value]));
	formBody.set("username", credentials.username);
	formBody.set("password", credentials.password);
	return {current: new URL(form.action, current).href, formBody};
}

function landingPage(document, {status, url, jar}) {
	return {document, status, url, jar, cookies: jar.serializeSync().cookies.map(({key, domain, path, secure}) => ({key, domain, path, secure}))};
}

async function authorize(register = false, credentials) {
	const proof = {verifier: randomUUID().replaceAll("-", "").repeat(2), state: randomUUID()};
	const jar = new CookieJar();
	let current = authorizationUrl({register, credentials, ...proof});
	let formBody;
	let pendingCredentials = credentials;
	for (let redirectCount = 0; redirectCount < MAX_REDIRECTS; redirectCount++) {
		if (current.startsWith(CALLBACK)) return exchangeCode(current, proof);
		const response = await browse(jar, current, formBody);
		formBody = undefined;
		const redirect = response.headers.get("location");
		if (redirect) {
			current = new URL(redirect, current).href;
			continue;
		}
		const document = new JSDOM(await response.text()).window.document;
		const login = pendingCredentials ? loginSubmission(document, pendingCredentials, current) : null;
		if (!login) return landingPage(document, {status: response.status, url: current, jar});
		({current, formBody} = login);
		pendingCredentials = undefined;
	}
	throw new Error("Too many authentication redirects");
}

/** The action link of the latest mail sent to an address, or null when none arrived. */
async function mailedActionLink(address) {
	const messages = await fetch(`${MAILPIT}/api/v1/messages`).then(response => response.json());
	const message = messages.messages.find(candidate => candidate.To.some(recipient => recipient.Address === address));
	if (!message) return null;
	const mail = await fetch(`${MAILPIT}/api/v1/message/${message.ID}`).then(response => response.json());
	return [...new JSDOM(mail.HTML).window.document.querySelectorAll("a[href]")].find(anchor => anchor.href.includes("action-token"))?.href ?? null;
}

async function pageOf(response, url, jar) {
	return {document: new JSDOM(await response.text()).window.document, status: response.status, url, jar};
}

/** Goes to an address, then to wherever it leads: the next page, or the app's callback. */
async function follow(jar, url, formBody) {
	let current = url;
	let response = await browse(jar, current, formBody);
	for (let redirectCount = 0; response.headers.get("location") && redirectCount < MAX_REDIRECTS; redirectCount++) {
		current = new URL(response.headers.get("location"), current).href;
		if (current.startsWith(CALLBACK)) return {callback: current};
		response = await browse(jar, current);
	}
	return pageOf(response, current, jar);
}

function submitForm(page, form, overrides = {}) {
	const values = new URLSearchParams([...form.querySelectorAll("input[name]")].map(input => [input.name, input.value]));
	for (const [name, value] of Object.entries(overrides)) values.set(name, value);
	return follow(page.jar, new URL(form.action || page.url, page.url).href, values);
}

/** Opens a mailed sign-in link on another device, as a player or a mail scanner would. */
async function openElsewhere(link, jar = new CookieJar()) {
	return pageOf(await browse(jar, link), link, jar);
}

async function approveSignIn(link) {
	const page = await openElsewhere(link);
	const form = page.document.querySelector("#crownicles-approval");
	assert.ok(form, page.document.body.textContent.trim());
	const approved = await submitForm(page, form);
	assert.equal(approved.status, 200);
	assert.equal(approved.document.querySelector("#crownicles-approval"), null);
}

/** Opens the sign-in page of an application-initiated action meant for one account. */
async function openAccountAction(action, targetId) {
	const proof = {verifier: randomUUID().replaceAll("-", "").repeat(2), state: randomUUID()};
	const jar = new CookieJar();
	const url = new URL(authorizationUrl({credentials: true, ...proof}));
	url.searchParams.set("kc_action", action);
	url.searchParams.set("crownicles_account", targetId);
	const entry = await browse(jar, url.href);
	return {jar, proof, url: url.href, document: new JSDOM(await entry.text()).window.document};
}

/** Another step of the same authentication session, such as signing up or a forgotten password. */
function loginActionUrl({document, url}, action) {
	const form = new URL(document.querySelector("form").action, url);
	const target = new URL(`${BASE}/realms/${REALM}/login-actions/${action}`);
	for (const name of ["client_id", "tab_id", "client_data"]) {
		if (form.searchParams.has(name)) target.searchParams.set(name, form.searchParams.get(name));
	}
	return target.href;
}

/** Fills the sign-up form reached from an account action meant for an existing account. */
async function signUpDuringAccountAction(targetId) {
	const email = `signup-action-${randomUUID()}@example.test`;
	const session = await openAccountAction("UPDATE_EMAIL", targetId);
	const signup = await browse(session.jar, loginActionUrl(session, "registration"));
	const form = new JSDOM(await signup.text()).window.document.querySelector("form");
	const values = new URLSearchParams([...form.querySelectorAll("input[name]")].map(input => [input.name, input.value]));
	values.set("username", `signup-${randomUUID().slice(0, 8)}`);
	values.set("email", email);
	const response = await browse(session.jar, new URL(form.action, session.url).href, values);
	return {email, response, document: new JSDOM(await response.text()).window.document};
}

function realmDrift(...flags) {
	const result = spawnSync(process.execPath, [new URL("../scripts/realmDrift.mjs", import.meta.url).pathname, ...flags], {encoding: "utf8", env: {...process.env, KEYCLOAK_URL: BASE, KEYCLOAK_REALM: REALM, KEYCLOAK_CLIENT_ID: DRIFT_CLIENT.clientId, KEYCLOAK_CLIENT_SECRET: DRIFT_CLIENT.clientSecret}});
	assert.ok([0, 1].includes(result.status), result.stderr);
	return {status: result.status, report: JSON.parse(result.stdout)};
}

before(async () => {
	const response = await fetch(`${BASE}/realms/master/protocol/openid-connect/token`, {method: "POST", body: new URLSearchParams({client_id: "admin-cli", grant_type: "password", username: "proof-admin", password: "local-proof-only-password"})});
	assert.equal(response.status, 200, "Only the disposable proof container is supported");
	adminToken = (await response.json()).access_token;
	const template = JSON.parse(readFileSync(new URL("../realm.json", import.meta.url), "utf8"));
	const discord = template.identityProviders.find(identity => identity.alias === "discord");
	const removeExisting = await fetch(`${BASE}/admin/realms/${REALM}`, {method: "DELETE", headers: {Authorization: `Bearer ${adminToken}`}});
	assert.ok([204, 404].includes(removeExisting.status));
	await admin("", "POST", {
		realm: REALM, enabled: true, sslRequired: "none", duplicateEmailsAllowed: false, verifyEmail: template.verifyEmail, registrationAllowed: template.registrationAllowed,
		resetPasswordAllowed: template.resetPasswordAllowed,
		accessCodeLifespanLogin: template.accessCodeLifespanLogin,
		offlineSessionIdleTimeout: template.offlineSessionIdleTimeout,
		smtpServer: {host: "host.docker.internal", port: "11025", from: "proof@example.test", auth: "false"},
		eventsListeners: template.eventsListeners,
		registrationFlow: template.registrationFlow,
		resetCredentialsFlow: template.resetCredentialsFlow,
		authenticationFlows: template.authenticationFlows.map(({id, ...flow}) => flow),
		authenticatorConfig: template.authenticatorConfig.map(({id, ...config}) => config),
		requiredActions: template.requiredActions,
		identityProviders: [{...discord, internalId: undefined, config: {...discord.config, clientId: "synthetic-provider", clientSecret: "synthetic-only", authorizationUrl: `http://127.0.0.1:${PROVIDER_PORT}/authorize`, tokenUrl: `http://host.docker.internal:${PROVIDER_PORT}/token`, userInfoUrl: `http://host.docker.internal:${PROVIDER_PORT}/userinfo`}}],
		identityProviderMappers: template.identityProviderMappers.map(({id, ...mapper}) => mapper),
		clients: [
			{clientId: "proof-app", publicClient: true, standardFlowEnabled: true, redirectUris: [CALLBACK], protocolMappers: template.clients.find(client => client.clientId === "crownicles-app").protocolMappers},
			{clientId: CONFIG.clientId, secret: CONFIG.clientSecret, serviceAccountsEnabled: true, publicClient: false, standardFlowEnabled: false},
			{clientId: DRIFT_CLIENT.clientId, secret: DRIFT_CLIENT.clientSecret, serviceAccountsEnabled: true, publicClient: false, standardFlowEnabled: false}
		]
	});
	const userProfile = JSON.parse(template.components["org.keycloak.userprofile.UserProfileProvider"][0].config["kc.user.profile.config"][0]);
	await admin(`/${REALM}/users/profile`, "PUT", userProfile);
	const clients = await admin(`/${REALM}/clients`);
	const management = clients.find(client => client.clientId === "realm-management");
	const roles = await admin(`/${REALM}/clients/${management.id}/roles`);
	const adminApiScope = (await admin(`/${REALM}/client-scopes`)).find(scope => scope.name === "kc-admin-api");
	for (const [clientId, granted] of [
		[CONFIG.clientId, ["manage-users", "view-users", "query-users"]],
		[DRIFT_CLIENT.clientId, ["view-realm", "manage-realm", "view-identity-providers", "manage-identity-providers"]]
	]) {
		const serviceClient = clients.find(client => client.clientId === clientId);
		await admin(`/${REALM}/clients/${serviceClient.id}/default-client-scopes/${adminApiScope.id}`, "PUT");
		const serviceUser = await admin(`/${REALM}/clients/${serviceClient.id}/service-account-user`);
		await admin(`/${REALM}/users/${serviceUser.id}/role-mappings/clients/${management.id}`, "POST", roles.filter(role => granted.includes(role.name)));
	}
	legacyId = await createUser({username: `discord-${DISCORD_ID}`, enabled: true, attributes: {discordId: [DISCORD_ID], gameUsername: ["Historical player"], language: ["fr"]}});
	emailId = await createUser({username: "email-player", email: EMAIL, emailVerified: true, enabled: true, firstName: "Email", lastName: "Player", credentials: [{type: "password", value: "synthetic-password-only", temporary: false}]});
	provider = createServer(providerRequest);
	await new Promise(resolve => provider.listen(PROVIDER_PORT, "0.0.0.0", resolve));
});

after(async () => {
	if (provider) await new Promise(resolve => provider.close(resolve));
});

test("real Keycloak: reproduce email collision, then preserve the historical subject after explicit linking", async () => {
	const beforeLink = await authorize();
	assert.ok(beforeLink.document, "The unlinked legacy identity should not reach the app");
	assert.ok(beforeLink.document.body.textContent.includes(EMAIL), `Unexpected broker page: ${beforeLink.document.title}; cookies: ${JSON.stringify(beforeLink.cookies)}`);
	const user = await KeycloakUtils.getUserByKeycloakId(CONFIG, legacyId);
	assert.equal(user.isError, false);
	const linked = await KeycloakUtils.linkLegacyDiscordUser(CONFIG, user.payload.user);
	assert.equal(linked.isError, false);
	assert.equal(linked.payload.changed, true);
	const afterLink = await authorize();
	assert.equal(afterLink.sub, legacyId, afterLink.document?.body.textContent.trim());
	assert.equal(afterLink.provider, "discord");
	const authenticated = await admin(`/${REALM}/users/${legacyId}`);
	assert.deepEqual(authenticated.attributes.discordEmail, [EMAIL]);
	assert.deepEqual(authenticated.attributes.discordEmailVerified, ["true"]);
	assert.notEqual(afterLink.sub, emailId);
	const repeated = await KeycloakUtils.linkLegacyDiscordUser(CONFIG, user.payload.user);
	assert.deepEqual(repeated.payload, {changed: false});
	assert.equal((await admin(`/${REALM}/users/${legacyId}`)).username, `discord-${DISCORD_ID}`);
	assert.equal((await admin(`/${REALM}/users/${emailId}`)).email, EMAIL);
});

test("real Keycloak: new bot accounts authenticate as their original subject despite a concurrent email account", async () => {
	const discordId = "123456789012345680";
	profile = {...profile, id: discordId, email: "new-collision@example.test"};
	const created = await KeycloakUtils.registerUser(CONFIG, {keycloakUsername: `discord-${discordId}`, discordId, gameUsername: "New bot player", language: "fr"});
	assert.equal(created.isError, false);
	const otherId = await createUser({username: "new-email-player", email: profile.email, emailVerified: true, enabled: true});
	const result = await authorize();
	assert.equal(result.sub, created.payload.user.id, result.document?.body.textContent.trim());
	assert.notEqual(result.sub, otherId);
});

test("real Keycloak: a conflicting identity is refused without moving or merging either account", async () => {
	const discordId = "123456789012345681";
	const historical = await createUser({username: `discord-${discordId}`, enabled: true, attributes: {discordId: [discordId], gameUsername: ["Conflict player"]}});
	const other = await createUser({username: "conflicting-email-player", enabled: true, federatedIdentities: [{identityProvider: "discord", userId: discordId, userName: "other"}]});
	const user = await KeycloakUtils.getUserByKeycloakId(CONFIG, historical);
	const result = await KeycloakUtils.linkLegacyDiscordUser(CONFIG, user.payload.user);
	assert.equal(result.isError, true);
	assert.equal(result.status, 409);
	assert.equal((await admin(`/${REALM}/users/${historical}/federated-identity`)).length, 0);
	assert.equal((await admin(`/${REALM}/users/${other}/federated-identity`))[0].userId, discordId);
});

test("real Keycloak: the backfill is read-only by default and can be repeated safely", async () => {
	const pendingId = "123456789012345682";
	const pendingUser = await createUser({username: `discord-${pendingId}`, enabled: true, attributes: {discordId: [pendingId], gameUsername: ["Pending legacy"]}});
	const result = spawnSync(process.execPath, [new URL("../scripts/linkLegacyDiscordAccounts.mjs", import.meta.url).pathname], {encoding: "utf8", env: {...process.env, KEYCLOAK_URL: BASE, KEYCLOAK_REALM: REALM, KEYCLOAK_CLIENT_ID: CONFIG.clientId, KEYCLOAK_CLIENT_SECRET: CONFIG.clientSecret}});
	const report = JSON.parse(result.stdout);
	assert.equal(report.mode, "read-only");
	assert.equal(report.linked, 0);
	assert.ok(report.alreadyLinked >= 2);
	assert.equal(report.conflicts, 1);
	assert.deepEqual(report.suspects, [], "Accounts the bot and Discord wrote explain themselves");
	assert.equal((await admin(`/${REALM}/users/${pendingUser}/federated-identity`)).length, 0);
	const apply = spawnSync(process.execPath, [new URL("../scripts/linkLegacyDiscordAccounts.mjs", import.meta.url).pathname, "--apply"], {encoding: "utf8", env: {...process.env, KEYCLOAK_URL: BASE, KEYCLOAK_REALM: REALM, KEYCLOAK_CLIENT_ID: CONFIG.clientId, KEYCLOAK_CLIENT_SECRET: CONFIG.clientSecret}});
	assert.equal(JSON.parse(apply.stdout).linked, 1);
	assert.equal((await admin(`/${REALM}/users/${pendingUser}/federated-identity`))[0].userId, pendingId);
	const repeat = spawnSync(process.execPath, [new URL("../scripts/linkLegacyDiscordAccounts.mjs", import.meta.url).pathname, "--apply"], {encoding: "utf8", env: {...process.env, KEYCLOAK_URL: BASE, KEYCLOAK_REALM: REALM, KEYCLOAK_CLIENT_ID: CONFIG.clientId, KEYCLOAK_CLIENT_SECRET: CONFIG.clientSecret}});
	assert.equal(JSON.parse(repeat.stdout).linked, 0);
	const forgerId = await createUser({username: "forged-discord-id", email: "forged-discord-id@example.test", enabled: true, attributes: {discordId: [DISCORD_ID]}});
	const audit = spawnSync(process.execPath, [new URL("../scripts/linkLegacyDiscordAccounts.mjs", import.meta.url).pathname], {encoding: "utf8", env: {...process.env, KEYCLOAK_URL: BASE, KEYCLOAK_REALM: REALM, KEYCLOAK_CLIENT_ID: CONFIG.clientId, KEYCLOAK_CLIENT_SECRET: CONFIG.clientSecret}});
	assert.deepEqual(JSON.parse(audit.stdout).suspects, [forgerId], "A Discord ID no identity proves must be reported");
	await admin(`/${REALM}/users/${forgerId}`, "DELETE");
});

test("real Keycloak: registration still rejects a missing email", async () => {
	const page = await authorize(true);
	const form = page.document.querySelector("form");
	assert.ok(form, page.document.body.textContent.trim());
	const values = new URLSearchParams([...form.querySelectorAll("input[name]")].map(input => [input.name, input.value]));
	values.set("username", "registration-without-email");
	values.set("email", "");
	values.set("password", "synthetic-password-only");
	values.set("password-confirm", "synthetic-password-only");
	const url = new URL(form.action, page.url).href;
	const response = await fetch(url, {method: "POST", redirect: "manual", headers: {Cookie: await cookieHeader(page.jar, url)}, body: values});
	const document = new JSDOM(await response.text()).window.document;
	assert.ok(document.querySelector("#input-error-email"), document.body.textContent.trim());
	assert.equal((await admin(`/${REALM}/users?username=registration-without-email&exact=true`)).length, 0);
});

test("real Keycloak: registration refuses an email already belonging to another account", async () => {
	const response = await fetch(`${BASE}/admin/realms/${REALM}/users`, {method: "POST", headers: {Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json"}, body: JSON.stringify({username: "duplicate-email-player", email: EMAIL, enabled: true})});
	assert.equal(response.status, 409);
	assert.equal((await admin(`/${REALM}/users?username=duplicate-email-player&exact=true`)).length, 0);
});

test("real Keycloak: registration rejects a reserved bot username before creating an identity", async () => {
	const username = "discord-123456789012349999";
	const page = await authorize(true);
	const form = page.document.querySelector("form");
	const values = new URLSearchParams([...form.querySelectorAll("input[name]")].map(input => [input.name, input.value]));
	values.set("username", username);
	values.set("email", "reserved-proof@example.test");
	const response = await browse(page.jar, form.action, values);
	const document = new JSDOM(await response.text()).window.document;
	assert.equal(response.status, 200);
	assert.ok(document.querySelector("#input-error-username"), document.body.textContent.trim());
	assert.equal((await admin(`/${REALM}/users?username=${username}&exact=true`)).length, 0);
});

for (const choice of ["discord", "email"]) {
	test(`real Keycloak: explicit ${choice} choice deletes only the other identity and retains the chosen subject`, async () => {
		const discordId = choice === "discord" ? "123456789012345690" : "123456789012345691";
		const email = `choose-${choice}@example.test`;
		const username = `choose-${choice}-email`;
		const created = await KeycloakUtils.registerUser(CONFIG, {keycloakUsername: `discord-${discordId}`, discordId, gameUsername: `Historical ${choice}`, language: "fr"});
		assert.equal(created.isError, false);
		const otherId = await createUser({username, email, emailVerified: true, enabled: true, credentials: [{type: "password", value: "synthetic-password-only", temporary: false}]});
		profile = {...profile, id: discordId, email, verified: true};
		const discordSession = await authorize();
		const emailSession = await authorize(false, {username, password: "synthetic-password-only"});
		assert.equal(discordSession.sub, created.payload.user.id);
		assert.equal(emailSession.sub, otherId, emailSession.document?.body.textContent.trim());
		const service = new AccountCollisionService(CONFIG);
		assert.ok((await service.check(discordSession.accessToken)).collision);
		const kept = choice === "discord" ? discordSession : emailSession;
		const discarded = choice === "discord" ? emailSession : discordSession;
		assert.deepEqual(await service.resolve(kept.accessToken, discarded.accessToken, choice), {kept: choice});
		const deleted = await fetch(`${BASE}/admin/realms/${REALM}/users/${discarded.sub}`, {headers: {Authorization: `Bearer ${adminToken}`}});
		assert.equal(deleted.status, 404);
		const current = await admin(`/${REALM}/users/${kept.sub}`);
		assert.equal(current.id, kept.sub);
		assert.equal(current.email, email);
		assert.equal(current.attributes.accountCollisionResolution, undefined);
		assert.equal((await admin(`/${REALM}/users/${kept.sub}/federated-identity`))[0].userId, discordId);
		const nextDiscordLogin = await authorize();
		assert.equal(nextDiscordLogin.sub, kept.sub);
	});
}

test("real Keycloak: the shared address alone keeps its account and takes over the Discord identity", async () => {
	const discordId = "123456789012345694";
	const email = `address-alone-${randomUUID()}@example.test`;
	const username = `address-alone-${randomUUID().slice(0, 8)}`;
	const created = await KeycloakUtils.registerUser(CONFIG, {keycloakUsername: `discord-${discordId}`, discordId, gameUsername: "Discarded by its address", language: "fr"});
	assert.equal(created.isError, false);
	const keptId = await createUser({username, email, emailVerified: true, enabled: true, credentials: [{type: "password", value: "synthetic-password-only", temporary: false}]});
	profile = {...profile, id: discordId, email, verified: true};
	assert.equal((await authorize()).sub, created.payload.user.id);
	const emailSession = await authorize(false, {username, password: "synthetic-password-only"});
	assert.equal(emailSession.sub, keptId, emailSession.document?.body.textContent.trim());
	const service = new AccountCollisionService(CONFIG);
	assert.equal((await service.check(emailSession.accessToken)).current, "email");
	assert.deepEqual(await service.resolve(emailSession.accessToken, "", "email"), {kept: "email"});
	const deleted = await fetch(`${BASE}/admin/realms/${REALM}/users/${created.payload.user.id}`, {headers: {Authorization: `Bearer ${adminToken}`}});
	assert.equal(deleted.status, 404);
	assert.equal((await authorize()).sub, keptId);
});

test("real Keycloak: a Discord sign-in gives an account without address its verified Discord one, closing sign-up with it", async () => {
	const discordId = "123456789012345695";
	const email = `adopted-${randomUUID()}@example.test`;
	const created = await KeycloakUtils.registerUser(CONFIG, {keycloakUsername: `discord-${discordId}`, discordId, gameUsername: "Adopting hero", language: "fr"});
	assert.equal(created.isError, false);
	profile = {...profile, id: discordId, email, verified: true};
	assert.equal((await authorize()).sub, created.payload.user.id);
	const adopted = await admin(`/${REALM}/users/${created.payload.user.id}`);
	assert.equal(adopted.email, email);
	assert.equal(adopted.emailVerified, true);
	const signup = await authorize(true);
	const form = signup.document.querySelector("form");
	const values = new URLSearchParams([...form.querySelectorAll("input[name]")].map(input => [input.name, input.value]));
	values.set("username", "adopted-address-copy");
	values.set("email", email);
	const refused = await browse(signup.jar, form.action, values);
	assert.ok(new JSDOM(await refused.text()).window.document.querySelector("#input-error-email"));
	assert.equal((await admin(`/${REALM}/users?username=adopted-address-copy&exact=true`)).length, 0);
});

test("real Keycloak: a Discord address another account holds is left to it, and the sign-in still opens the collision", async () => {
	const discordId = "123456789012345696";
	const email = `held-${randomUUID()}@example.test`;
	const created = await KeycloakUtils.registerUser(CONFIG, {keycloakUsername: `discord-${discordId}`, discordId, gameUsername: "Late Discord hero", language: "fr"});
	assert.equal(created.isError, false);
	await createUser({username: `held-${randomUUID().slice(0, 8)}`, email, emailVerified: true, enabled: true});
	profile = {...profile, id: discordId, email, verified: true};
	const session = await authorize();
	assert.equal(session.sub, created.payload.user.id);
	assert.equal((await admin(`/${REALM}/users/${created.payload.user.id}`)).email, undefined);
	assert.ok((await new AccountCollisionService(CONFIG).check(session.accessToken)).collision);
});

test("real Keycloak: an interrupted email choice remains the bot owner and can finish", async () => {
	const discordId = "123456789012345692";
	const email = "interrupted-choice@example.test";
	const username = "interrupted-choice-email";
	const created = await KeycloakUtils.registerUser(CONFIG, {keycloakUsername: `discord-${discordId}`, discordId, gameUsername: "Discarded hero", language: "fr"});
	assert.equal(created.isError, false);
	const keptId = await createUser({username, email, emailVerified: true, enabled: true, credentials: [{type: "password", value: "synthetic-password-only", temporary: false}]});
	profile = {...profile, id: discordId, email, verified: true};
	const discordSession = await authorize();
	const emailSession = await authorize(false, {username, password: "synthetic-password-only"});
	const service = new AccountCollisionService(CONFIG);
	const linkIdentity = ServiceKeycloakUtils.linkDiscordIdentity;
	ServiceKeycloakUtils.linkDiscordIdentity = async () => ({isError: true, status: 503, payload: {}});
	try {
		await assert.rejects(service.resolve(emailSession.accessToken, discordSession.accessToken, "email"), {status: 409});
	}
	finally {
		ServiceKeycloakUtils.linkDiscordIdentity = linkIdentity;
	}
	const deleted = await fetch(`${BASE}/admin/realms/${REALM}/users/${created.payload.user.id}`, {headers: {Authorization: `Bearer ${adminToken}`}});
	assert.equal(deleted.status, 404);
	const botLookup = await KeycloakUtils.getOrRegisterDiscordUser(CONFIG, discordId, "Kept bot hero", "fr");
	assert.equal(botLookup.isError, false);
	assert.equal(botLookup.payload.user.id, keptId);
	assert.deepEqual(await new AccountCollisionService(CONFIG).check(emailSession.accessToken), {collision: null, pending: "email"});
	assert.deepEqual(await new AccountCollisionService(CONFIG).resolve(emailSession.accessToken, "", "email"), {kept: "email"});
	const kept = await admin(`/${REALM}/users/${keptId}`);
	assert.deepEqual(kept.attributes.gameUsername, ["Kept bot hero"]);
	assert.equal(kept.attributes.accountCollisionResolution, undefined);
	assert.equal((await authorize()).sub, keptId);
});

test("real Keycloak: Discord's public name survives without a global display name", async () => {
	const discordId = "123456789012345693";
	const email = "discord-public-name@example.test";
	const created = await KeycloakUtils.registerUser(CONFIG, {keycloakUsername: `discord-${discordId}`, discordId, gameUsername: `discord-${discordId}`, language: "fr"});
	assert.equal(created.isError, false);
	await createUser({username: "public-name-email", email, emailVerified: true, enabled: true});
	profile = {...profile, id: discordId, username: "public.discord.name", global_name: null, email, verified: true};
	const session = await authorize();
	assert.equal(session.sub, created.payload.user.id);
	const check = await new AccountCollisionService(CONFIG).check(session.accessToken);
	assert.equal(check.collision.discord.name, "public.discord.name");
	profile = {...profile, global_name: "Public display name"};
	const renamedSession = await authorize();
	assert.equal((await new AccountCollisionService(CONFIG).check(renamedSession.accessToken)).collision.discord.name, "Public display name");
	assert.deepEqual((await admin(`/${REALM}/users/${session.sub}`)).attributes.gameUsername, [`discord-${discordId}`]);
});

test("real Keycloak: a password-bearing account defaults to an emailed link and keeps password optional", async () => {
	const template = JSON.parse(readFileSync(new URL("../realm.json", import.meta.url), "utf8"));
	await admin(`/${REALM}`, "PUT", {browserFlow: template.browserFlow, loginTheme: "crownicles", emailTheme: "crownicles"});
	const email = "password-optional-proof@example.test";
	const username = "password-optional-proof";
	const userId = await createUser({username, email, emailVerified: true, enabled: true, credentials: [{type: "password", value: "synthetic-password-only", temporary: false}]});
	const proof = {verifier: randomUUID().replaceAll("-", "").repeat(2), state: randomUUID()};
	const jar = new CookieJar();
	const authUrl = new URL(authorizationUrl({credentials: true, ...proof}));
	authUrl.searchParams.set("login_hint", email);
	authUrl.searchParams.set("ui_locales", "fr");
	const login = await browse(jar, authUrl.href);
	const document = new JSDOM(await login.text()).window.document;
	const form = document.querySelector("form");
	const response = await browse(jar, new URL(form.action, authUrl).href, new URLSearchParams({username: email}));
	const waiting = new JSDOM(await response.text()).window.document;
	assert.ok(waiting.querySelector("#crownicles-link-status"), "Email must be the default, even when a password exists");
	assert.equal(waiting.querySelector("input[type=password]"), null);
	const link = await mailedActionLink(email);
	assert.ok(link, "A sign-in email must be sent");
	await approveSignIn(link);
	const carryOn = waiting.querySelector("#crownicles-link-continue");
	const completed = await browse(jar, carryOn.href);
	assert.ok(completed.headers.get("location")?.startsWith(CALLBACK));
	assert.equal((await exchangeCode(completed.headers.get("location"), proof)).sub, userId);
	const passwordProof = {verifier: randomUUID().replaceAll("-", "").repeat(2), state: randomUUID()};
	const passwordJar = new CookieJar();
	const passwordAuthUrl = new URL(authorizationUrl({credentials: true, ...passwordProof}));
	passwordAuthUrl.searchParams.set("login_hint", email);
	const passwordEntry = await browse(passwordJar, passwordAuthUrl.href);
	const passwordEntryDocument = new JSDOM(await passwordEntry.text()).window.document;
	const passwordEntryForm = passwordEntryDocument.querySelector("form");
	const passwordWaitingResponse = await browse(passwordJar, passwordEntryForm.action, new URLSearchParams({username: email}));
	const passwordWaiting = new JSDOM(await passwordWaitingResponse.text()).window.document;
	const methodsForm = passwordWaiting.querySelector("#kc-select-try-another-way-form");
	assert.ok(methodsForm, "The player must still be able to choose another method");
	const methodsResponse = await browse(passwordJar, methodsForm.action, new URLSearchParams({tryAnotherWay: "on"}));
	const methods = new JSDOM(await methodsResponse.text()).window.document;
	const passwordMethod = [...methods.querySelectorAll("button[name=authenticationExecution]")].find(button => !button.textContent.includes("email"));
	assert.ok(passwordMethod);
	const passwordFormResponse = await browse(passwordJar, passwordMethod.closest("form").action, new URLSearchParams({authenticationExecution: passwordMethod.value}));
	const passwordForm = new JSDOM(await passwordFormResponse.text()).window.document.querySelector("form");
	assert.ok(passwordForm.querySelector("input[type=password]"));
	const passwordValues = new URLSearchParams([...passwordForm.querySelectorAll("input[name]")].map(input => [input.name, input.value]));
	passwordValues.set("password", "synthetic-password-only");
	const passwordResult = await browse(passwordJar, passwordForm.action, passwordValues);
	assert.ok(passwordResult.headers.get("location")?.startsWith(CALLBACK));
	assert.equal((await exchangeCode(passwordResult.headers.get("location"), passwordProof)).sub, userId);
});

async function openPasswordAction(targetId, username, action = "UPDATE_PASSWORD") {
	const {jar, proof, document: entryDocument} = await openAccountAction(action, targetId);
	const entryForm = entryDocument.querySelector("form");
	const waitingResponse = await browse(jar, entryForm.action, new URLSearchParams({username}));
	const waiting = new JSDOM(await waitingResponse.text()).window.document;
	const optionsResponse = await browse(jar, waiting.querySelector("#kc-select-try-another-way-form").action, new URLSearchParams({tryAnotherWay: "on"}));
	const options = new JSDOM(await optionsResponse.text()).window.document;
	const method = [...options.querySelectorAll("button[name=authenticationExecution]")].find(button => !button.textContent.includes("email"));
	const passwordResponse = await browse(jar, method.closest("form").action, new URLSearchParams({authenticationExecution: method.value}));
	const passwordForm = new JSDOM(await passwordResponse.text()).window.document.querySelector("form");
	const values = new URLSearchParams([...passwordForm.querySelectorAll("input[name]")].map(input => [input.name, input.value]));
	values.set("password", "synthetic-password-only");
	let response = await browse(jar, passwordForm.action, values);
	for (let redirectCount = 0; redirectCount < MAX_REDIRECTS; redirectCount++) {
		const redirect = response.headers.get("location");
		if (!redirect || redirect.startsWith(CALLBACK)) break;
		response = await browse(jar, new URL(redirect, BASE).href);
	}
	return {response, jar, proof};
}

test("real Keycloak: a wrong account cannot reach an application-initiated password action", async () => {
	const targetId = await createUser({username: "action-target", email: "action-target@example.test", emailVerified: true, enabled: true});
	const wrongId = await createUser({username: "action-other", email: "action-other@example.test", emailVerified: true, enabled: true, credentials: [{type: "password", value: "synthetic-password-only", temporary: false}]});
	const {response: refused} = await openPasswordAction(targetId, "action-other");
	assert.equal(refused.status, 400);
	assert.equal(new JSDOM(await refused.text()).window.document.querySelector("input[name=password-new]"), null);
	assert.equal((await admin(`/${REALM}/users/${wrongId}/credentials`)).length, 1);
	assert.equal((await admin(`/${REALM}/users/${targetId}/credentials`)).length, 0);
});

test("real Keycloak: the intended account completes its password action with a correlated PKCE code", async () => {
	const username = "action-success";
	const targetId = await createUser({username, email: "action-success@example.test", emailVerified: true, enabled: true, credentials: [{type: "password", value: "synthetic-password-only", temporary: false}]});
	const {response, jar, proof} = await openPasswordAction(targetId, username);
	assert.equal(response.status, 200);
	const form = new JSDOM(await response.text()).window.document.querySelector("form");
	assert.ok(form.querySelector("input[name=password-new]"));
	const values = new URLSearchParams([...form.querySelectorAll("input[name]")].map(input => [input.name, input.value]));
	values.set("password-new", "synthetic-new-password-only");
	values.set("password-confirm", "synthetic-new-password-only");
	const completed = await browse(jar, form.action, values);
	const callback = new URL(completed.headers.get("location"));
	assert.equal(callback.searchParams.get("state"), proof.state);
	assert.equal(callback.searchParams.get("kc_action_status"), "success");
	assert.ok(callback.searchParams.get("code"));
	assert.equal((await exchangeCode(callback.href, proof)).sub, targetId);
});

/** Fields a player could add to a form to write what only the services may. */
function forgedAttributes(ownId) {
	const attributes = {
		discordId: "923456789012340001", gameUsername: "Forged", discordEmail: "forged@example.test", discordEmailVerified: "true", registrationPending: "false",
		accountCollisionResolution: JSON.stringify({version: 1, keptId: ownId, deletedId: legacyId, discordId: "1", email: "forged@example.test", choice: "email"})
	};
	return Object.fromEntries(Object.entries(attributes).flatMap(([name, value]) => [[name, value], [`user.attributes.${name}`, value]]));
}

test("real Keycloak: a player can never write the attributes of the services, even once undeclared ones are open", async () => {
	const profileRoute = `/${REALM}/users/profile`;
	const declared = await admin(profileRoute);
	// The state an old realm is migrated to: what is sealed must not depend on the policy
	await admin(profileRoute, "PUT", {...declared, unmanagedAttributePolicy: "ENABLED"});
	try {
		const username = `forger-${randomUUID().slice(0, 8)}`;
		const signup = await authorize(true);
		await submitForm(signup, signup.document.querySelector("form"), {username, email: `${username}@example.test`, ...forgedAttributes("unknown")});
		const [registered] = await admin(`/${REALM}/users?username=${username}&exact=true`);
		assert.deepEqual(registered.attributes, {gameUsername: [username], registrationPending: ["true"]});

		const ownId = await createUser({username: `${username}-2`, email: `${username}-2@example.test`, emailVerified: true, enabled: true, attributes: {language: ["fr"], discordId: ["923456789012340002"]}, credentials: [{type: "password", value: "synthetic-password-only", temporary: false}]});
		const {response, jar} = await openPasswordAction(ownId, `${username}-2`, "UPDATE_PROFILE");
		const page = await pageOf(response, BASE, jar);
		const form = page.document.querySelector("form");
		assert.equal(page.document.querySelector("input[name*=discordId]"), null, "The attributes of the services must not be shown either");
		await submitForm(page, form, forgedAttributes(ownId));
		assert.deepEqual((await admin(`/${REALM}/users/${ownId}`)).attributes, {language: ["fr"], discordId: ["923456789012340002"]});
	}
	finally {
		await admin(profileRoute, "PUT", declared);
	}
});

test("real Keycloak: importing the template keeps the attributes of the services sealed", async () => {
	const template = JSON.parse(readFileSync(new URL("../realm.json", import.meta.url), "utf8"));
	const imported = `${REALM}-import`;
	await fetch(`${BASE}/admin/realms/${imported}`, {method: "DELETE", headers: {Authorization: `Bearer ${adminToken}`}});
	await admin("", "POST", {...template, id: undefined, realm: imported});
	try {
		const live = await admin(`/${imported}/users/profile`);
		assert.equal(live.unmanagedAttributePolicy, "ADMIN_EDIT");
		for (const name of ["discordId", "gameUsername", "accountCollisionResolution"]) {
			assert.deepEqual(live.attributes.find(attribute => attribute.name === name)?.permissions, {view: ["admin"], edit: ["admin"]});
		}
	}
	finally {
		await admin(`/${imported}`, "DELETE");
	}
});

/** Asks for a sign-in link and returns the page waiting for it, with the link that was sent. */
async function requestSignInLink(email) {
	const proof = {verifier: randomUUID().replaceAll("-", "").repeat(2), state: randomUUID()};
	const jar = new CookieJar();
	const url = authorizationUrl({credentials: true, ...proof});
	const entry = await pageOf(await browse(jar, url), url, jar);
	const waiting = await submitForm(entry, entry.document.querySelector("form"), {username: email});
	assert.ok(waiting.document.querySelector("#crownicles-link-status"));
	return {proof, waiting, link: await mailedActionLink(email)};
}

async function linkState({waiting}) {
	const response = await fetch(waiting.document.querySelector("#crownicles-link-status").dataset.polling);
	return (await response.json()).state;
}

function carryOn({waiting}) {
	return follow(waiting.jar, new URL(waiting.document.querySelector("#crownicles-link-continue").href, waiting.url).href);
}

test("real Keycloak: opening a sign-in link elsewhere signs nobody in until it is approved", async () => {
	const email = `link-elsewhere-${randomUUID()}@example.test`;
	const username = `elsewhere-${randomUUID().slice(0, 8)}`;
	const userId = await createUser({username, email, emailVerified: true, enabled: true});
	const request = await requestSignInLink(email);
	const otherBrowser = new CookieJar();
	// Twice in the same foreign browser: the first opening must not make it pass for the one that asked
	for (let opening = 0; opening < 2; opening++) {
		const opened = await openElsewhere(request.link, otherBrowser);
		assert.ok(opened.document.querySelector("#crownicles-approval"), opened.document.body.textContent.trim());
		assert.ok(opened.document.body.textContent.includes(username), "The page must name the account someone asks for");
		assert.equal(await linkState(request), "pending");
	}
	const early = await carryOn(request);
	assert.equal(early.callback, undefined, "The link was only opened, not approved");
	assert.ok(early.document.querySelector("#crownicles-link-status"), "The browser that asked keeps waiting");
	const page = await openElsewhere(request.link);
	const forged = await submitForm(page, page.document.querySelector("#crownicles-approval"), {code: "guessed"});
	assert.ok(forged.document.body.textContent.length);
	assert.equal(await linkState(request), "pending", "A guessed code approves nothing");
	await approveSignIn(request.link);
	assert.equal(await linkState(request), "confirmed");
	const completed = await carryOn({waiting: early});
	assert.ok(completed.callback, completed.document?.body.textContent.trim());
	assert.equal((await exchangeCode(completed.callback, request.proof)).sub, userId);
});

test("real Keycloak: opening a sign-in link in the browser that asked for it carries on without any approval", async () => {
	const email = `link-here-${randomUUID()}@example.test`;
	const userId = await createUser({username: `here-${randomUUID().slice(0, 8)}`, email, emailVerified: true, enabled: true});
	const request = await requestSignInLink(email);
	const opened = await pageOf(await browse(request.waiting.jar, request.link), request.link, request.waiting.jar);
	assert.equal(opened.status, 200);
	assert.equal(opened.document.querySelector("#crownicles-approval"), null);
	assert.equal(await linkState(request), "confirmed");
	const completed = await carryOn(request);
	assert.ok(completed.callback, completed.document?.body.textContent.trim());
	assert.equal((await exchangeCode(completed.callback, request.proof)).sub, userId);
});

test("real Keycloak: a link sent to one account never signs in to another one asked for meanwhile", async () => {
	const own = `swap-own-${randomUUID()}@example.test`;
	const target = `swap-target-${randomUUID()}@example.test`;
	await createUser({username: `swap-own-${randomUUID().slice(0, 8)}`, email: own, emailVerified: true, enabled: true});
	const targetId = await createUser({username: `swap-target-${randomUUID().slice(0, 8)}`, email: target, emailVerified: true, enabled: true});
	const request = await requestSignInLink(own);
	await browse(request.waiting.jar, new URL(request.waiting.document.querySelector("#crownicles-link-continue").href, request.waiting.url).href, new URLSearchParams({username: target}));
	await browse(request.waiting.jar, request.link);
	const completed = await carryOn(request);
	if (completed.callback) assert.notEqual((await exchangeCode(completed.callback, request.proof)).sub, targetId);
});

test("real Keycloak: an address Discord has not verified is neither trusted nor taken from its owner", async () => {
	const discordId = "923456789012340010";
	const email = `unverified-${randomUUID()}@example.test`;
	profile = {id: discordId, username: "unverified", global_name: "Unverified", email, verified: false};
	const session = await authorize();
	assert.equal(session.provider, "discord", session.document?.body.textContent.trim());
	const stranger = await admin(`/${REALM}/users/${session.sub}`);
	assert.equal(stranger.email, undefined);
	assert.equal(stranger.emailVerified, false);
	const username = `owner-${randomUUID().slice(0, 8)}`;
	const signup = await authorize(true);
	const waiting = await submitForm(signup, signup.document.querySelector("form"), {username, email});
	assert.ok(waiting.document.querySelector("#crownicles-link-status"), waiting.document.body.textContent.trim());
	const [owner] = await admin(`/${REALM}/users?email=${encodeURIComponent(email)}&exact=true`);
	assert.equal(owner.username, username);
	// Once the owner is there, the same unverified claim does not even lead to their account
	profile = {...profile, id: "923456789012340011"};
	const other = await authorize();
	assert.equal(other.provider, "discord", other.document?.body.textContent.trim());
	assert.notEqual(other.sub, owner.id);
});

test("real Keycloak: an address Discord verified is trusted from the first sign-in", async () => {
	const email = `verified-${randomUUID()}@example.test`;
	profile = {id: "923456789012340012", username: "verified", global_name: "Verified", email, verified: true};
	const created = await admin(`/${REALM}/users/${(await authorize()).sub}`);
	assert.equal(created.email, email);
	assert.equal(created.emailVerified, true);
});

/** Signs in with a Discord account whose verified address belongs to an existing account, up to the proof asked for. */
async function startLinking({discordId, email}) {
	profile = {id: discordId, username: "linking", global_name: "Linking", email, verified: true};
	const confirmation = await authorize();
	assert.ok(confirmation.document?.body.textContent.includes(email), "The existing account must be named first");
	return submitForm(confirmation, confirmation.document.querySelector("form"), {submitAction: "linkAccount"});
}

async function assertLinked({discordId, userId}) {
	assert.equal((await admin(`/${REALM}/users/${userId}/federated-identity`))[0]?.userId, discordId);
	assert.deepEqual((await admin(`/${REALM}/users/${userId}`)).attributes?.discordId, [discordId], "The bot finds its players by this attribute");
	assert.equal((await authorize()).sub, userId);
}

test("real Keycloak: an account without a password links Discord with the mail sent to its address", async () => {
	const discordId = "923456789012340020";
	const email = `link-mail-${randomUUID()}@example.test`;
	const userId = await createUser({username: `linkmail-${randomUUID().slice(0, 8)}`, email, emailVerified: true, enabled: true});
	const proofPage = await startLinking({discordId, email});
	assert.equal(proofPage.document.querySelector("input[type=password]"), null, "It has no password to give");
	const link = await mailedActionLink(email);
	assert.ok(link, `The owner must receive the link: ${proofPage.document.body.textContent.trim()}`);
	const elsewhere = await openElsewhere(link);
	assert.equal(elsewhere.status, 200);
	assert.equal((await admin(`/${REALM}/users/${userId}/federated-identity`)).length, 0, "Opening the mail elsewhere is not enough to link");
	const linked = await follow(proofPage.jar, link);
	assert.ok(linked.callback, `Linking must end in the app: ${linked.document?.body.textContent.trim()}`);
	await assertLinked({discordId, userId});
});

test("real Keycloak: an account with a password may link Discord with it instead of the mail", async () => {
	const discordId = "923456789012340021";
	const email = `link-password-${randomUUID()}@example.test`;
	const userId = await createUser({username: `linkpass-${randomUUID().slice(0, 8)}`, email, emailVerified: true, enabled: true, credentials: [{type: "password", value: "synthetic-password-only", temporary: false}]});
	const mailPage = await startLinking({discordId, email});
	const methods = await submitForm(mailPage, mailPage.document.querySelector("#kc-select-try-another-way-form"), {tryAnotherWay: "on"});
	const password = [...methods.document.querySelectorAll("button[name=authenticationExecution]")].at(-1);
	const passwordPage = await submitForm(methods, password.closest("form"), {authenticationExecution: password.value});
	assert.ok(passwordPage.document.querySelector("input[type=password]"), passwordPage.document.body.textContent.trim());
	const linked = await submitForm(passwordPage, passwordPage.document.querySelector("form"), {password: "synthetic-password-only"});
	assert.ok(linked.callback, linked.document?.body.textContent.trim());
	await assertLinked({discordId, userId});
});

async function brokeredEmailAction(targetId) {
	const proof = {verifier: randomUUID().replaceAll("-", "").repeat(2), state: randomUUID()};
	const jar = new CookieJar();
	const url = new URL(authorizationUrl(proof));
	url.searchParams.set("kc_action", "UPDATE_EMAIL");
	url.searchParams.set("crownicles_account", targetId);
	let current = url.href;
	let response;
	for (let redirectCount = 0; redirectCount < MAX_REDIRECTS; redirectCount++) {
		response = await browse(jar, current);
		const redirect = response.headers.get("location");
		if (!redirect || redirect.startsWith(CALLBACK)) break;
		current = new URL(redirect, current).href;
	}
	return response;
}

test("real Keycloak: signing in through Discord cannot run an account action meant for another account", async () => {
	const discordId = "923456789012345777";
	profile = {...profile, id: discordId, email: "brokered-action@example.test", global_name: "Brokered"};
	const discordUser = await createUser({username: `discord-${discordId}`, enabled: true, attributes: {discordId: [discordId], gameUsername: ["Brokered"]}, federatedIdentities: [{identityProvider: "discord", userId: discordId, userName: "brokered"}]});
	const emailTarget = await createUser({username: "brokered-target", email: "brokered-target@example.test", emailVerified: true, enabled: true});
	const refused = await brokeredEmailAction(emailTarget);
	assert.equal(refused.status, 400);
	assert.equal(new JSDOM(await refused.text()).window.document.querySelector("input[name=email]"), null);
	const allowed = await brokeredEmailAction(discordUser);
	assert.equal(allowed.status, 200);
	assert.ok(new JSDOM(await allowed.text()).window.document.querySelector("input[name=email]"), "The Discord account keeps its own email action");
});

test("real Keycloak: confirming a registration retires only its pending marker", async () => {
	const username = "RegisteredHero";
	const email = "registration-confirmed-proof@example.test";
	const signup = await authorize(true);
	const form = signup.document.querySelector("form");
	const values = new URLSearchParams([...form.querySelectorAll("input[name]")].map(input => [input.name, input.value]));
	values.set("username", username);
	values.set("email", email);
	const submitted = await browse(signup.jar, form.action, values);
	assert.equal(submitted.status, 200);
	const waiting = new JSDOM(await submitted.text()).window.document;
	const users = await admin(`/${REALM}/users?username=${username.toLowerCase()}&exact=true`);
	assert.equal(users.length, 1);
	const pending = await admin(`/${REALM}/users/${users[0].id}`);
	assert.equal(pending.emailVerified, false);
	assert.deepEqual(pending.attributes.registrationPending, ["true"]);
	assert.deepEqual(pending.attributes.gameUsername, [username]);
	const link = await mailedActionLink(email);
	assert.ok(link);
	await approveSignIn(link);
	const completed = await browse(signup.jar, waiting.querySelector("#crownicles-link-continue").href);
	assert.ok(completed.headers.get("location")?.startsWith(CALLBACK));
	const confirmed = await admin(`/${REALM}/users/${pending.id}`);
	assert.equal(confirmed.email, email);
	assert.equal(confirmed.emailVerified, true);
	assert.equal(confirmed.attributes.registrationPending, undefined);
	assert.deepEqual(confirmed.attributes.gameUsername, [username]);
});

test("real Keycloak: signing up cannot take over an account action meant for another account", async () => {
	const targetId = await createUser({username: "signup-action-target", email: "signup-action-target@example.test", emailVerified: true, enabled: true});
	const {email, response, document} = await signUpDuringAccountAction(targetId);
	assert.equal(response.status, 400);
	assert.equal(document.querySelector("#crownicles-link-status"), null);
	assert.equal(document.querySelector("input[name=email]"), null);
	assert.equal(await mailedActionLink(email), null, "No sign-up link may be sent for an account action");
});

test("real Keycloak: a forgotten password cannot take over an account action meant for another account", async () => {
	const targetId = await createUser({username: "reset-action-target", email: "reset-action-target@example.test", emailVerified: true, enabled: true});
	const email = `reset-action-${randomUUID()}@example.test`;
	const otherId = await createUser({username: "reset-action-other", email, emailVerified: true, enabled: true, credentials: [{type: "password", value: "synthetic-password-only", temporary: false}]});
	const [password] = await admin(`/${REALM}/users/${otherId}/credentials`);
	const session = await openAccountAction("UPDATE_PASSWORD", targetId);
	const reset = await browse(session.jar, loginActionUrl(session, "reset-credentials"));
	const form = new JSDOM(await reset.text()).window.document.querySelector("form");
	const sent = await browse(session.jar, new URL(form.action, session.url).href, new URLSearchParams({username: email}));
	assert.equal(sent.status, 200);
	const link = await mailedActionLink(email);
	assert.ok(link, "The owner of the other account still receives its reset link");
	let opened = await browse(session.jar, link);
	for (let redirectCount = 0; opened.headers.get("location") && redirectCount < MAX_REDIRECTS; redirectCount++) {
		opened = await browse(session.jar, new URL(opened.headers.get("location"), link).href);
	}
	assert.equal(opened.status, 400);
	assert.equal(new JSDOM(await opened.text()).window.document.querySelector("input[name=password-new]"), null);
	assert.deepEqual(await admin(`/${REALM}/users/${otherId}/credentials`), [password]);
});

test("real Keycloak: the realm drift check reports a removed account guard and only --apply restores it", async () => {
	assert.deepEqual(realmDrift(), {status: 0, report: {mode: "read-only", applied: [], drift: []}});
	for (const flow of ["crownicles registration", "crownicles post broker login"]) {
		const guard = (await admin(`/${REALM}/authentication/flows/${encodeURIComponent(flow)}/executions`)).find(execution => execution.providerId === "crownicles-account-target");
		await admin(`/${REALM}/authentication/executions/${guard.id}`, "DELETE");
	}
	await admin(`/${REALM}`, "PUT", {resetCredentialsFlow: "reset credentials"});
	const changed = ["authenticationFlows.crownicles post broker login", "authenticationFlows.crownicles registration", "resetCredentialsFlow"];
	const audit = realmDrift();
	assert.equal(audit.status, 1);
	assert.deepEqual(audit.report.drift.map(difference => difference.setting).sort(), changed);
	assert.equal((await admin(`/${REALM}`)).resetCredentialsFlow, "reset credentials", "The default run must not change the realm");
	const targetId = await createUser({username: "drift-action-target", email: "drift-action-target@example.test", emailVerified: true, enabled: true});
	assert.equal((await signUpDuringAccountAction(targetId)).response.status, 200, "Without its guard the registration flow lets the action through");
	const applied = realmDrift("--apply");
	assert.equal(applied.status, 0, JSON.stringify(applied.report));
	assert.deepEqual(applied.report.applied.sort(), changed);
	assert.deepEqual(realmDrift(), {status: 0, report: {mode: "read-only", applied: [], drift: []}});
	const realm = await admin(`/${REALM}`);
	assert.equal(realm.registrationFlow, "crownicles registration");
	assert.equal(realm.resetCredentialsFlow, "crownicles reset credentials");
	assert.equal((await admin(`/${REALM}/identity-provider/instances/discord`)).postBrokerLoginFlowAlias, "crownicles post broker login");
	assert.ok(!(await admin(`/${REALM}/authentication/flows`)).some(flow => flow.alias.includes(" staged ")), "No staged copy may remain");
	assert.equal((await signUpDuringAccountAction(targetId)).response.status, 400);
	assert.deepEqual(realmDrift("--apply").report, {mode: "apply", applied: [], drift: []});
});

test("real Keycloak: the realm drift check covers the sealed attributes, the Discord mappers and the linking flow", async () => {
	const profileRoute = `/${REALM}/users/profile`;
	const discordRoute = `/${REALM}/identity-provider/instances/discord`;
	const declared = await admin(profileRoute);
	await admin(profileRoute, "PUT", {...declared, unmanagedAttributePolicy: "ENABLED", attributes: declared.attributes.filter(attribute => attribute.name !== "discordId")});
	const mapper = (await admin(`${discordRoute}/mappers`)).find(candidate => candidate.name === "Verified address only");
	await admin(`${discordRoute}/mappers/${mapper.id}`, "DELETE");
	await admin(discordRoute, "PUT", {...await admin(discordRoute), firstBrokerLoginFlowAlias: "first broker login"});
	const changed = ["identityProviderMappers.discord.Verified address only", "identityProviders.discord.firstBrokerLoginFlowAlias", "userProfile.attributes.discordId", "userProfile.unmanagedAttributePolicy"];
	const audit = realmDrift();
	assert.equal(audit.status, 1);
	assert.deepEqual(audit.report.drift.map(difference => difference.setting).sort(), changed);
	assert.equal((await admin(profileRoute)).unmanagedAttributePolicy, "ENABLED", "The default run must not change the realm");
	const applied = realmDrift("--apply");
	assert.equal(applied.status, 0, JSON.stringify(applied.report));
	assert.deepEqual(applied.report.applied.sort(), changed);
	assert.equal((await admin(profileRoute)).unmanagedAttributePolicy, "ADMIN_EDIT");
});

/** Fills the sign-up form, in a new browser unless one is given. */
async function signUp({username, email, jar = new CookieJar()}) {
	const proof = {verifier: randomUUID().replaceAll("-", "").repeat(2), state: randomUUID()};
	const url = authorizationUrl({register: true, ...proof});
	const entry = await pageOf(await browse(jar, url), url, jar);
	const waiting = await submitForm(entry, entry.document.querySelector("form"), {username, email});
	return {proof, waiting};
}

/** Signs up, confirms the address from another browser, and returns the session it ends in. */
async function completeSignUp(details) {
	const request = await signUp(details);
	await approveSignIn(await mailedActionLink(details.email));
	const completed = await carryOn(request);
	assert.ok(completed.callback, completed.document?.body.textContent.trim());
	return exchangeCode(completed.callback, request.proof);
}

function newPlayer(prefix) {
	const username = `${prefix}-${randomUUID().slice(0, 8)}`;
	return {username, email: `${username}@example.test`};
}

test("real Keycloak: an interrupted sign-up frees its name and its address, a confirmed one keeps both", async () => {
	const player = newPlayer("interrupted");
	const mistyped = await signUp({...player, email: `typo-${player.email}`});
	assert.ok(mistyped.waiting.document.querySelector("#crownicles-link-status"));
	const closed = await signUp(player);
	assert.ok(closed.waiting.document.querySelector("#crownicles-link-status"), closed.waiting.document.body.textContent.trim());
	const session = await completeSignUp(player);
	const [confirmed] = await admin(`/${REALM}/users?username=${player.username}&exact=true`);
	assert.equal(confirmed.id, session.sub);
	const late = await signUp(player);
	assert.ok(late.waiting.document.querySelector("#input-error-username"));
	assert.ok(late.waiting.document.querySelector("#input-error-email"));
	assert.equal((await admin(`/${REALM}/users/${session.sub}`)).id, session.sub);
});

test("real Keycloak: an address Discord verified is not kept away by a sign-up nobody confirmed", async () => {
	const player = newPlayer("pending");
	await signUp(player);
	profile = {id: "923456789012340031", username: "pending", global_name: "Pending", email: player.email, verified: true};
	const session = await authorize();
	assert.equal(session.provider, "discord", session.document?.body.textContent.trim());
	assert.equal((await admin(`/${REALM}/users/${session.sub}`)).email, player.email);
});

test("real Keycloak: an email address is refused as the name every player sees", async () => {
	const {email} = newPlayer("address-as-name");
	const refused = await signUp({username: email, email});
	assert.ok(refused.waiting.document.querySelector("#input-error-username"));
	assert.equal((await admin(`/${REALM}/users?email=${encodeURIComponent(email)}&exact=true`)).length, 0);
});

test("real Keycloak: a browser still signed in to an account can sign up, then sign in, to another", async () => {
	const jar = new CookieJar();
	const first = newPlayer("first");
	const firstSession = await completeSignUp({...first, jar});
	const secondSession = await completeSignUp({...newPlayer("second"), jar});
	assert.notEqual(secondSession.sub, firstSession.sub);
	const proof = {verifier: randomUUID().replaceAll("-", "").repeat(2), state: randomUUID()};
	const url = authorizationUrl({credentials: true, ...proof});
	const entry = await pageOf(await browse(jar, url), url, jar);
	assert.equal(entry.document.querySelector("#crownicles-link-status"), null, "No link may leave for the previous account before one is chosen");
	const waiting = await submitForm(entry, entry.document.querySelector("form"), {username: first.username});
	await approveSignIn(await mailedActionLink(first.email));
	const completed = await carryOn({waiting});
	assert.equal((await exchangeCode(completed.callback, proof)).sub, firstSession.sub);
});

test("real Keycloak: on Android, a link opened in the browser of the game ends the sign-in right there", async () => {
	const player = newPlayer("android");
	const userId = await createUser({...player, emailVerified: true, enabled: true});
	const request = await requestSignInLink(player.email);
	const {jar} = request.waiting;
	const opened = await fetch(request.link, {redirect: "manual", headers: {Cookie: await cookieHeader(jar, request.link), "User-Agent": "Mozilla/5.0 (Linux; Android 16) Chrome/140"}});
	const page = await pageOf(opened, request.link, jar);
	const completed = await follow(jar, new URL(page.document.querySelector(".crownicles-page-action").href, page.url).href);
	assert.ok(completed.callback, completed.document?.body.textContent.trim());
	assert.equal((await exchangeCode(completed.callback, request.proof)).sub, userId);
});

test("real Keycloak: the page waiting for a Discord link learns that it was confirmed, and only that browser can ask", async () => {
	const player = newPlayer("linked");
	await createUser({...player, emailVerified: true, enabled: true});
	profile = {id: "923456789012340032", username: "linked", global_name: "Linked", email: player.email, verified: true};
	const choice = await authorize();
	const waiting = await submitForm(choice, choice.document.querySelector("#kc-register-form"), {submitAction: "linkAccount"});
	const polling = waiting.document.querySelector("#crownicles-link-status").dataset.polling;
	const state = async () => (await browse(waiting.jar, polling)).json();
	assert.deepEqual(await state(), {state: "pending"});
	assert.equal((await fetch(polling)).status, 404);
	const confirmation = await openElsewhere(await mailedActionLink(player.email));
	await follow(confirmation.jar, new URL(confirmation.document.querySelector(".crownicles-page-action").href, confirmation.url).href);
	assert.deepEqual(await state(), {state: "confirmed"});
	assert.ok((await carryOn({waiting})).callback);
});
