import NextAuth, { type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import type { StaffRole } from "@prisma/client";

// セッション型の拡張（id / role を持たせる）
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: StaffRole;
    } & DefaultSession["user"];
  }
  interface User {
    role: StaffRole;
  }
}

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt" },
  pages: { signIn: "/admin/login" },
  providers: [
    Credentials({
      credentials: {
        email: { label: "メールアドレス", type: "email" },
        password: { label: "パスワード", type: "password" },
      },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;

        const staff = await prisma.staffUser.findUnique({ where: { email } });
        if (!staff || !staff.isActive) return null;

        const ok = await bcrypt.compare(password, staff.passwordHash);
        if (!ok) return null;

        await prisma.staffUser.update({
          where: { id: staff.id },
          data: { lastLoginAt: new Date() },
        });

        return {
          id: staff.id,
          name: staff.name,
          email: staff.email,
          role: staff.role,
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }
      return token;
    },
    session({ session, token }) {
      if (token) {
        session.user.id = token.id as string;
        session.user.role = token.role as StaffRole;
      }
      return session;
    },
  },
});
