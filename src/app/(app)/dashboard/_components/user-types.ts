export type ManagedUser = {
  id: string;
  name: string;
  email: string;
  username?: string | null;
  displayUsername?: string | null;
  image?: string | null;
  role?: string | null;
  banned?: boolean | null;
  banReason?: string | null;
  banExpires?: Date | string | null;
  createdAt: Date | string;
};

export type UserRole = "admin" | "user";

export type ConfirmActionType = "remove" | "make-admin" | "unban";

export type ConfirmAction = {
  action: ConfirmActionType;
  user: ManagedUser;
};

export function isUserBanned(user: Pick<ManagedUser, "banned" | "banExpires">) {
  if (!user.banned) {
    return false;
  }

  if (!user.banExpires) {
    return true;
  }

  return new Date(user.banExpires).getTime() > Date.now();
}
