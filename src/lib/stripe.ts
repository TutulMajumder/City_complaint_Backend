import Stripe from "stripe";
import config from "../config";
import AppError from "../utils/AppError";

let client: Stripe | undefined;

export function getStripe() {
	if (!config.stripe_secret_key)
		throw new AppError(503, "Stripe Checkout is not configured");
	client ??= new Stripe(config.stripe_secret_key, {
		timeout: 10_000,
		maxNetworkRetries: 1,
	});
	return client;
}
