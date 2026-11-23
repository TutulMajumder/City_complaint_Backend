import { Router, raw } from "express";
import { auth } from "../../middlewares/checkAuth";
import { idParams } from "../../middlewares/requestSchemas";
import { validateRequest } from "../../middlewares/validateRequest";
import { PaymentController } from "./payment.controller";
import { PaymentValidation } from "./payment.validation";

export const StripeWebhookRoutes = Router();
StripeWebhookRoutes.post(
	"/webhook",
	raw({ type: "application/json" }),
	PaymentController.webhook,
);

export const PaymentRoutes = Router();
PaymentRoutes.get(
	"/return",
	validateRequest(PaymentValidation.checkoutReturn),
	PaymentController.checkoutReturn,
);
PaymentRoutes.post(
	"/initiate",
	auth("CITIZEN"),
	validateRequest(PaymentValidation.initiate),
	PaymentController.initiate,
);
PaymentRoutes.get(
	"/:id",
	auth("CITIZEN", "ADMIN"),
	validateRequest(idParams),
	PaymentController.status,
);
PaymentRoutes.post(
	"/:id/verify",
	auth("CITIZEN", "ADMIN"),
	validateRequest(idParams),
	PaymentController.verify,
);
PaymentRoutes.post(
	"/:id/cancel",
	auth("CITIZEN"),
	validateRequest(idParams),
	PaymentController.cancel,
);
PaymentRoutes.get(
	"/:id/report",
	auth("CITIZEN", "ADMIN"),
	validateRequest(idParams),
	PaymentController.report,
);
