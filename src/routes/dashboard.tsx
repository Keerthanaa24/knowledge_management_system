import { createFileRoute, Link, useMatch } from "@tanstack/react-router";
import { useEffect, useMemo, useState, useRef } from "react";
import { AnimatePresence, motion, useInView } from "framer-motion";
import {
  FolderOpen, Activity,
  Crown, Medal, Zap, Quote
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageTransition } from "@/components/PageTransition";
import { useAuth } from "@/lib/auth-context";
import { MilestoneAlertPopup } from "@/components/MilestoneAlertPopup";
import { api } from "@/services/api";

// ── Types ────────────────────────────────────
interface TopContributor {
  name: string;
  count: number;
  empId: string;
  points: number;
}

interface ModuleDistribution {
  name: string;
  count: number;
  percent: number;
}

interface DashboardData {
  total_documents: number;
  my_uploads: number;
  last_upload: string | null;
  top_contributors: {
    employee_id: string;
    name: string;
    uploads: number;
    points: number;
  }[];
  module_distribution: { name: string; count: number; percent: number }[];
  recent_activity: {
    id: string;
    title: string;
    action: string;
    updated_at: string;
  }[];
  recent_uploads: {
    id: string;
    title: string;
    updated_at: string;
    uploaded_by: string;
    uploaded_by_name?: string;
    file_type?: string;
    size?: string;
    module?: string;
  }[];
  recent_briefs: {
    id: string;
    title: string;
    updated_at: string;
    uploaded_by: string;
    file_type?: string;
  }[];
}

// ── Daily Inspirational Quotes ─────────────
const DAILY_QUOTES = [
  "Knowledge shared is knowledge squared.",
  "Your contribution today builds tomorrow's SAP excellence.",
  "In the middle of difficulty lies opportunity. – Albert Einstein",
  "The best way to predict the future is to create it. – Peter Drucker",
  "Alone we are smart. Together we are brilliant.",
  "SAP runs the world; you make it smarter every day.",
  "Success is not final, failure is not fatal: it is the courage to continue that counts.",
  "Every document you upload is a brick in Nordia's knowledge fortress.",
  "Strive not to be a success, but rather to be of value. – Albert Einstein",
  "Innovation distinguishes between a leader and a follower. – Steve Jobs",
  "Your ideas are the fuel for Nordia's digital transformation.",
  "Teamwork divides the task and multiplies the success.",
  "Learning is a treasure that will follow its owner everywhere. – Chinese Proverb",
  "The only limit to our realization of tomorrow is our doubts of today.",
  "Quality is not an act, it is a habit. – Aristotle",
  "Small daily improvements over time lead to stunning results.",
  "SAP knowledge is power – share it, grow it, live it.",
  "Be the change you wish to see in the world. – Mahatma Gandhi",
  "Data is the new oil; knowledge is the refinery.",
  "Great things are done by a series of small things brought together. – Vincent Van Gogh",
  "The expert in anything was once a beginner. Keep uploading, keep growing.",
  "Your work fills a larger purpose – keep Nordia ahead of the curve.",
  "The future depends on what you do today. – Mahatma Gandhi",
  "Collaboration allows us to know more than we are capable of knowing alone.",
  "Turn your knowledge into the company's superpower.",
  "Excellence is not a skill, it's an attitude. – Ralph Marston",
  "Every master was once a disaster. Keep learning, keep sharing.",
  "Nordia's strength lies in the collective intelligence of its people.",
  "Act as if what you do makes a difference. It does. – William James",
  "Your growth and Nordia's growth are one and the same.",
  "Don't watch the clock; do what it does. Keep going. – Sam Levenson",
  "SAP landscapes change; knowledge endures.",
];

function getTodaysQuote(): string {
  const today = new Date().toDateString();
  const storedDate = localStorage.getItem("nordia_quote_date");
  if (storedDate === today) {
    const savedQuote = localStorage.getItem("nordia_quote_text");
    if (savedQuote) return savedQuote;
  }
  const random = DAILY_QUOTES[Math.floor(Math.random() * DAILY_QUOTES.length)];
  localStorage.setItem("nordia_quote_date", today);
  localStorage.setItem("nordia_quote_text", random);
  return random;
}

