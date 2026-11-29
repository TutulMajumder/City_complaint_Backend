import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:net";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import jwt from "jsonwebtoken";
import pg from "pg";
import Stripe from "stripe";

const enabled = Boolean(
	process.env.DATABASE_URL && process.env.DEMO_ADMIN_PASSWORD,
);
const accessSecret = "integration-test-only-access-secret-key-000000";
const refreshSecret = "integration-test-only-refresh-secret-key-000000";
const password = "Test-City-Password-47";
const suffix = randomUUID().slice(0, 8);

async function start(t, useGoogleFixture = false) {
	const portProbe = createServer();
	portProbe.listen(0, "127.0.0.1");
	await once(portProbe, "listening");
	const port = portProbe.address().port;
	await new Promise((resolve) => portProbe.close(resolve));

	const webhookSecret = "whsec_local_integration_test";
	const fixtureArgs = useGoogleFixture
		? ["--import", "./tests/fixtures/google-identity.mjs"]
		: [];
	const child = spawn(
		process.execPath,
		[...fixtureArgs, "dist/src/server.mjs"],
		{
			env: {
				...process.env,
				PORT: String(port),
				APP_URL: `http://127.0.0.1:${port}`,
				NODE_ENV: "test",
				JWT_ACCESS_SECRET: accessSecret,
				JWT_REFRESH_SECRET: refreshSecret,
				JWT_REFRESH_EXPIRES_IN: "7d",
				STRIPE_SECRET_KEY: "sk_test_local_integration",
				STRIPE_WEBHOOK_SECRET: webhookSecret,
				GOOGLE_CLIENT_ID: useGoogleFixture
					? "integration-test.apps.googleusercontent.com"
					: "",
				GOOGLE_TEST_SUFFIX: suffix,
				REDIS_HOST: "",
			},
			stdio: ["ignore", "pipe", "pipe"],
		},
	);
	let output = "";
	child.stdout.on("data", (data) => {
		output += data;
	});
	child.stderr.on("data", (data) => {
		output += data;
	});
	t.after(async () => {
		if (child.exitCode === null && child.signalCode === null) {
			const exited = once(child, "exit");
			child.kill();
			await exited;
		}
	});
	const base = `http://127.0.0.1:${port}/api/v1`;
	let ready = false;
	const deadline = Date.now() + 30_000;
	while (Date.now() < deadline && child.exitCode === null) {
		ready = await fetch(base + "/health").then(
			(res) => res.ok,
			() => false,
		);
		if (ready) break;
		await delay(75);
	}
	assert.ok(ready, output || "API failed to become ready");

	async function request(method, path, token, body, headers = {}) {
		const response = await fetch(base + path, {
			method,
			headers: {
				...(token && { Authorization: "Bearer " + token }),
				...(body !== undefined && { "Content-Type": "application/json" }),
				...headers,
			},
			body: typeof body === "string" ? body : JSON.stringify(body),
		});
		const result = await response.json();
		assert.equal(result.success, response.ok, JSON.stringify(result));
		if (!response.ok)
			assert.ok(Array.isArray(result.errors), JSON.stringify(result));
		return {
			status: response.status,
			result,
			cookie: response.headers.get("set-cookie"),
			cacheControl: response.headers.get("cache-control"),
		};
	}
	async function check(status, ...args) {
		const response = await request(...args);
		assert.equal(
			response.status,
			status,
			`${args[0]} ${args[1]} ${JSON.stringify(response.result)}`,
		);
		return response.result;
	}
	return { check, request, webhookSecret };
}

