import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { OTPInput } from "@/components/OTPInput";
import { mockAuth } from "@/services/mock-auth";
import { useAuth } from "@/lib/auth-context";
import { PageTransition } from "@/components/PageTransition";
import { QrCode, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/setup-totp")({ component: SetupTotpPage });

function SetupTotpPage() {
    const nav = useNavigate();
    const { setUser } = useAuth();
    const [qrCode, setQrCode] = useState<string | null>(null);
    const [setupToken, setSetupToken] = useState<string | null>(null);
    const [code, setCode] = useState("");
    const [err, setErr] = useState(false);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        const storedQr = localStorage.getItem("nordia.qr_code");
        const storedToken = localStorage.getItem("nordia.setup_token");
        if (!storedQr || !storedToken) {
            nav({ to: "/login" });
            return;
        }
        setQrCode(storedQr);
        setSetupToken(storedToken);
    }, [nav]);

    const submit = async () => {
        if (!setupToken) return;
        setErr(false);
        setLoading(true);
        try {
            const result = await mockAuth.verifyTotpSetup(setupToken, code);
            if (result.success) {
                const user = mockAuth.getUser();
                if (user) {
                    setUser(user);
                    toast.success("Welcome to Nordia KMS");
                    window.location.href = "/dashboard";
                    return;
                }
            }
            setErr(true);
        } finally {
            setLoading(false);
        }
    };

    return (
        <PageTransition>
            <div className="min-h-screen flex items-center justify-center p-4">
                <motion.div
                    initial={{ scale: 0.95, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="w-full max-w-md"
                >
                    <Card className="p-8 shadow-2xl shadow-primary/10 backdrop-blur-xl bg-white/80">
                        <div className="flex flex-col items-center mb-6">
                            <div className="w-14 h-14 rounded-2xl bg-blue-100 flex items-center justify-center text-primary mb-4">
                                <QrCode className="w-7 h-7" />
                            </div>
                            <h1 className="text-xl font-bold">Set Up Two‑Factor Authentication</h1>
                            <p className="text-sm text-muted-foreground mt-1 text-center">
                                Scan this QR code with your Microsoft Authenticator app, then enter the 6‑digit code below.
                            </p>
                        </div>

                        {qrCode && (
                            <div className="flex justify-center mb-6">
                                <img
                                    src={`data:image/png;base64,${qrCode}`}
                                    alt="TOTP QR Code"
                                    className="w-48 h-48 border rounded-lg"
                                />
                            </div>
                        )}

                        <OTPInput value={code} onChange={setCode} error={err} />
                        <Button
                            disabled={loading || code.length !== 6}
                            onClick={submit}
                            className="w-full h-11 mt-6 active:scale-[0.97]"
                        >
                            {loading ? (
                                <>
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                    Verifying…
                                </>
                            ) : (
                                "Verify & Complete Setup"
                            )}
                        </Button>
                    </Card>
                </motion.div>
            </div>
        </PageTransition>
    );
}