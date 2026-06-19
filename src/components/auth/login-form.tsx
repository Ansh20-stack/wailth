"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";

import { loginAction } from "@/lib/actions/auth";
import { WailthWordmark } from "@/components/auth/wailth-wordmark";

export function LoginForm() {
  const [state, formAction, pending] = useActionState(loginAction, undefined);
  const [showPassword, setShowPassword] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    try {
      setGoogleError(null);
      await signIn("google", { callbackUrl: "/dashboard" });
    } catch {
      setGoogleError("Couldn't connect to Google. Check your connection and try again.");
    }
  };

  return (
    <div className="font-jakarta font-medium w-full max-w-[420px] mx-auto rounded-2xl bg-white px-10 py-5 flex flex-col gap-3" style={{ boxShadow: "0 4px 24px rgba(0,0,0,0.07), 0 1px 4px rgba(0,0,0,0.05)" }}>

      {/* Logo */}
      <div className="flex justify-center">
        <WailthWordmark className="text-[28px]" />
      </div>

      {/* Heading */}
      <div className="flex flex-col gap-1">
        <h1 className="font-jakarta text-[26px] font-bold tracking-tight text-[#0A0A0A]">Welcome back</h1>
        <p className="text-[14px] text-[#888888]">Sign in to continue to your account</p>
      </div>

      {/* General error */}
      {state?.error && (
        <p className="rounded-[10px] bg-destructive/10 px-4 py-3 text-[13px] text-destructive">
          {state.error}
        </p>
      )}

      {/* Form */}
      <form action={formAction} className="flex flex-col gap-3">
        {/* Email */}
        <div className="flex flex-col gap-0.5">
          <label htmlFor="login-email" className="px-1 text-[11px] font-medium text-[#666]">Email address</label>
          <div className="flex flex-col gap-1">
            <div className="relative">
              <Mail className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                aria-describedby={state?.fieldErrors?.email ? "login-email-error" : undefined}
                required
                className={`h-[52px] w-full rounded-[10px] border bg-white pl-11 pr-4 text-[14px] text-[#0A0A0A] placeholder:text-[#C4C4C4] outline-none focus:ring-2 transition-colors ${
                  state?.fieldErrors?.email
                    ? "border-destructive focus:border-destructive focus:ring-destructive/50"
                    : "border-[#E5E5E5] focus:border-primary focus:ring-primary/70"
                }`}
              />
            </div>
            {state?.fieldErrors?.email && (
              <p id="login-email-error" className="px-1 text-[12px] text-destructive">{state.fieldErrors.email}</p>
            )}
          </div>
        </div>

        {/* Password */}
        <div className="flex flex-col gap-0.5">
          <label htmlFor="login-password" className="px-1 text-[11px] font-medium text-[#666]">Password</label>
          <div className="flex flex-col gap-1">
            <div className="relative">
              <Lock className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                id="login-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Your password"
                aria-describedby={state?.fieldErrors?.password ? "login-password-error" : undefined}
                required
                className={`h-[52px] w-full rounded-[10px] border bg-white pl-11 pr-11 text-[14px] text-[#0A0A0A] placeholder:text-[#C4C4C4] outline-none focus:ring-2 transition-colors ${
                  state?.fieldErrors?.password
                    ? "border-destructive focus:border-destructive focus:ring-destructive/50"
                    : "border-[#E5E5E5] focus:border-primary focus:ring-primary/70"
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#555] transition-colors"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {state?.fieldErrors?.password && (
              <p id="login-password-error" className="px-1 text-[12px] text-destructive">{state.fieldErrors.password}</p>
            )}
          </div>
        </div>

        {/* Remember + Forgot */}
        <div className="flex items-center justify-between">
          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[#555555] -my-2 py-2">
            <input
              type="checkbox"
              name="remember"
              className="size-[18px] cursor-pointer rounded border-[#E5E5E5] accent-primary"
            />
            Remember me
          </label>
          <Link href="/forgot-password" className="text-[13px] font-medium text-primary hover:underline">
            Forgot password?
          </Link>
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={pending}
          className="mt-1 flex h-[52px] w-full items-center justify-center gap-2 rounded-[10px] text-[14px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          style={{
            background: "linear-gradient(90deg, #FE4800 0%, #C83800 100%)",
            boxShadow: "0 8px 20px rgba(254,72,0,0.25)",
          }}
        >
          {pending ? (
            <><Loader2 className="size-4 animate-spin" /> Signing in…</>
          ) : (
            <>Sign in <ArrowRight className="size-4" /></>
          )}
        </button>
      </form>

      {/* Divider */}
      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-[#E5E5E5]" />
        <span className="text-[12px] text-[#888888]">Or continue with</span>
        <div className="h-px flex-1 bg-[#E5E5E5]" />
      </div>

      {/* Google error */}
      {googleError && (
        <p className="rounded-[10px] bg-destructive/10 px-4 py-3 text-[13px] text-destructive">
          {googleError}
        </p>
      )}

      {/* Google button */}
      <button
        type="button"
        onClick={handleGoogleSignIn}
        className="flex h-[52px] w-full items-center justify-center gap-3 rounded-[10px] border border-[#E5E5E5] bg-white text-[14px] font-medium text-[#0A0A0A] transition-colors hover:bg-gray-100"
      >
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
          <path d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z" fill="#4285F4" />
          <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z" fill="#34A853" />
          <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z" fill="#FBBC05" />
          <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z" fill="#EA4335" />
        </svg>
        Continue with Google
      </button>

      {/* Footer */}
      <p className="text-center text-[13px] text-[#888888]">
        Don&apos;t have an account?{" "}
        <Link href="/register" className="font-medium text-primary hover:underline">Sign up</Link>
      </p>
    </div>
  );
}
