import type { StaffRole } from "@prisma/client";
import { auth } from "./auth";

// ロールの序列。上位ほど強い権限。
const ROLE_RANK: Record<StaffRole, number> = {
  STAFF: 1,
  MANAGER: 2,
  ADMIN: 3,
};

export function hasRole(role: StaffRole, required: StaffRole): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[required];
}

export class AuthzError extends Error {
  constructor(
    public code: "UNAUTHORIZED" | "FORBIDDEN",
    message: string,
  ) {
    super(message);
  }
}

/** APIで認証必須＋最小ロールを要求。満たさなければ例外。 */
export async function requireStaff(required: StaffRole = "STAFF") {
  const session = await auth();
  if (!session?.user) {
    throw new AuthzError("UNAUTHORIZED", "ログインが必要です");
  }
  if (!hasRole(session.user.role, required)) {
    throw new AuthzError("FORBIDDEN", "権限がありません");
  }
  return session.user;
}
