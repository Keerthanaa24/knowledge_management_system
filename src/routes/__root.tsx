import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  useRouterState,
  useNavigate,
  Link,
} from "@tanstack/react-router";
import { AnimatePresence } from "framer-motion";
import { useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import { AppSidebar } from "@/components/AppSidebar";
import { ParticleBackground } from "@/components/ParticleBackground";

const PUBLIC = [
  "/login",
  "/verify-sms-otp",
  "/forgot-password",
  "/reset-password",
  "/account-locked",
  "/signup",
  "/setup-totp",
];

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 relative">
      <ParticleBackground count={30} />
      <div className="text-center">
        <h1 className="text-7xl font-bold text-primary">404</h1>
        <p className="mt-2 text-muted-foreground">Page not found</p>
        <Link to="/dashboard" className="inline-block mt-6 px-4 py-2 rounded-md bg-primary text-primary-foreground">
          Go home
        </Link>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider delayDuration={200}>
          <Shell />
          <Toaster position="top-right" richColors />
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

function Shell() {
  const path = useRouterState({ select: (r) => r.location.pathname });
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const isPublic = PUBLIC.includes(path);

  useEffect(() => {
    if (path === "/") {
      const token = localStorage.getItem("access_token");
      navigate({ to: token ? "/dashboard" : "/login" });
      return;
    }
    if (!isPublic && !isAuthenticated) {
      const token = localStorage.getItem("access_token");
      if (!token) navigate({ to: "/login" });
    }
  }, [path, isAuthenticated, isPublic, navigate]);

  if (isPublic || !isAuthenticated) {
    return (
      <div className="min-h-screen relative bg-gradient-to-br from-[#0b1120] via-[#0d1b2a] to-[#0a1628]">
        <ParticleBackground />
        <AnimatePresence mode="wait">
          <div key={path}>
            <Outlet />
          </div>
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex relative bg-gradient-to-br from-[#0b1120] via-[#0d1b2a] to-[#0a1628]">
      <ParticleBackground count={35} />
      <AppSidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <main className="flex-1 p-6">
          <AnimatePresence mode="wait">
            <div key={path}>
              <Outlet />
            </div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}