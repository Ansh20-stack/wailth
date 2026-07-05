const APP_ENV = process.env.APP_ENV ?? "sandbox";

export const config = {
  env: APP_ENV as "sandbox" | "production",
  isSandbox: APP_ENV !== "production",

  aa: {
    baseUrl: process.env.AA_BASE_URL ?? "",
    clientId: process.env.AA_CLIENT_ID ?? "",
    clientSecret: process.env.AA_CLIENT_SECRET ?? "",
    redirectUrl: process.env.AA_REDIRECT_URL ?? "",
  },
} as const;
