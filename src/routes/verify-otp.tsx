import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { OTPInput } from "@/components/OTPInput";
import { mockAuth } from "@/services/mock-auth";
import { PageTransition } from "@/components/PageTransition";
import { Mail, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/verify-otp")({ component: VerifyEmail });

function VerifyEmail() {
  const nav = useNavigate();
  const [code, setCode] = useState("");
  const [err, setErr] = useState(false);
  const [loading, setLoading] = useState(false);
  const [seconds, setSeconds] = useState(300);

  useEffect(() => {
    if (!localStorage.getItem("nordia.temp_token")) nav({ to: "/login" });
  }, [nav]);

  useEffect(() => {
    if (seconds <= 0) return;
    const t = setInterval(() => setSeconds((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [seconds]);

  const submit = async () => {
    setErr(false);
    setLoading(true);
    const r = await mockAuth.verifyEmailOtp(code);
    setLoading(false);

    if (!r.success) {
      setErr(true);
      return;
    }

    // TOTP setup required?
    if (r.requires_totp_setup) {
      sessionStorage.setItem("nordia.qr_code", r.qr_code!);
      sessionStorage.setItem("nordia.setup_token", r.setup_token!);
      nav({ to: "/setup-totp" });
      return;
    }

    // Normal flow
    toast.success("Email verified");
    nav({ to: "/verify-sms-otp" });
  };

  const mm = Math.floor(seconds / 60).toString().padStart(2, "0");
  const ss = (seconds % 60).toString().padStart(2, "0");

  return (
    <PageTransition>
      <div className="min-h-screen flex items-center justify-center p-4">
        <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="w-full max-w-md">
          <Card className="p-8 shadow-2xl shadow-primary/10 backdrop-blur-xl bg-white/80">
            <div className="flex flex-col items-center mb-6">
              <div className="w-14 h-14 rounded-2xl bg-blue-100 flex items-center justify-center text-primary mb-4">
                <Mail className="w-7 h-7" />
              </div>
              <h1 className="text-xl font-bold">Verify Email OTP</h1>
              <p className="text-sm text-muted-foreground mt-1 text-center">A 6‑digit code has been sent to your registered email.</p>
            </div>
            <OTPInput value={code} onChange={setCode} error={err} />
            <div className="text-center mt-4 text-sm text-muted-foreground">
              {seconds > 0 ? (
                <>Code expires in <span className="font-mono text-primary">{mm}:{ss}</span></>
              ) : (
                <button onClick={() => { setSeconds(300); toast.success("Code resent"); }} className="text-primary font-medium">Resend code</button>
              )}
            </div>
            <Button disabled={loading || code.length !== 6} onClick={submit} className="w-full h-11 mt-6 active:scale-[0.97]">
              {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Verifying…</> : "Verify & Continue"}
            </Button>
          </Card>
        </motion.div>
      </div>
    </PageTransition>
  );
}