import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { AuthHero } from "@/components/auth/auth-hero";

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  if (session?.user) {
    redirect("/dashboard");
  }

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-[#F5F5F5]">
      {/* Left panel — form area (gray bg, card inside) */}
      <div className="w-[41%] min-w-[480px] flex flex-col items-center justify-center overflow-y-auto px-6 py-10">
        {children}
      </div>

      {/* Right panel — hero (dark, rounded) */}
      <div className="flex-1 relative overflow-hidden bg-black rounded-[20px] m-4">
        <AuthHero />
      </div>
    </div>
  );
}
