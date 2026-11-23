import { z } from "zod";
import { nameField } from "../auth/auth.validation.js";

export const UserValidation = {
	updateProfile: z.object({ body: z.object({ name: nameField }).strict() }),
};
