import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { OTPInput } from "@/components/OTPInput";
import { mockAuth } from "@/services/mock-auth";
import { PageTransition } from "@/components/PageTransition";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { NordiaLogo } from "@/components/NordiaLogo";

export const Route = createFileRoute("/reset-password")({ component: Reset });

function strength(pw: string) {
  let s = 0;
  if (pw.length >= 8) s += 25;
  if (/[A-Z]/.test(pw)) s += 25;
  if (/[0-9]/.test(pw)) s += 25;
  if (/[^A-Za-z0-9]/.test(pw)) s += 25;
  return s;
}

function Reset() {
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [pw, setPw] = useState("");
  const [cpw, setCpw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => { setEmail(localStorage.getItem("reset_email") || ""); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (pw !== cpw) { setErr("Passwords do not match"); return; }
    if (strength(pw) < 75) { setErr("Use a stronger password (8+ chars, upper, number)."); return; }
    setLoading(true);
    const r = await mockAuth.resetPassword(email, otp, pw);
    setLoading(false);
    if (!r.success) { setErr("Invalid OTP or email."); return; }
    toast.success("Password reset successful");
    localStorage.removeItem("reset_email");
    nav({ to: "/login" });
  };

  const s = strength(pw);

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

        {/* Floating particles – 200 dots, medium size */}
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
            <div className="flex flex-col items-center mb-8">
              {/* Logo */}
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
                <div className="absolute inset-0 bg-teal-500/20 blur-2xl rounded-full -z-10" />
              </div>

              <div className="w-14 h-14 rounded-2xl bg-teal-500/20 flex items-center justify-center text-teal-400 mb-4">
                <ShieldCheck className="w-7 h-7" />
              </div>
              <h1 className="text-xl font-bold text-white">Reset Password</h1>
              <p className="text-sm text-teal-200/60 mt-1">{email || "your email"}</p>
            </div>
            <form onSubmit={submit} className="space-y-5">
              <div>
                <Label className="block mb-2 text-teal-100/80">Verification Code</Label>
                <OTPInput value={otp} onChange={setOtp} />
              </div>
              <div className="space-y-2">
                <Label className="text-teal-100/80">New Password</Label>
                <Input
                  type="password"
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  className="h-11 bg-[#1a1a2e] border-teal-500/20 text-white placeholder:text-gray-500 focus:border-teal-400 focus:ring-teal-400/20 transition-all duration-300"
                  required
                />
                <Progress value={s} className="h-1.5" />
                <p className="text-xs text-teal-300/50">
                  {s < 50 ? "Weak" : s < 75 ? "Fair" : s < 100 ? "Good" : "Strong"}
                </p>
              </div>
              <div className="space-y-2">
                <Label className="text-teal-100/80">Confirm Password</Label>
                <Input
                  type="password"
                  value={cpw}
                  onChange={(e) => setCpw(e.target.value)}
                  className="h-11 bg-[#1a1a2e] border-teal-500/20 text-white placeholder:text-gray-500 focus:border-teal-400 focus:ring-teal-400/20 transition-all duration-300"
                  required
                />
              </div>
              {err && (
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-sm text-red-400 bg-red-500/10 p-2 rounded-lg border border-red-500/20"
                >
                  {err}
                </motion.p>
              )}
              <Button
                type="submit"
                disabled={loading}
                className="w-full h-11 bg-gradient-to-r from-teal-600 via-cyan-500 to-blue-500 hover:from-teal-500 hover:via-cyan-400 hover:to-blue-400 text-white font-semibold shadow-xl shadow-teal-500/25 transition-all duration-300 active:scale-[0.97]"
              >
                {loading ? "Resetting…" : "Reset Password"}
              </Button>
            </form>
          </Card>

        </motion.div>
      </div>
    </PageTransition>
  );
}