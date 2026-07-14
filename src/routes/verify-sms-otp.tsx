import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { OTPInput } from "@/components/OTPInput";
import { mockAuth } from "@/services/mock-auth";
import { useAuth } from "@/lib/auth-context";
import { PageTransition } from "@/components/PageTransition";
import { Smartphone, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/verify-sms-otp")({ component: VerifyTotp });

function VerifyTotp() {
  const nav = useNavigate();
  const { setUser } = useAuth();
  const [code, setCode] = useState("");
  const [err, setErr] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const totpToken = localStorage.getItem("nordia.totp_token");
    if (!totpToken) {
      nav({ to: "/login" });
    }
  }, [nav]);

  const submit = async () => {
    setErr(false);
    setLoading(true);
    const r = await mockAuth.verifySmsOtp(code);
    setLoading(false);

    if (!r.success) {
      setErr(true);
      return;
    }

    // Tokens are already saved by mockAuth.verifySmsOtp – no need to repeat here.

    const user = mockAuth.getUser();
    if (!user) {
      toast.error("Session error. Please try again.");
      return;
    }
    setUser(user);

    toast.success("Welcome to Nordia KMS");
    setTimeout(() => {
      const destination = user.role === "Admin" ? "/admin" : "/dashboard";
      window.location.href = destination;
    }, 80);
  };

  return (
    <PageTransition>
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#0a0a14] relative overflow-hidden">
        {/* Animated background orbs – identical to login */}
        <motion.div
          className="absolute w-[800px] h-[800px] rounded-full bg-gradient-to-br from-teal-500/30 to-cyan-400/20 blur-[150px]"
          animate={{ x: [-300, 300, -300], y: [-150, 150, -150] }}
          transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
        />
        <motion.div
          className="absolute w-[500px] h-[500px] rounded-full bg-gradient-to-br from-blue-600/25 to-indigo-500/15 blur-[120px] right-0 bottom-0"
          animate={{ x: [200, -200, 200], y: [100, -100, 100] }}
          transition={{ duration: 18, repeat: Infinity, ease: "linear" }}
        />
        <motion.div
          className="absolute w-[400px] h-[400px] rounded-full bg-gradient-to-br from-cyan-400/20 to-teal-400/15 blur-[100px] left-1/3 top-1/3"
          animate={{ scale: [1, 1.3, 1], rotate: [0, 60, 0] }}
          transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
        />

        {/* Floating particles */}
        {Array.from({ length: 200 }).map((_, i) => (
          <motion.div
            key={i}
            className="absolute rounded-full"
            style={{
              width: `${2 + Math.random() * 6}px`,
              height: `${2 + Math.random() * 6}px`,
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              background: `radial-gradient(circle at 30% 30%, 
                hsl(${200 + Math.random() * 40}, 90%, 70%) 0%, 
                hsl(${160 + Math.random() * 40}, 90%, 50%) 60%, 
                transparent 100%)`,
              boxShadow: `0 0 ${8 + Math.random() * 12}px hsl(${180 + Math.random() * 40}, 80%, 60%)`,
            }}
            animate={{
              y: [0, -60, 0],
              opacity: [0, 1, 0.8, 0],
              scale: [0.8, 1.2, 1, 0.8],
            }}
            transition={{
              duration: 4 + Math.random() * 8,
              repeat: Infinity,
              delay: Math.random() * 6,
            }}
          />
        ))}

        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.4 }}
          className="w-full max-w-md relative z-10"
        >
          {/* Glow ring around card */}
          <motion.div
            className="absolute -inset-1 bg-gradient-to-r from-teal-500 via-cyan-400 to-blue-500 rounded-2xl blur-2xl opacity-60"
            animate={{ opacity: [0.4, 0.7, 0.4] }}
            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
          />

          <Card className="relative p-8 bg-[#0f0f1a]/85 backdrop-blur-3xl border-white/10 shadow-2xl shadow-teal-500/10 z-10">
            <div className="flex flex-col items-center mb-6">
              <div className="w-14 h-14 rounded-2xl bg-teal-500/10 flex items-center justify-center text-teal-400 mb-4 ring-1 ring-teal-500/30">
                <Smartphone className="w-7 h-7" />
              </div>
              <h1 className="text-xl font-bold text-white">Two‑Factor Authentication</h1>
              <p className="text-sm text-teal-200/60 mt-1 text-center">
                Enter the 6‑digit code from your Microsoft Authenticator app.
              </p>
            </div>
            {/* OTP input */}
            <div className="space-y-2">
              <OTPInput value={code} onChange={setCode} error={err} />
            </div>
            <Button
              disabled={loading || code.length !== 6}
              onClick={submit}
              className="w-full h-11 mt-6 bg-gradient-to-r from-teal-600 via-cyan-500 to-blue-500 hover:from-teal-500 hover:via-cyan-400 hover:to-blue-400 text-white font-semibold shadow-xl shadow-teal-500/25 transition-all duration-300 active:scale-[0.97] disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Verifying…
                </>
              ) : (
                "Verify & Sign In"
              )}
            </Button>
          </Card>
        </motion.div>
      </div>
    </PageTransition>
  );
}