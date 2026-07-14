import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageTransition } from "@/components/PageTransition";
import { ShieldAlert } from "lucide-react";

export const Route = createFileRoute("/account-locked")({ component: Locked });

function Locked() {
  const email = "nr201@nordia.in";
  return (
    <PageTransition>
      <div className="min-h-screen flex items-center justify-center p-4">
        <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="w-full max-w-md">
          <Card className="p-8 shadow-2xl shadow-destructive/10 border-destructive/20 backdrop-blur-xl bg-white/80">
            <div className="flex flex-col items-center text-center">
              <motion.div animate={{ scale: [1, 1.05, 1] }} transition={{ duration: 2, repeat: Infinity }}
                className="w-16 h-16 rounded-2xl bg-destructive/10 flex items-center justify-center text-destructive mb-4">
                <ShieldAlert className="w-8 h-8" />
              </motion.div>
              <h1 className="text-2xl font-bold">Account Locked</h1>
              <p className="text-sm text-muted-foreground mt-2">
                Too many failed attempts on <span className="font-medium text-foreground">{email}</span>.
                For your security, this account has been temporarily locked.
              </p>
              <div className="mt-6 flex gap-3 w-full">
                <Button asChild variant="outline" className="flex-1"><Link to="/login">Back to Login</Link></Button>
                <Button className="flex-1">Contact Administrator</Button>
              </div>
            </div>
          </Card>
        </motion.div>
      </div>
    </PageTransition>
  );
}
