import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Loader2, User, Key, Smartphone, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { OTPInput } from "@/components/OTPInput";
import { api } from "@/services/api";
import { PageTransition } from "@/components/PageTransition";
import { toast } from "sonner";
import { NordiaLogo } from "@/components/NordiaLogo";

export const Route = createFileRoute("/forgot-password")({ component: ForgotPasswordPage });

// Strong password policy (same as signup)
const PASSWORD_POLICY = {
  minLength: 8,
  requireUppercase: true,
  requireLowercase: true,
  requireDigit: true,
  requireSpecial: true,
};

interface PasswordChecks {
  minLength: boolean;
  uppercase: boolean;
  lowercase: boolean;
  digit: boolean;
  special: boolean;
}

function checkPassword(password: string): PasswordChecks {
  return {
    minLength: password.length >= PASSWORD_POLICY.minLength,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    digit: /\d/.test(password),
    special: /[!@#$%^&*(),.?":{}|<>]/.test(password),
  };
}

function allChecksPassed(checks: PasswordChecks): boolean {
  return checks.minLength && checks.uppercase && checks.lowercase && checks.digit && checks.special;
}

function ForgotPasswordPage() {
  const nav = useNavigate();
  const [step, setStep] = useState<"id" | "reset">("id");
  const [employeeId, setEmployeeId] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [totp, setTotp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  const [checks, setChecks] = useState<PasswordChecks>({
    minLength: false,
    uppercase: false,
    lowercase: false,
    digit: false,
    special: false,
  });

  useEffect(() => {
    setChecks(checkPassword(newPassword));
  }, [newPassword]);

  const isPasswordStrong = allChecksPassed(checks);

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.post<{ reset_token?: string }>("/auth/forgot-password", {
        employee_id: employeeId,
      });
      if (res.reset_token) {
        setResetToken(res.reset_token);
        setStep("reset");
        toast.success("Verify your identity with TOTP");
      } else {
        setResetToken("placeholder");
        setStep("reset");
        toast.success("If the account exists, verify with TOTP");
      }
    } catch {
      toast.success("If the account exists, verify with TOTP");
      setResetToken("placeholder");
      setStep("reset");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    if (!isPasswordStrong) {
      // Replace inline checklist with a toast
      toast.error("Password does not meet security requirements.");
      return;
    }
    setLoading(true);
    try {
      await api.post("/auth/reset-password", {
        reset_token: resetToken,
        totp,
        new_password: newPassword,
      });
      toast.success("Password reset successful. Please log in.");
      nav({ to: "/login" });
    } catch {
      setError("Invalid TOTP or reset token expired.");
    } finally {
      setLoading(false);
    }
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
          {/* Glow ring */}
          <motion.div
            className="absolute -inset-1 bg-gradient-to-r from-teal-500 via-cyan-400 to-blue-500 rounded-2xl blur-2xl opacity-60"
            animate={{ opacity: [0.4, 0.7, 0.4] }}
            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
          />

          <Card className="relative p-6 bg-[#0f0f1a]/85 backdrop-blur-3xl border-white/10 shadow-2xl shadow-teal-500/10 z-10">
            <div className="flex flex-col items-center mb-4">
              {/* Logo */}
              <div className="relative mb-2">
                <motion.div
                  initial={{ scale: 1 }}
                  animate={{ scale: [1, 1.05, 1] }}
                  transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                  className="flex items-center justify-center"
                >
                  <NordiaLogo
                    src="https://www.nordia.in/assets/img/nordia/nordia-logo%20(2).png"
                    className="w-auto px-3 h-16"
                  />
                </motion.div>
                <div className="absolute inset-0 bg-teal-500/20 blur-2xl rounded-full -z-10" />
              </div>
            </div>

            {step === "id" ? (
              <>
                <h1 className="text-xl font-bold text-white mb-4">Reset Your Password</h1>

                <form onSubmit={handleRequestReset} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="employeeId" className="text-teal-100/80">Employee ID</Label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-teal-300/50" />
                      <Input
                        id="employeeId"
                        value={employeeId}
                        onChange={(e) => setEmployeeId(e.target.value)}
                        required
                        className="pl-10 h-10 bg-[#1a1a2e] border-teal-500/20 text-white placeholder:text-gray-500 focus:border-teal-400 focus:ring-teal-400/20 transition-all duration-300"
                      />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    disabled={loading}
                    className="w-full h-10 bg-gradient-to-r from-teal-600 via-cyan-500 to-blue-500 hover:from-teal-500 hover:via-cyan-400 hover:to-blue-400 text-white font-semibold shadow-xl shadow-teal-500/25 transition-all duration-300 active:scale-[0.97]"
                  >
                    {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                    Continue
                  </Button>
                </form>
              </>
            ) : (
              <>
                <h1 className="text-xl font-bold text-white mb-4">Set New Password</h1>
                <p className="text-sm text-teal-200/60 mb-6">
                  Enter your TOTP code and a new password.
                </p>
                <form onSubmit={handleReset} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label className="text-teal-100/80">TOTP Code</Label>
                    <div className="flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-teal-300/50" />
                      <OTPInput value={totp} onChange={setTotp} error={false} />
                    </div>
                  </div>

                  {/* New Password */}
                  <div className="space-y-1.5">
                    <Label htmlFor="newPassword" className="text-teal-100/80">New Password</Label>
                    <div className="relative">
                      <Key className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-teal-300/50" />
                      <Input
                        id="newPassword"
                        type={showNewPw ? "text" : "password"}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="At least 8 characters"
                        required
                        className="pl-10 pr-10 h-10 bg-[#1a1a2e] border-teal-500/20 text-white placeholder:text-gray-500 focus:border-teal-400 focus:ring-teal-400/20 transition-all duration-300"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPw((s) => !s)}
                        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-teal-300/50 hover:text-teal-300"
                      >
                        {showNewPw ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    {/* Checklist REMOVED – now only toast on submit */}
                  </div>

                  {/* Confirm Password */}
                  <div className="space-y-1.5">
                    <Label htmlFor="confirmPassword" className="text-teal-100/80">Confirm Password</Label>
                    <div className="relative">
                      <Input
                        id="confirmPassword"
                        type={showConfirmPw ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                        className="pr-10 h-10 bg-[#1a1a2e] border-teal-500/20 text-white placeholder:text-gray-500 focus:border-teal-400 focus:ring-teal-400/20 transition-all duration-300"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPw((s) => !s)}
                        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-teal-300/50 hover:text-teal-300"
                      >
                        {showConfirmPw ? <EyeOff size={16} /> : <Eye size={16} />}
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
                    className="w-full h-10 bg-gradient-to-r from-teal-600 via-cyan-500 to-blue-500 hover:from-teal-500 hover:via-cyan-400 hover:to-blue-400 text-white font-semibold shadow-xl shadow-teal-500/25 transition-all duration-300 active:scale-[0.97]"
                  >
                    {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                    Reset Password
                  </Button>
                </form>
              </>
            )}
            <p className="text-center text-sm text-teal-200/40 mt-4">
              <Link to="/login" className="text-teal-400 hover:text-teal-300 transition-colors">
                Back to Login
              </Link>
            </p>
          </Card>
        </motion.div>
      </div>
    </PageTransition>
  );
}