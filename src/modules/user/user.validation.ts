import { z } from "zod";
import { nameField } from "../auth/auth.validation";

export const UserValidation = {
	updateProfile: z.object({ body: z.object({ name: nameField }).strict() }),
};
