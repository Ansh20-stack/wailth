"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Loader2 } from "lucide-react";

import { resetPasswordAction } from "@/lib/actions/auth";
import { WailthWordmark } from "@/components/auth/wailth-wordmark";

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(resetPasswordAction, undefined);
  const [showPassword, setShowPassword] = useState(false);

  if (state?.success) {
    return (
      <div className="font-jakarta font-medium w-full max-w-[420px] mx-auto rounded-2xl bg-white px-10 py-8 flex flex-col gap-4" style={{ boxShadow: "0 4px 24px rgba(0,0,0,0.07), 0 1px 4px rgba(0,0,0,0.05)" }}>
        <div className="flex justify-center">
          <WailthWordmark className="text-[28px]" />
        </div>
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-primary/10">
            <Lock className="size-5 text-primary" />
          </div>
          <div>
            <h1 className="font-jakarta text-[22px] font-bold tracking-tight text-[#0A0A0A]">Password updated</h1>
            <p className="mt-1 text-[14px] text-[#888888]">Your password has been changed. You can now sign in with your new password.</p>
          </div>
        </div>
        <Link
          href="/login"
          className="flex h-[46px] w-full items-center justify-center gap-2 rounded-[10px] text-[14px] font-medium text-white transition-opacity hover:opacity-90"
          style={{ background: "linear-gradient(90deg, #FE4800 0%, #C83800 100%)", boxShadow: "0 8px 20px rgba(254,72,0,0.25)" }}
        >
          Sign in <ArrowRight className="size-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="font-jakarta font-medium w-full max-w-[420px] mx-auto rounded-2xl bg-white px-10 py-8 flex flex-col gap-4" style={{ boxShadow: "0 4px 24px rgba(0,0,0,0.07), 0 1px 4px rgba(0,0,0,0.05)" }}>

      <div className="flex justify-center">
        <WailthWordmark className="text-[28px]" />
      </div>

      <div className="flex flex-col gap-1">
        <h1 className="font-jakarta text-[26px] font-bold tracking-tight text-[#0A0A0A]">Set new password</h1>
        <p className="text-[14px] text-[#888888]">Choose a strong password for your account.</p>
      </div>

      {state?.error && (
        <div className="rounded-[10px] bg-destructive/10 px-4 py-3 text-[13px] text-destructive">
          {state.error}{" "}
          {state.error.includes("expired") && (
            <Link href="/forgot-password" className="font-medium underline">Request a new link</Link>
          )}
        </div>
      )}

      <form action={formAction} className="flex flex-col gap-3">
        <input type="hidden" name="token" value={token} />

        <div className="flex flex-col gap-0.5">
          <label htmlFor="reset-password" className="px-1 text-[11px] font-medium text-[#666]">New password</label>
          <div className="flex flex-col gap-1">
            <div className="relative">
              <Lock className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                id="reset-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Min. 8 characters"
                aria-describedby={state?.fieldError ? "reset-password-error" : undefined}
                required
                className={`h-[52px] w-full rounded-[10px] border bg-white pl-11 pr-11 text-[14px] text-[#0A0A0A] placeholder:text-[#C4C4C4] outline-none focus:ring-2 transition-colors ${
                  state?.fieldError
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
            {state?.fieldError && (
              <p id="reset-password-error" className="px-1 text-[12px] text-destructive">{state.fieldError}</p>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={pending}
          className="flex h-[52px] w-full items-center justify-center gap-2 rounded-[10px] text-[14px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          style={{ background: "linear-gradient(90deg, #FE4800 0%, #C83800 100%)", boxShadow: "0 8px 20px rgba(254,72,0,0.25)" }}
        >
          {pending ? (
            <><Loader2 className="size-4 animate-spin" /> Updating…</>
          ) : (
            <>Update password <ArrowRight className="size-4" /></>
          )}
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
