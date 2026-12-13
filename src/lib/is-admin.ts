export function isAdmin(role?: string | null) {
  return role?.split(",").includes("admin") ?? false;
}
