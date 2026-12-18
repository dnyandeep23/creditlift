import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { env, googleEnabled } from "./env";
import { demoProfiles } from "./domain";

declare module "next-auth" {
  interface Session {
    authMode: "user" | "demo";
  }
}
export const { auth, handlers, signIn, signOut } = NextAuth({
  secret: env.AUTH_SECRET,
  pages: { signIn: "/overview" },
  providers: [
    ...(googleEnabled
      ? [
          Google({
            clientId: env.AUTH_GOOGLE_ID!,
            clientSecret: env.AUTH_GOOGLE_SECRET!,
          }),
        ]
      : []),
    ...(env.DEMO_MODE === "true" && env.AUTH_SECRET
      ? [
          Credentials({
            id: "demo",
            name: "Demo profile",
            credentials: { profile: { type: "text" } },
            authorize(input) {
              const profile = demoProfiles.find(
                (p) => p.name === input.profile,
              );
              return profile ? { id: profile.name, name: profile.name } : null;
            },
          }),
        ]
      : []),
  ],
  session: { strategy: "jwt" },
  callbacks: {
    jwt({ token, account, user }) {
      if (account) {
        const demo = account.provider === "demo";
        token.authMode = demo ? "demo" : "user";
        token.sub = demo
          ? "demo:" + user.id
          : account.provider + ":" + account.providerAccountId;
      }
      if (token.authMode === "demo" && env.DEMO_MODE !== "true") return null;
      if (token.authMode !== "demo" && !token.sub?.startsWith("google:"))
        return null;
      return token;
    },
    session({ session, token }) {
      session.authMode = token.authMode === "demo" ? "demo" : "user";
      if (session.user) session.user.id = token.sub!;
      return session;
    },
  },
});
