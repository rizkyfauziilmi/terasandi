export type ManagedUser = {
  id: string;
  name: string;
  email: string;
  username?: string | null;
  displayUsername?: string | null;
  image?: string | null;
  role?: string | null;
  createdAt: Date | string;
};

export type UserRole = "admin" | "user";

export type ConfirmActionType = "revoke" | "remove" | "make-admin";

export type ConfirmAction = {
  action: ConfirmActionType;
  user: ManagedUser;
};
