import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata = { title: "Set new password | WAILTH" };

interface Props {
  searchParams: Promise<{ token?: string }>;
}

export default async function ResetPasswordPage({ searchParams }: Props) {
  const { token } = await searchParams;

  if (!token) {
    return (
      <div className="font-jakarta font-medium w-full max-w-[420px] mx-auto rounded-2xl bg-white px-10 py-8 flex flex-col gap-4 text-center"
        style={{ boxShadow: "0 4px 24px rgba(0,0,0,0.07), 0 1px 4px rgba(0,0,0,0.05)" }}>
        <h1 className="font-jakarta text-[22px] font-bold tracking-tight text-[#0A0A0A]">Invalid link</h1>
        <p className="text-[14px] text-[#888888]">This reset link is missing or invalid. Please request a new one.</p>
        <Link
          href="/forgot-password"
          className="flex h-[46px] w-full items-center justify-center gap-2 rounded-[10px] border border-[#E5E5E5] text-[14px] text-[#0A0A0A] transition-colors hover:bg-gray-50"
        >
          <ArrowLeft className="size-4" />
          Request new link
        </Link>
      </div>
    );
  }

  return <ResetPasswordForm token={token} />;
}
