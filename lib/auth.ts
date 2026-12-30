import { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
export function authReady() {
  return !!(
    process.env.GOOGLE_CLIENT_ID &&
    process.env.GOOGLE_CLIENT_SECRET &&
    process.env.NEXTAUTH_SECRET &&
    process.env.NEXTAUTH_URL
  );
}
export const authOptions: NextAuthOptions = {
  providers: authReady()
    ? [
        GoogleProvider({
          clientId: process.env.GOOGLE_CLIENT_ID!,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
        }),
      ]
    : [],
  session: { strategy: "jwt" },
  callbacks: {
    async signIn({ profile }) {
      return !!(profile as { email_verified?: boolean })?.email_verified;
    },
  },
};
