import { respond } from "../../utils/respond";
import { UserService } from "./user.service";

export const UserController = {
	getProfile: respond("Profile retrieved", (req) =>
		UserService.getProfile(req.user!),
	),
	updateProfile: respond("Profile updated", (req) =>
		UserService.updateProfile(req.user!.userId, req.body.name),
	),
};