// ── Route with instant loader ─────────────────
export const Route = createFileRoute("/dashboard")({
  ssr: false,
  loader: async (): Promise<DashboardData> => {
    return api.get<DashboardData>("/dashboard/");
  },
  component: Dashboard,
});

// ── Enhanced Kinetic Counter Hook ──
function useCounter(target: number, duration = 1200) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const id = setInterval(() => {
      const p = Math.min(1, (Date.now() - start) / duration);
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p === 1) clearInterval(id);
    }, 24);
    return () => clearInterval(id);
  }, [target, duration]);
  return v;
}

// ── High‑Contrast SAP Module Palette ──
const MODULE_COLORS: Record<string, { gradient: string; text: string; border: string; bg: string; shadow: string }> = {
  "SAP BASIS": { gradient: "from-cyan-400 via-teal-400 to-emerald-400", text: "text-cyan-300", border: "border-cyan-500/40", bg: "bg-cyan-500/15", shadow: "shadow-cyan-500/40" },
  "SAP Security & GRC": { gradient: "from-fuchsia-400 via-pink-500 to-rose-400", text: "text-fuchsia-300", border: "border-fuchsia-500/40", bg: "bg-fuchsia-500/15", shadow: "shadow-fuchsia-500/40" },
  "SAP BTP & Cloud": { gradient: "from-blue-400 via-indigo-400 to-sky-400", text: "text-sky-300", border: "border-sky-500/40", bg: "bg-sky-500/15", shadow: "shadow-sky-500/40" },
  "SAP Fiori": { gradient: "from-amber-400 via-orange-500 to-yellow-400", text: "text-amber-300", border: "border-amber-500/40", bg: "bg-amber-500/15", shadow: "shadow-amber-500/40" },
  "SAP Automation": { gradient: "from-emerald-400 via-green-500 to-lime-400", text: "text-emerald-300", border: "border-emerald-500/40", bg: "bg-emerald-500/15", shadow: "shadow-emerald-500/40" },
};

// ── Scroll‑triggered progress bar ──
function ProgressBar({ percent, gradient }: { percent: number; gradient: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (inView) {
      const timer = setTimeout(() => setWidth(percent), 100);
      return () => clearTimeout(timer);
    }
  }, [inView, percent]);

  return (
    <div ref={ref} className="h-3 rounded-full bg-slate-900 overflow-hidden p-[2px] border border-white/[0.03]">
      <motion.div
        className={`h-full rounded-full bg-gradient-to-r ${gradient} shadow-lg`}
        initial={{ width: 0 }}
        animate={{ width: `${width}%` }}
        transition={{ duration: 1.8, type: "spring", stiffness: 30 }}
      />
    </div>
  );
}

