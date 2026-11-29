import type Stripe from "stripe";
import config from "../../config/index.js";
import { type Payment, Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { getStripe } from "../../lib/stripe.js";
import AppError from "../../utils/AppError.js";
import type { IRequestUser } from "../auth/auth.interface.js";

const amountMinor = 500;
const currency = "usd";

const publicPayment = ({
	id,
	complaintId,
	amount,
	currency,
	status,
	paidAt,
}: Payment) => ({ id, complaintId, amount, currency, status, paidAt });

async function findPayment(id: string, user: IRequestUser) {
	const payment = await prisma.payment.findFirst({
		where: {
			id,
			...(user.role === "CITIZEN" && { citizen: { userId: user.userId } }),
		},
	});
	if (!payment) throw new AppError(404, "Payment not found");
	return payment;
}

async function initiate(complaintId: string, userId: string) {
	const stripe = getStripe();
	const complaint = await prisma.complaint.findFirst({
		where: {
			id: complaintId,
			isDeleted: false,
			resolvedAt: { not: null },
			status: { in: ["RESOLVED", "CLOSED"] },
			citizen: { userId },
		},
		select: { id: true, citizenId: true },
	});
	if (!complaint)
		throw new AppError(404, "Eligible resolved complaint not found");

	if (!config.stripe_webhook_secret.startsWith("whsec_"))
		throw new AppError(503, "Stripe webhook is not configured");

	let payment: Payment;
	try {
		payment = await prisma.payment.upsert({
			where: { complaintId },
			create: {
				complaintId,
				citizenId: complaint.citizenId,
				amount: amountMinor / 100,
				currency: currency.toUpperCase(),
			},
			update: {},
		});
	} catch (error) {
		if (
			!(
				error instanceof Prisma.PrismaClientKnownRequestError &&
				error.code === "P2002"
			)
		)
			throw error;
		payment = await prisma.payment.findUniqueOrThrow({
			where: { complaintId },
		});
	}
	if (payment.status === "SUCCESS" || payment.status === "REFUNDED") {
		throw new AppError(409, "A payment was already recorded for this report");
	}
	if (payment.sessionId) {
		const current = await stripe.checkout.sessions.retrieve(payment.sessionId);
		payment = await synchronize(current);
		if (
			current.status === "open" &&
			current.url &&
			payment.status === "PENDING"
		) {
			return { ...publicPayment(payment), checkoutUrl: current.url };
		}
		if (payment.status === "SUCCESS" || payment.status === "REFUNDED") {
			throw new AppError(409, "A payment was already recorded for this report");
		}
		if (current.status !== "expired" || payment.status !== "CANCELLED") {
			throw new AppError(
				409,
				"The existing Stripe Checkout is awaiting settlement",
			);
		}
	}

	const baseUrl = config.app_url.replace(/\/$/, "");
	const session = await stripe.checkout.sessions.create(
		{
			mode: "payment",
			payment_method_types: ["card"],
			line_items: [
				{
					quantity: 1,
					price_data: {
						currency: payment.currency.toLowerCase(),
						unit_amount: Math.round(payment.amount * 100),
						product_data: { name: "Municipal complaint resolution report" },
					},
				},
			],
			client_reference_id: payment.id,
			metadata: { paymentId: payment.id },
			success_url: `${baseUrl}/api/v1/payments/return?result=success&paymentId=${payment.id}`,
			cancel_url: `${baseUrl}/api/v1/payments/return?result=cancel&paymentId=${payment.id}`,
		},
		{
			idempotencyKey: `city-report-${payment.id}-${payment.sessionId ?? "first"}`,
		},
	);

	const linked = await prisma.payment.updateMany({
		where: {
			id: payment.id,
			sessionId: payment.sessionId,
			status: payment.status,
		},
		data: { sessionId: session.id, status: "PENDING" },
	});
	const saved = await prisma.payment.findUniqueOrThrow({
		where: { id: payment.id },
	});
	if (!linked.count && saved.sessionId !== session.id) {
		throw new AppError(409, "Payment changed concurrently. Retry the request.");
	}
	return {
		...publicPayment(saved),
		checkoutUrl: saved.status === "PENDING" ? session.url : null,
	};
}

async function synchronize(session: Stripe.Checkout.Session) {
	const payment = await prisma.payment.findUnique({
		where: { sessionId: session.id },
	});
	if (
		!payment ||
		payment.id !== session.metadata?.paymentId ||
		payment.id !== session.client_reference_id
	) {
		throw new AppError(404, "Checkout session is not registered");
	}
	if (
		session.amount_total !== Math.round(payment.amount * 100) ||
		session.currency !== payment.currency.toLowerCase()
	) {
		throw new AppError(409, "Checkout amount or currency does not match");
	}
	const paid =
		session.status === "complete" && session.payment_status === "paid";
	const expired = session.status === "expired";
	if (!paid && !expired) return payment;

	return prisma.$transaction(async (tx) => {
		const updated = await tx.payment.updateMany({
			where: { id: payment.id, sessionId: session.id, status: "PENDING" },
			data: paid
				? {
						status: "SUCCESS",
						paidAt: new Date(),
						transactionId:
							typeof session.payment_intent === "string"
								? session.payment_intent
								: session.payment_intent?.id,
					}
				: { status: "CANCELLED" },
		});
		if (updated.count) {
			const citizen = await tx.citizenProfile.findUniqueOrThrow({
				where: { id: payment.citizenId },
			});
			await tx.auditLog.create({
				data: {
					userId: citizen.userId,
					action: paid ? "STRIPE_PAYMENT_CONFIRMED" : "STRIPE_CHECKOUT_EXPIRED",
					entity: "Payment",
					entityId: payment.id,
					newValue: { sessionId: session.id },
				},
			});
		}
		return tx.payment.findUniqueOrThrow({ where: { id: payment.id } });
	});
}

async function webhook(raw: Buffer, signature: string | undefined) {
	const stripe = getStripe();
	if (!config.stripe_webhook_secret)
		throw new AppError(503, "Stripe webhook is not configured");
	if (!signature || !Buffer.isBuffer(raw))
		throw new AppError(400, "Stripe signature and raw body required");
	let event: Stripe.Event;
	try {
		event = stripe.webhooks.constructEvent(
			raw,
			signature,
			config.stripe_webhook_secret,
		);
	} catch {
		throw new AppError(400, "Invalid Stripe webhook signature");
	}
	if (
		event.type === "checkout.session.completed" ||
		event.type === "checkout.session.expired"
	) {
		const session = event.data.object;
		if (
			session.metadata?.paymentId &&
			session.client_reference_id === session.metadata.paymentId
		) {
			const payment = await prisma.payment.findUnique({
				where: { id: session.metadata.paymentId },
			});
			if (
				payment &&
				payment.sessionId !== session.id &&
				(!payment.sessionId ||
					(payment.status === "CANCELLED" &&
						event.type === "checkout.session.completed"))
			) {
				throw new AppError(503, "Checkout registration is still pending");
			}
			if (payment?.sessionId === session.id) await synchronize(session);
		}
	}
	return { received: true };
}

async function status(id: string, user: IRequestUser) {
	return publicPayment(await findPayment(id, user));
}

async function verify(id: string, user: IRequestUser) {
	const payment = await findPayment(id, user);
	if (!payment.sessionId) return publicPayment(payment);
	return publicPayment(
		await synchronize(
			await getStripe().checkout.sessions.retrieve(payment.sessionId),
		),
	);
}

async function cancel(id: string, user: IRequestUser) {
	const payment = await findPayment(id, user);
	if (payment.status !== "PENDING") return publicPayment(payment);
	if (!payment.sessionId)
		throw new AppError(
			409,
			"Checkout has not been registered yet. Retry initiation.",
		);
	const stripe = getStripe();
	let session = await stripe.checkout.sessions.retrieve(payment.sessionId);
	if (session.status === "open") {
		try {
			session = await stripe.checkout.sessions.expire(session.id);
		} catch (error) {
			session = await stripe.checkout.sessions.retrieve(session.id);
			if (session.status === "open") throw error;
		}
	}
	return publicPayment(await synchronize(session));
}

async function report(id: string, user: IRequestUser) {
	const payment = await findPayment(id, user);
	if (payment.status !== "SUCCESS")
		throw new AppError(409, "Verified payment is required");
	return prisma.complaint.findUniqueOrThrow({
		where: { id: payment.complaintId },
		select: {
			trackingId: true,
			title: true,
			category: true,
			ward: true,
			status: true,
			createdAt: true,
			resolvedAt: true,
			department: { select: { name: true } },
			statusUpdates: {
				select: { toStatus: true, createdAt: true },
				orderBy: { createdAt: "asc" },
			},
		},
	});
}

export const PaymentService = {
	initiate,
	webhook,
	status,
	verify,
	cancel,
	report,
};
