import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { AppSidebar } from "@/components/layout/app-sidebar";
import {
  SidebarInset,
  SidebarProvider,
} from "@/components/ui/sidebar";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  if (!session?.user) {
    redirect("/login");
  }

  return (
    <SidebarProvider>
      <AppSidebar user={session.user} />
      <SidebarInset
        className="!bg-transparent overflow-x-hidden"
        style={{
          backgroundImage: "url('/sky-bg.jpg')",
          backgroundSize: "cover",
          backgroundPosition: "top center",
          backgroundAttachment: "local",
        }}
      >
        <div className="flex min-h-0 w-full flex-1 overflow-hidden">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
