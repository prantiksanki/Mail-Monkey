import {
	aiAvatar,
	avatarOptions,
	avatarPreview,
	removeAvatar,
	saveAvatar,
} from "./procedures/avatar";
import {
	aiAvatarStudio,
	avatarStudio,
	saveAvatarStudio,
} from "./procedures/avatar-studio";
import { createAvatarUploadUrl } from "./procedures/create-avatar-upload-url";
import { getConnectedMailboxes } from "./procedures/get-connected-mailboxes";

export const usersRouter = {
	avatarUploadUrl: createAvatarUploadUrl,
	listUserMailboxes: getConnectedMailboxes,
	avatar: {
		options: avatarOptions,
		preview: avatarPreview,
		save: saveAvatar,
		remove: removeAvatar,
		ai: aiAvatar,
		studio: {
			get: avatarStudio,
			save: saveAvatarStudio,
			ai: aiAvatarStudio,
		},
	},
};