test("database-backed API workflow across citizen, department staff and admin", {
	skip: enabled
		? false
		: "Set DATABASE_URL and DEMO_ADMIN_PASSWORD and migrate/seed a disposable database",
}, async (t) => {
	const { check, request, webhookSecret } = await start(t);
	const adminEmail =
		process.env.DEMO_ADMIN_EMAIL ?? "admin@citycomplaints.example";
	const access = async (email, secret = password) =>
		(
			await check(200, "POST", "/auth/login", undefined, {
				email,
				password: secret,
			})
		).data.accessToken;
	const admin = await access(adminEmail, process.env.DEMO_ADMIN_PASSWORD);
	const register = async (label) => {
		const email = `${label}-${suffix}@example.com`;
		const response = await check(201, "POST", "/auth/register", undefined, {
			name: "Test " + label,
			email,
			password,
		});
		assert.equal(response.data.user.role, "CITIZEN");
		assert.equal(response.data.user.password, undefined);
		return { email, ...response.data };
	};
	const owner = await register("citizen");
	const other = await register("neighbor");
	const citizen = owner.accessToken;

	await check(400, "POST", "/auth/register", undefined, {
		name: "Test",
		email: "invalid",
		password,
		role: "ADMIN",
	});
	await check(401, "GET", "/auth/me");
	await check(401, "POST", "/auth/login", undefined, {
		email: owner.email,
		password: "wrong",
	});
	await check(404, "GET", "/missing");
	await check(400, "POST", "/auth/login", undefined, "{");
	await check(403, "GET", "/admin/users", citizen);
	await check(200, "GET", "/users/me", citizen);
	assert.equal(
		(
			await check(200, "PATCH", "/users/me", citizen, {
				name: "Updated Citizen",
			})
		).data.name,
		"Updated Citizen",
	);
	const login = await request("POST", "/auth/login", undefined, {
		email: owner.email,
		password,
	});
	assert.equal(login.status, 200);
	const { data: shortLived } = login.result;
	assert.equal(shortLived.refreshToken, undefined);
	assert.equal(login.cacheControl, "no-store");
	assert.match(login.cookie, /; HttpOnly/);
	assert.match(login.cookie, /; SameSite=Lax/);
	const refreshCookie = login.cookie.split(";")[0];
	const refreshToken = refreshCookie.split("=")[1];
	const claims = jwt.verify(refreshToken, refreshSecret, {
		algorithms: ["HS256"],
	});
	assert.equal(claims.purpose, "refresh");
	assert.equal(claims.exp - claims.iat, 7 * 24 * 60 * 60);
	assert.throws(
		() => jwt.verify(refreshToken, accessSecret),
		/invalid signature/,
	);
	await check(401, "GET", "/auth/me", refreshToken);
	await check(401, "POST", "/auth/refresh-token");
	await check(401, "POST", "/auth/refresh-token", undefined, {
		refreshToken: shortLived.accessToken,
	});
	await check(403, "POST", "/auth/refresh-token", undefined, undefined, {
		Cookie: refreshCookie,
		Origin: "https://untrusted.example",
	});
	const attempts = await Promise.all(
		Array.from({ length: 2 }, () =>
			request("POST", "/auth/refresh-token", undefined, undefined, {
				Cookie: refreshCookie,
			}),
		),
	);
	assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 401]);
	const rotated = attempts.find(({ status }) => status === 200);
	assert.equal(rotated.result.data.refreshToken, undefined);
	assert.notEqual(rotated.cookie.split(";")[0], refreshCookie);
	await check(401, "POST", "/auth/refresh-token", undefined, undefined, {
		Cookie: refreshCookie,
	});
	await check(401, "GET", "/auth/me", shortLived.accessToken);
	const rotatedAccess = rotated.result.data.accessToken;
	const logout = await request("POST", "/auth/logout", rotatedAccess);
	assert.equal(logout.status, 200);
	assert.match(logout.cookie, /^city_refresh=;/);
	await check(401, "GET", "/auth/me", rotatedAccess);
	await check(503, "POST", "/auth/google", undefined, {
		googleToken: "test-token",
	});

	const makeDepartment = async (name) =>
		(
			await check(201, "POST", "/departments", admin, {
				name: name + " " + suffix,
			})
		).data;
	const roads = await makeDepartment("Road Services");
	const waste = await makeDepartment("Waste Services");
	const removed = await makeDepartment("Temporary Services");
	await check(200, "PATCH", "/departments/" + removed.id, admin, {
		isActive: false,
	});
	await check(200, "DELETE", "/departments/" + removed.id, admin);
	await check(404, "GET", "/departments/" + removed.id);
	await check(400, "GET", "/departments?limit=101");
	const departments = await check(
		200,
		"GET",
		"/departments?searchTerm=Road&limit=2&sortBy=name&sortOrder=asc",
	);
	assert.ok(departments.data.length <= 2);
	assert.equal(departments.meta.limit, 2);
	assert.equal(
		(await check(200, "GET", "/departments/" + roads.id)).data.staff,
		undefined,
	);

	const makeStaff = async (label, departmentId) => {
		const email = `${label}-${suffix}@example.com`;
		const response = await check(201, "POST", "/admin/staff", admin, {
			name: "Test " + label,
			email,
			password,
			departmentId,
			employeeId: label + "-" + suffix,
		});
		return { ...response.data, token: await access(email) };
	};
	const staff = await makeStaff("roads", roads.id);
	const coworker = await makeStaff("coworker", roads.id);
	const outsider = await makeStaff("waste", waste.id);
	const input = {
		departmentId: roads.id,
		title: "Damaged road near city hall",
		description: "A pothole blocks part of the access road to city hall.",
		category: "Roads",
		location: "North entrance",
		ward: "Ward 3",
	};
	await check(403, "POST", "/complaints", staff.token, input);
	const complaint = (await check(201, "POST", "/complaints", citizen, input))
		.data;
	const path = "/complaints/" + complaint.id;
	const tracking = (
		await check(200, "GET", "/complaints/track/" + complaint.trackingId)
	).data;
	assert.equal(tracking.status, "PENDING");
	for (const key of [
		"location",
		"description",
		"citizen",
		"citizenId",
		"payment",
		"assignments",
	]) {
		assert.equal(tracking[key], undefined, key);
	}
	await check(404, "GET", path, other.accessToken);
	await check(404, "PATCH", path, other.accessToken, {
		title: "Attempted unauthorized change",
	});
	await check(404, "GET", path, outsider.token);
	const staffView = (await check(200, "GET", path, staff.token)).data;
	assert.equal(staffView.citizen.user.email, undefined);
	assert.equal(staffView.citizen.address, undefined);
	assert.equal(
		(
			await check(
				200,
				"GET",
				"/complaints?departmentId=" + roads.id,
				outsider.token,
			)
		).data.length,
		0,
	);
	assert.ok(
		(
			await check(
				200,
				"GET",
				"/complaints?searchTerm=city%20hall&status=PENDING",
				staff.token,
			)
		).data.some(({ id }) => id === complaint.id),
	);
	assert.ok(
		(await check(200, "GET", "/complaints/my-complaints", citizen)).data.some(
			({ id }) => id === complaint.id,
		),
	);
	await check(400, "GET", "/complaints?status=INVALID", admin);
	await check(400, "GET", "/complaints/bad-id", admin);
	await check(200, "PATCH", path, citizen, {
		title: "Updated road damage report",
	});
	await check(409, "POST", path + "/feedback", citizen, { rating: 5 });
	await check(200, "PATCH", path + "/status", staff.token, {
		status: "UNDER_REVIEW",
	});
	await check(409, "PATCH", path, citizen, {
		title: "Cannot edit after review",
	});
	await check(404, "POST", "/assignments", admin, {
		complaintId: complaint.id,
		staffId: outsider.staffProfile.id,
	});

	const assign = (candidate) =>
		request("POST", "/assignments", admin, {
			complaintId: complaint.id,
			staffId: candidate.staffProfile.id,
		});
	const contenders = await Promise.all([assign(staff), assign(coworker)]);
	assert.deepEqual(contenders.map(({ status }) => status).sort(), [201, 409]);
	const firstAssignment = contenders.find(({ status }) => status === 201).result
		.data;
	await check(
		200,
		"POST",
		"/assignments/" + firstAssignment.id + "/cancel",
		admin,
	);
	const assigned = (await assign(staff)).result.data;
	assert.equal(assigned.staffId, staff.staffProfile.id);
	const assignmentPath = "/assignments/" + assigned.id + "/status";
	await check(404, "PATCH", assignmentPath, coworker.token, {
		status: "ACCEPTED",
	});
	await check(409, "PATCH", assignmentPath, staff.token, {
		status: "COMPLETED",
	});
	assert.ok(
		(
			await check(
				200,
				"GET",
				"/assignments/my-assignments?status=ASSIGNED",
				staff.token,
			)
		).data.some(({ id }) => id === assigned.id),
	);
	for (const status of ["ACCEPTED", "IN_PROGRESS", "COMPLETED"]) {
		await check(200, "PATCH", assignmentPath, staff.token, { status });
	}
	assert.equal(
		(await check(200, "GET", path, citizen)).data.status,
		"RESOLVED",
	);
	await check(400, "POST", path + "/feedback", citizen, { rating: 0 });
	await check(201, "POST", path + "/feedback", citizen, {
		rating: 5,
		comment: "Road repaired",
	});
	await check(409, "POST", path + "/feedback", citizen, { rating: 5 });
	await check(200, "PATCH", path + "/status", admin, { status: "CLOSED" });
	await check(404, "POST", "/payments/initiate", other.accessToken, {
		complaintId: complaint.id,
	});
	await check(403, "POST", "/payments/initiate", staff.token, {
		complaintId: complaint.id,
	});
	await check(404, "GET", "/payments/" + randomUUID(), citizen);
	await check(200, "GET", "/payments/return?result=cancel");
	await check(200, "GET", "/payments/return?result=success");
	await check(400, "GET", "/payments/return?result=invalid");
	const event = JSON.stringify({
		type: "unhandled.test.event",
		data: { object: {} },
	});
	const stripe = new Stripe("sk_test_local_integration");
	await check(400, "POST", "/payments/webhook", undefined, event, {
		"Stripe-Signature": "invalid",
	});
	const signature = stripe.webhooks.generateTestHeaderString({
		payload: event,
		secret: webhookSecret,
	});
	await check(200, "POST", "/payments/webhook", undefined, event, {
		"Stripe-Signature": signature,
	});

	// Register a synthetic Checkout fixture to exercise webhook settlement offline.
	const dbUrl = new URL(process.env.DATABASE_URL);
	const schema = dbUrl.searchParams.get("schema") ?? "public";
	assert.match(schema, /^[A-Za-z_][A-Za-z_0-9]*$/);
	const db = new pg.Client({ connectionString: dbUrl.toString() });
	await db.connect();
	const legacyToken = randomBytes(32).toString("base64url");
	const legacyHash = createHash("sha256").update(legacyToken).digest("hex");
	const paymentId = randomUUID();
	const sessionId = "cs_test_fixture_" + suffix;
	try {
		await db.query(
			`INSERT INTO "${schema}"."sessions" ("id", "userId", "refreshHash", "expiresAt") VALUES ($1, $2, $3, $4)`,
			[
				randomUUID(),
				owner.user.id,
				legacyHash,
				new Date(Date.now() + 86400000),
			],
		);
		await db.query(
			`INSERT INTO "${schema}"."payments"
             ("id", "complaintId", "citizenId", "amount", "currency", "sessionId", "updatedAt")
             VALUES ($1, $2, $3, 5, 'USD', $4, NOW())`,
			[paymentId, complaint.id, owner.citizenProfile.id, sessionId],
		);
	} finally {
		await db.end();
	}
	const legacyRefresh = await request(
		"POST",
		"/auth/refresh-token",
		undefined,
		{
			refreshToken: legacyToken,
		},
	);
	assert.equal(legacyRefresh.status, 200);
	const migrated = legacyRefresh.result.data;
	assert.equal(migrated.refreshToken, undefined);
	assert.equal(
		jwt.verify(legacyRefresh.cookie.split(";")[0].split("=")[1], refreshSecret)
			.purpose,
		"refresh",
	);
	await check(401, "POST", "/auth/refresh-token", undefined, {
		refreshToken: legacyToken,
	});
	await check(200, "POST", "/auth/logout", migrated.accessToken);

	const paymentPath = "/payments/" + paymentId;
	const returned = await check(
		200,
		"GET",
		`/payments/return?result=success&paymentId=${paymentId}`,
	);
	assert.equal(returned.data.paymentId, paymentId);
	await check(404, "GET", paymentPath, other.accessToken);
	await check(409, "GET", paymentPath + "/report", citizen);
	assert.equal(
		(await check(200, "GET", paymentPath, admin)).data.status,
		"PENDING",
	);

	const signedCheckout = (
		amount,
		type = "checkout.session.completed",
		status = "complete",
	) => {
		const payload = JSON.stringify({
			type,
			data: {
				object: {
					id: sessionId,
					client_reference_id: paymentId,
					metadata: { paymentId },
					amount_total: amount,
					currency: "usd",
					payment_status: "paid",
					status,
					payment_intent: "pi_test_fixture_" + suffix,
				},
			},
		});
		const signature = stripe.webhooks.generateTestHeaderString({
			payload,
			secret: webhookSecret,
		});
		return [payload, { "Stripe-Signature": signature }];
	};
	await check(
		409,
		"POST",
		"/payments/webhook",
		undefined,
		...signedCheckout(400),
	);
	await check(
		200,
		"POST",
		"/payments/webhook",
		undefined,
		...signedCheckout(500),
	);
	await check(
		200,
		"POST",
		"/payments/webhook",
		undefined,
		...signedCheckout(500),
	);
	await check(
		200,
		"POST",
		"/payments/webhook",
		undefined,
		...signedCheckout(500, "checkout.session.expired", "expired"),
	);
	assert.equal(
		(await check(200, "GET", paymentPath, citizen)).data.status,
		"SUCCESS",
	);
	assert.equal(
		(await check(200, "GET", paymentPath + "/report", citizen)).data.trackingId,
		complaint.trackingId,
	);
	const paymentAudit = (
		await check(200, "GET", "/admin/audit-logs?entity=Payment", admin)
	).data.items;
	assert.equal(
		paymentAudit.filter(({ entityId }) => entityId === paymentId).length,
		1,
	);

	const stats = (await check(200, "GET", "/admin/dashboard-stats", admin)).data;
	assert.equal(stats.slaHours, 72);
	assert.ok(stats.complaints.some(({ status }) => status === "CLOSED"));
	assert.ok(
		(await check(200, "GET", "/admin/audit-logs?entity=Assignment", admin)).data
			.items.length > 0,
	);
	assert.ok(
		(await check(200, "GET", "/admin/users?role=DEPARTMENT_STAFF", admin)).data
			.items.length >= 3,
	);
	await check(200, "PATCH", "/admin/users/" + outsider.id + "/status", admin, {
		status: "BLOCKED",
	});
	await check(401, "GET", "/auth/me", outsider.token);
	await check(403, "POST", "/auth/login", undefined, {
		email: outsider.email,
		password,
	});
	await check(200, "PATCH", "/admin/users/" + outsider.id + "/status", admin, {
		status: "ACTIVE",
	});
	await access(outsider.email);
	await check(200, "DELETE", path, admin);
	await check(404, "GET", path, citizen);
	await check(404, "GET", "/complaints/track/" + complaint.trackingId);
	await check(200, "POST", "/auth/change-password", other.accessToken, {
		currentPassword: password,
		newPassword: password + "-changed",
	});
	await check(401, "GET", "/auth/me", other.accessToken);
	await access(other.email, password + "-changed");
});

test("Google sign-in provisions and reuses a citizen by Google subject", {
	skip: !enabled,
}, async (t) => {
	const { check } = await start(t, true);
	await check(400, "POST", "/auth/google", undefined, {});
	await check(401, "POST", "/auth/google", undefined, { idToken: "invalid" });
	await check(401, "POST", "/auth/google", undefined, {
		idToken: "unverified",
	});

	const first = (
		await check(200, "POST", "/auth/google", undefined, { idToken: "verified" })
	).data;
	const profile = (await check(200, "GET", "/users/me", first.accessToken))
		.data;
	assert.equal(profile.role, "CITIZEN");
	assert.equal(profile.emailVerified, true);
	assert.ok(profile.citizenProfile.id);
	assert.equal(profile.googleId, undefined);

	const returning = (
		await check(200, "POST", "/auth/google", undefined, {
			googleToken: "verified",
		})
	).data;
	const sameProfile = (
		await check(200, "GET", "/users/me", returning.accessToken)
	).data;
	assert.equal(sameProfile.id, profile.id);
	assert.equal(sameProfile.citizenProfile.id, profile.citizenProfile.id);
	await check(409, "POST", "/auth/google", undefined, {
		idToken: "different-account",
	});
});
