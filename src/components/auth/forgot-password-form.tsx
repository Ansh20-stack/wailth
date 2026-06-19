"use client";

import { useActionState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Mail } from "lucide-react";

import { forgotPasswordAction } from "@/lib/actions/auth";
import { WailthWordmark } from "@/components/auth/wailth-wordmark";

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(forgotPasswordAction, undefined);

  if (state?.success) {
    return (
      <div className="font-jakarta font-medium w-full max-w-[420px] mx-auto rounded-2xl bg-white px-10 py-8 flex flex-col gap-4" style={{ boxShadow: "0 4px 24px rgba(0,0,0,0.07), 0 1px 4px rgba(0,0,0,0.05)" }}>
        <div className="flex justify-center">
          <WailthWordmark className="text-[28px]" />
        </div>
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-primary/10">
            <Mail className="size-5 text-primary" />
          </div>
          <div>
            <h1 className="font-jakarta text-[22px] font-bold tracking-tight text-[#0A0A0A]">Check your inbox</h1>
            <p className="mt-1 text-[14px] text-[#888888]">
              If an account exists for <span className="font-medium text-[#555]">{state.email}</span>, you&apos;ll receive a reset link within a few minutes.
            </p>
          </div>
          <p className="text-[12px] text-[#AAAAAA]">Didn&apos;t get it? Check your spam folder.</p>
        </div>
        <Link
          href="/login"
          className="flex h-[46px] w-full items-center justify-center gap-2 rounded-[10px] border border-[#E5E5E5] text-[14px] text-[#0A0A0A] transition-colors hover:bg-gray-50"
        >
          <ArrowLeft className="size-4" />
          Back to login
        </Link>
      </div>
    );
  }

  return (
    <div className="font-jakarta font-medium w-full max-w-[420px] mx-auto rounded-2xl bg-white px-10 py-8 flex flex-col gap-4" style={{ boxShadow: "0 4px 24px rgba(0,0,0,0.07), 0 1px 4px rgba(0,0,0,0.05)" }}>

      {/* Logo */}
      <div className="flex justify-center">
        <WailthWordmark className="text-[28px]" />
      </div>

      {/* Heading */}
      <div className="flex flex-col gap-1">
        <h1 className="font-jakarta text-[26px] font-bold tracking-tight text-[#0A0A0A]">Reset your password</h1>
        <p className="text-[14px] text-[#888888]">
          Enter your email and we&apos;ll send you a reset link.
        </p>
      </div>

      {/* General error */}
      {state?.error && (
        <p className="rounded-[10px] bg-destructive/10 px-4 py-3 text-[13px] text-destructive">
          {state.error}
        </p>
      )}

      {/* Form */}
      <form action={formAction} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <div className="relative">
            <Mail className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-[#9CA3AF]" />
            <input
              name="email"
              type="email"
              autoComplete="email"
              placeholder="Email address"
              aria-label="Email address"
              aria-describedby={state?.fieldError ? "email-error" : undefined}
              required
              className={`h-[52px] w-full rounded-[10px] border bg-white pl-11 pr-4 text-[14px] text-[#0A0A0A] placeholder:text-[#C4C4C4] outline-none focus:ring-2 transition-colors ${
                state?.fieldError
                  ? "border-destructive focus:border-destructive focus:ring-destructive/50"
                  : "border-[#E5E5E5] focus:border-primary focus:ring-primary/70"
              }`}
            />
          </div>
          {state?.fieldError && (
            <p id="email-error" className="px-1 text-[12px] text-destructive">{state.fieldError}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={pending}
          className="flex h-[52px] w-full items-center justify-center gap-2 rounded-[10px] text-[14px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          style={{
            background: "linear-gradient(90deg, #FE4800 0%, #C83800 100%)",
            boxShadow: "0 8px 20px rgba(254,72,0,0.25)",
          }}
        >
          {pending ? "Sending…" : "Send reset link"}
          <ArrowRight className="size-4" />
        </button>
      </form>

      <Link
        href="/login"
        className="flex items-center justify-center gap-1.5 text-[13px] text-[#888888] hover:text-[#555] transition-colors"
      >
        <ArrowLeft className="size-3.5" />
        Back to login
      </Link>
    </div>
  );
}
