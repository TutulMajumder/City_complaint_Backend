import { validatedOutput } from "../../middlewares/validateRequest.js";
import { respond } from "../../utils/respond.js";
import { PaymentService } from "./payment.service.js";
import { PaymentValidation } from "./payment.validation.js";

export const PaymentController = {
	webhook: respond("Stripe event received", (req) =>
		PaymentService.webhook(req.body, req.get("stripe-signature")),
	),
	checkoutReturn: respond("Checkout returned", (_req, res) => {
		const {
			query: { result, paymentId },
		} = validatedOutput(res, PaymentValidation.checkoutReturn);
		return {
			result,
			paymentId,
			instruction: "Check or verify the payment using its ID.",
		};
	}),
	initiate: respond("Stripe Checkout session ready", (req) =>
		PaymentService.initiate(req.body.complaintId, req.user!.userId),
	),
	status: respond("Payment retrieved", (req) =>
		PaymentService.status(String(req.params.id), req.user!),
	),
	verify: respond("Payment checked with Stripe", (req) =>
		PaymentService.verify(String(req.params.id), req.user!),
	),
	cancel: respond("Checkout status updated", (req) =>
		PaymentService.cancel(String(req.params.id), req.user!),
	),
	report: respond("Resolution report retrieved", (req) =>
		PaymentService.report(String(req.params.id), req.user!),
	),
};