// ── Cinematic Scroll‑Reveal Wrapper ──
function ScrollReveal({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true, amount: 0.15 });
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 40, scale: 0.96, filter: "blur(4px)" }}
      animate={isInView ? { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" } : {}}
      transition={{ duration: 0.8, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

function Dashboard() {
  const { user } = useAuth();

  const match = useMatch({ from: Route.to });
  const initialData = (match?.loaderData as DashboardData) || null;
  const [dashData, setDashData] = useState<DashboardData | null>(initialData);

  const isAdmin = useMemo(() => {
    return user?.role === "Admin" || user?.id?.toLowerCase() === "admin" || false;
  }, [user]);

  const [milestones, setMilestones] = useState<any[]>([]);
  const [showMilestonePopup, setShowMilestonePopup] = useState(false);

  // ── Daily Quote State ──
  const [dailyQuote, setDailyQuote] = useState<string | null>(null);
  const [showDailyQuote, setShowDailyQuote] = useState(false);

  useEffect(() => {
    // Load quote and auto-dismiss after 8 seconds
    const quote = getTodaysQuote();
    setDailyQuote(quote);
    setShowDailyQuote(true);
    const timer = setTimeout(() => setShowDailyQuote(false), 8000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (isAdmin) {
        api.get<any[]>("/dashboard/milestones")
          .then(data => {
            if (data.length > 0) {
              setMilestones(data);
              setShowMilestonePopup(true);
            }
          })
          .catch(() => { });
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [isAdmin, user]);

  // Background refresh every 60 seconds – uses api.get for auto token refresh
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const data = await api.get<DashboardData>("/dashboard/");
        setDashData(data);
      } catch (e) { console.error(e); }
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  const totalDocuments = dashData?.total_documents ?? 0;
  const myUploadCount = dashData?.my_uploads ?? 0;

  const myUploadCountAnimated = useCounter(myUploadCount);
  const totalDocumentsAnimated = useCounter(totalDocuments);

  const topUploaders = useMemo<TopContributor[]>(() => {
    if (!dashData?.top_contributors) return [];
    return dashData.top_contributors.map(tc => ({
      name: tc.name,
      count: tc.uploads,
      empId: tc.employee_id,
      points: tc.points,
    }));
  }, [dashData]);

  const moduleDistribution = useMemo<ModuleDistribution[]>(() => {
    if (!dashData?.module_distribution) return [];
    return dashData.module_distribution.map(m => ({
      name: m.name,
      count: m.count,
      percent: m.percent,
    }));
  }, [dashData]);

  if (!dashData) {
    return (
      <PageTransition>
        <div className="max-w-7xl mx-auto p-6 space-y-6">
          <div className="h-24 bg-slate-800/50 rounded-2xl animate-pulse" />
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="h-64 bg-slate-800/50 rounded-xl animate-pulse" />
            <div className="h-64 bg-slate-800/50 rounded-xl animate-pulse" />
          </div>
        </div>
      </PageTransition>
    );
  }

  return (
    <PageTransition>
      {/* ── Daily Quote Banner (animated) ── */}

      <div className="space-y-6 max-w-7xl relative selection:bg-teal-500/30 text-base overflow-hidden">

        {/* ── Daily Quote (compact, glassmorphism, above welcome card) ── */}
        <AnimatePresence>
          {showDailyQuote && dailyQuote && (
            <motion.div
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 100, damping: 14 }}
              className="flex items-center justify-center"
            >
              <div className="relative max-w-2xl w-full py-2 px-5 rounded-xl bg-white/5 backdrop-blur-xl border border-teal-500/30 shadow-lg shadow-teal-500/10 overflow-hidden">
                {/* Animated glass light streak */}
                <motion.div
                  className="absolute inset-0 bg-gradient-to-r from-transparent via-teal-400/10 to-transparent skew-x-12"
                  animate={{ left: ['-100%', '200%'] }}
                  transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                />
                <div className="relative flex items-center gap-3">
                  {/* Quote icon – colourful and animated */}
                  <motion.div
                    animate={{ rotate: [0, 4, -4, 0] }}
                    transition={{ duration: 2, repeat: Infinity }}
                    className="shrink-0"
                  >
                    <Quote className="w-5 h-5 text-amber-400 drop-shadow-[0_0_4px_rgba(251,191,36,0.6)]" />
                  </motion.div>
                  {/* Stylish text – serif, italic, colourful gradient */}
                  <p className="text-base font-serif italic tracking-wide bg-clip-text text-transparent bg-gradient-to-r from-teal-300 via-amber-300 to-pink-300 drop-shadow-sm">
                    {dailyQuote}
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Ambient light fields */}
        <div className="absolute -top-40 left-1/4 w-96 h-96 bg-cyan-500/5 rounded-full blur-[140px] pointer-events-none" />
        <div className="absolute top-1/2 right-10 w-[450px] h-[450px] bg-fuchsia-500/5 rounded-full blur-[160px] pointer-events-none" />

        {/* ── Welcome Banner ── */}
        <ScrollReveal>
          <div className="relative overflow-hidden rounded-2xl bg-[#080f1a] bg-gradient-to-br from-[#0c192e] via-[#091324] to-[#050a12] border border-[#1e3a67] p-8 shadow-[0_0_50px_rgba(0,0,0,0.6)] group">
            <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff02_1px,transparent_1px),linear-gradient(to_bottom,#ffffff02_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none" />
            <motion.div className="absolute -top-12 -right-12 w-56 h-56 bg-teal-500/10 rounded-full blur-3xl group-hover:bg-teal-500/15 transition-all duration-700" animate={{ scale: [1, 1.2, 1] }} transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }} />
            <motion.div className="absolute -bottom-10 -left-10 w-44 h-44 bg-fuchsia-500/10 rounded-full blur-2xl animate-pulse" />

            <div className="flex flex-col md:flex-row items-center justify-between gap-6 relative z-10">
              {/* Left side: Profile photo + Welcome text */}
              <div className="flex flex-col sm:flex-row items-center text-center sm:text-left gap-5">
                <Link to="/profile" className="shrink-0">
                  <div className="w-24 h-24 rounded-full overflow-hidden border-[3px] border-teal-400/60 shadow-[0_0_25px_rgba(20,184,166,0.3)] hover:border-teal-300 hover:scale-105 transition-all duration-300 cursor-pointer group/avatar">
                    {user?.profile_photo ? (
                      <img
                        src={user.profile_photo}
                        alt="Profile"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-teal-500 via-cyan-500 to-indigo-600 flex items-center justify-center">
                        <span className="text-4xl font-black text-white tracking-wider drop-shadow-md">
                          {user?.name?.charAt(0)?.toUpperCase() || "U"}
                        </span>
                      </div>
                    )}
                  </div>
                </Link>

                <div>
                  <h1 className="text-xl font-bold text-slate-400 tracking-wide flex items-center gap-1.5 justify-center sm:justify-start">
                    Welcome back,
                  </h1>
                  <p className="text-3xl font-black bg-clip-text text-transparent bg-gradient-to-r from-teal-400 via-cyan-200 to-white drop-shadow-sm tracking-tight mt-0.5">
                    {user?.name || user?.id || "NR-CONSULTANT"}
                  </p>
                  {isAdmin && (
                    <Badge className="mt-2 bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40 text-xs font-semibold px-2.5 py-0.5 rounded shadow-md shadow-fuchsia-500/10">
                      System Admin
                    </Badge>
                  )}
                </div>
              </div>

              {/* Right side: Interactive Kinetic Stats Block */}
              <div className="flex flex-wrap items-center justify-center gap-6 md:gap-8 bg-black/40 border border-white/[0.04] p-5 rounded-xl backdrop-blur-md">

                {/* Stat 1 – My Uploads → links to profile (user's own uploads) */}
                <Link to="/my-uploads" className="text-center group/stat px-5 py-1.5 min-w-[120px]">
                  <motion.div
                    className="inline-block"
                    animate={{ scale: [1, 1.05, 1] }}
                    transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
                    whileHover={{ scale: 1.25, rotate: [0, -8, 8, 0] }}
                  >
                    <span className="text-5xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-b from-teal-300 to-emerald-400 font-mono drop-shadow-[0_2px_12px_rgba(45,212,191,0.4)]">
                      {myUploadCountAnimated}
                    </span>
                  </motion.div>
                  <p className="text-sm font-black uppercase tracking-widest text-teal-300/70 group-hover/stat:text-teal-200 transition-colors mt-2">My Uploads</p>
                </Link>

                <div className="w-px h-12 bg-gradient-to-b from-transparent via-slate-600 to-transparent" />

                {/* Stat 2 – Total Docs → links to /clients */}
                <Link to="/clients" className="text-center group/stat px-5 py-1.5 min-w-[120px]">
                  <motion.div
                    className="inline-block"
                    animate={{ scale: [1, 1.05, 1] }}
                    transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut", delay: 0.3 }}
                    whileHover={{ scale: 1.25, y: -6 }}
                  >
                    <span className="text-5xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-b from-cyan-300 to-blue-500 font-mono drop-shadow-[0_2px_12px_rgba(56,189,248,0.4)]">
                      {totalDocumentsAnimated}
                    </span>
                  </motion.div>
                  <p className="text-sm font-black uppercase tracking-widest text-cyan-300/70 group-hover/stat:text-cyan-200 transition-colors mt-2">Total Docs</p>
                </Link>

                <div className="w-px h-12 bg-gradient-to-b from-transparent via-slate-600 to-transparent" />

                {/* Stat 3 – My Activity → links to profile */}
                <Link to="/profile" className="text-center group/stat px-5 py-1.5 min-w-[120px] flex flex-col items-center justify-center">
                  <motion.div
                    animate={{ scale: [1, 1.15, 1] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
                    whileHover={{ scale: 1.3, rotate: 360 }}
                    className="p-2 bg-gradient-to-tr from-fuchsia-500 to-pink-500 rounded-xl shadow-lg shadow-fuchsia-500/30"
                  >
                    <Activity className="w-6 h-6 text-white" />
                  </motion.div>
                  <p className="text-sm font-black uppercase tracking-widest text-fuchsia-400/80 group-hover/stat:text-fuchsia-300 transition-colors mt-2">My Activity</p>
                </Link>
              </div>
            </div>
          </div>
        </ScrollReveal>

        {/* ── Module Distribution + Elite Contributors ── */}
        <div className="grid lg:grid-cols-2 gap-6 items-stretch">

          {/* SAP Module Footprint Card */}
          <ScrollReveal className="flex">
            <Card className="p-6 bg-[#091220] bg-gradient-to-b from-[#0c182b] to-[#070e1a] backdrop-blur-xl border border-teal-500/20 shadow-2xl w-full flex flex-col justify-between min-h-[320px] hover:border-teal-500/40 transition-colors rounded-2xl">
              <div>
                <h2 className="text-2xl font-extrabold text-teal-100 mb-6 flex items-center gap-2.5 tracking-tight">
                  <FolderOpen className="w-6 h-6 text-teal-400" /> Dynamic SAP Module Footprint
                </h2>
                <div className="space-y-4">
                  {moduleDistribution.map((mod) => {
                    const c = MODULE_COLORS[mod.name] || MODULE_COLORS["SAP BASIS"];
                    return (
                      <motion.div key={mod.name} whileHover={{ scale: 1.015 }} className="cursor-default group">
                        <div className="flex justify-between text-base mb-1.5 font-bold">
                          <span className={`${c.text} transition-colors group-hover:text-white`}>{mod.name}</span>
                          <span className="text-teal-300/50 font-mono font-extrabold group-hover:text-teal-300 transition-colors">{mod.count} documents</span>
                        </div>
                        <ProgressBar percent={mod.percent} gradient={c.gradient} />
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            </Card>
          </ScrollReveal>

          {/* Elite Contributors Card */}
          <ScrollReveal delay={0.1} className="flex">
            <Card className="p-6 bg-[#091220] bg-gradient-to-b from-[#0c182b] to-[#070e1a] backdrop-blur-xl border border-teal-500/20 shadow-2xl w-full flex flex-col relative overflow-hidden group hover:border-yellow-500/30 transition-all duration-300 rounded-2xl">
              <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/50 pointer-events-none z-20" />
              <motion.div
                className="absolute top-0 left-1/2 -translate-x-1/2 w-[140%] h-24 bg-gradient-to-b from-yellow-500/10 via-amber-500/5 to-transparent blur-3xl pointer-events-none z-10"
                animate={{ opacity: [0.4, 0.75, 0.4], y: [-5, 5, -5] }}
                transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
              />

              <div className="relative z-10 flex flex-col h-full justify-between">
                <div>
                  <div className="flex items-center justify-between mb-5 shrink-0">
                    <h2 className="text-2xl font-extrabold text-teal-100 flex items-center gap-2.5 tracking-tight">
                      <motion.div animate={{ rotate: [0, 8, -8, 0], scale: [1, 1.1, 1] }} transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}>
                        <Crown className="w-6 h-6 text-yellow-400 drop-shadow-[0_0_8px_rgba(234,179,8,0.6)]" />
                      </motion.div>
                      Nordia Elite Contributors
                    </h2>
                    <span className="text-xs font-mono font-bold bg-teal-950/60 border border-teal-500/30 text-teal-300 px-2.5 py-1 rounded-full shadow-inner">
                      Active: {topUploaders.reduce((s, u) => s + u.count, 0)} Uploads
                    </span>
                  </div>

                  <div className="overflow-hidden relative h-[320px] rounded-xl bg-black/30 border border-white/[0.02] p-2">
                    <motion.div
                      className="space-y-3 absolute inset-x-2"
                      animate={{ y: ["0%", "-50%"] }}
                      transition={{ duration: 22, repeat: Infinity, ease: "linear" }}
                      whileHover={{ animationPlayState: "paused" }}
                    >
                      {[...topUploaders, ...topUploaders].map((u, i) => {
                        const idx = i % topUploaders.length;
                        const rank = idx + 1;
                        const isMedal = rank <= 3;
                        const medalStyles = [
                          { text: "text-yellow-400 drop-shadow-[0_0_12px_rgba(234,179,8,0.8)]", bg: "bg-yellow-500/10 border-yellow-400/30", label: "Gold Uploader" },
                          { text: "text-slate-300 drop-shadow-[0_0_12px_rgba(203,213,225,0.7)]", bg: "bg-slate-400/10 border-slate-300/30", label: "Silver Master" },
                          { text: "text-amber-600 drop-shadow-[0_0_12px_rgba(217,119,6,0.7)]", bg: "bg-amber-700/10 border-amber-600/30", label: "Bronze Core" }
                        ];
                        const rawPoints = u.points;
                        const displayPoints = isAdmin || user?.id === u.empId;
                        return (
                          <motion.div
                            key={`${u.name}-${i}`}
                            className={`flex items-center justify-between px-4 py-3 rounded-xl border transition-all duration-300 backdrop-blur-md ${isMedal ? `${medalStyles[rank - 1].bg} shadow-md` : "bg-slate-900/40 border-white/[0.04] hover:bg-slate-900/80"}`}
                          >
                            <div className="flex items-center gap-3.5 min-w-0 flex-1">
                              {isMedal ? (
                                <div className="shrink-0 animate-pulse">
                                  <Medal className={`w-6 h-6 ${medalStyles[rank - 1].text}`} />
                                </div>
                              ) : (
                                <span className="w-6 h-6 rounded-full bg-teal-950/80 border border-teal-500/30 flex items-center justify-center text-sm font-bold text-teal-300 font-mono shrink-0">
                                  {rank}
                                </span>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className={`text-lg font-extrabold tracking-wide truncate ${isMedal ? "text-white" : "text-slate-200"}`}>
                                    {u.name}
                                  </span>
                                  <span className="text-xs font-mono bg-black/40 px-1.5 py-0.5 rounded text-teal-400/70 border border-white/[0.02]">
                                    {u.empId}
                                  </span>
                                </div>

                                {displayPoints ? (
                                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-1 mt-1 text-sm font-semibold text-yellow-400/90">
                                    <Zap className="w-4 h-4 fill-current text-yellow-400" />
                                    <span>{rawPoints.toLocaleString()} Appraisal Points</span>
                                    {user?.id === u.empId && <span className="text-xs text-teal-400/80 font-mono bg-teal-950/60 px-1 rounded border border-teal-500/20 ml-1">You</span>}
                                  </motion.div>
                                ) : (
                                  <div className="text-xs text-slate-500 mt-0.5 italic">Points lock secured</div>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-col items-end gap-0.5 ml-3 shrink-0">
                              <span className="text-xs text-teal-400/50 uppercase tracking-widest font-bold">Uploads</span>
                              <span className={`text-xl font-black font-mono ${isMedal ? medalStyles[rank - 1].text : "text-teal-300"}`}>
                                {u.count}
                              </span>
                            </div>
                          </motion.div>
                        );
                      })}
                    </motion.div>
                  </div>
                </div>
              </div>
            </Card>
          </ScrollReveal>
        </div>
      </div>
      {showMilestonePopup && milestones.length > 0 && (
        <MilestoneAlertPopup
          milestones={milestones}
          onClose={() => setShowMilestonePopup(false)}
        />
      )}
    </PageTransition>
  );
}