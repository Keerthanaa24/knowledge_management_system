import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { useState } from "react";
import { Loader2, Lock, User, Eye, EyeOff, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { mockAuth } from "@/services/mock-auth";
import { PageTransition } from "@/components/PageTransition";
import { toast } from "sonner";
import { NordiaLogo } from "@/components/NordiaLogo";

export const Route = createFileRoute("/login")({ component: LoginPage });

function LoginPage() {
  const nav = useNavigate();
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPw, setShowPw] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await mockAuth.login(id.trim(), pw);
    setLoading(false);

    if (res.success) {
      toast.success("Credentials verified");
      if (res.requires_totp_setup) {
        nav({ to: "/setup-totp" });
      } else if (res.requires_totp) {
        nav({ to: "/verify-sms-otp" });
      } else {
        nav({ to: "/dashboard" });
      }
      return;
    }
    if (res.locked) {
      nav({ to: "/account-locked" });
      return;
    }
    setError(`Invalid credentials. ${res.remaining} attempt${res.remaining === 1 ? "" : "s"} remaining.`);
  };

  return (
    <PageTransition>
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#0a0a14] relative overflow-hidden">
        {/* Animated background orbs */}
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

        {/* Floating particles – 60 dots, larger size */}
        {Array.from({ length: 200 }).map((_, i) => (
          <motion.div
            key={i}
            className="absolute rounded-full"
            style={{
              width: `${2 + Math.random() * 6}px`,        // medium 4‑10 px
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
            <div className="flex flex-col items-center mb-8">
              {/* Logo – no separate background, blending via mix‑blend‑mode */}
              <div className="relative mb-4">
                <motion.div
                  initial={{ scale: 1 }}
                  animate={{ scale: [1, 1.08, 1] }}
                  transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                  className="flex items-center justify-center"
                >
                  <NordiaLogo
                    src="https://www.nordia.in/assets/img/nordia/nordia-logo%20(2).png"
                    className="w-auto px-3 h-20"
                  />
                </motion.div>
                {/* Soft glow behind the logo */}
                <div className="absolute inset-0 bg-teal-500/20 blur-2xl rounded-full -z-10" />
              </div>

              <p className="text-sm text-teal-200/60 mt-1">Knowledge Management System</p>

            </div>

            <form onSubmit={submit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="id" className="text-teal-100/80">Employee ID</Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-teal-300/50" />
                  <Input
                    id="id"
                    value={id}
                    onChange={(e) => setId(e.target.value)}
                    placeholder="NR201"
                    required
                    className="pl-10 h-11 bg-[#1a1a2e] border-teal-500/20 text-white placeholder:text-gray-500 focus:border-teal-400 focus:ring-teal-400/20 transition-all duration-300"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label htmlFor="pw" className="text-teal-100/80">Password</Label>
                  <Link to="/forgot-password" className="text-xs text-teal-400 hover:text-teal-300 transition-colors">Forgot password?</Link>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-teal-300/50" />
                  <Input
                    id="pw"
                    type={showPw ? "text" : "password"}
                    value={pw}
                    onChange={(e) => setPw(e.target.value)}
                    placeholder="••••••"
                    required
                    className="pl-10 pr-10 h-11 bg-[#1a1a2e] border-teal-500/20 text-white placeholder:text-gray-500 focus:border-teal-400 focus:ring-teal-400/20 transition-all duration-300"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((s) => !s)}
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-teal-300/50 hover:text-teal-300"
                  >
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {error && (
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-sm text-red-400 bg-red-500/10 p-2 rounded-lg border border-red-500/20"
                >
                  {error}
                </motion.p>
              )}

              <Button
                type="submit"
                disabled={loading}
                className="w-full h-11 bg-gradient-to-r from-teal-600 via-cyan-500 to-blue-500 hover:from-teal-500 hover:via-cyan-400 hover:to-blue-400 text-white font-semibold shadow-xl shadow-teal-500/25 transition-all duration-300 active:scale-[0.97]"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Signing in…
                  </>
                ) : (
                  "Sign In"
                )}
              </Button>
            </form>

            <p className="text-center text-sm text-teal-200/40 mt-6">
              Don't have an account?{" "}
              <Link to="/signup" className="text-teal-400 hover:text-teal-300 font-medium transition-colors">
                Sign Up
              </Link>
            </p>
          </Card>

          {/* Footer – bold white, clearly visible */}
          <p className="text-center text-sm font-bold text-white mt-10">
            © 2026 Nordia Infotech. All rights reserved.
          </p>
        </motion.div>
      </div>
    </PageTransition>
  );
}