import { z } from "zod";
import { uuid } from "../../middlewares/requestSchemas";

export const PaymentValidation = {
	initiate: z.object({ body: z.object({ complaintId: uuid }).strict() }),
	checkoutReturn: z.object({
		query: z.object({ result: z.enum(["success", "cancel"]) }).strict(),
	}),
};
