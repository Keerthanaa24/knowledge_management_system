import { createFileRoute, useNavigate, useMatch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { motion, useInView } from "framer-motion";
import {
    Shield, UserCheck, Users, Clock, Crown, Activity, Medal, Zap, Camera
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageTransition } from "@/components/PageTransition";
import { useAuth } from "@/lib/auth-context";
import { api, getValidToken } from "@/services/api";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { MilestoneAlertPopup } from "@/components/MilestoneAlertPopup";

// ── Types ────────────────────────────────────────
interface PendingUser {
    employee_id: string;
    name: string;
    email: string;
    role: string;
    phone: string;
    requested_at: string;
}
interface UserRow {
    id: string;
    name: string;
    email: string;
    role: string;
    phone: string;
}
interface TopContributor {
    name: string;
    count: number;
    empId: string;
    points: number;
}
interface ActivityItem {
    id: string;
    doc: { id: string; title: string; uploadedBy: string };
    action: string;
    time: string;
}
interface DashboardData {
    total_documents: number;
    my_uploads: number;
    last_upload: string | null;
    top_contributors: { employee_id: string; name: string; uploads: number; points: number }[];
    recent_activity: { id: string; title: string; action: string; updated_at: string; uploaded_by: string; uploaded_by_name: string }[];
}

// ── Cinematic Scroll‑Reveal Wrapper ─────────────────
function ScrollReveal({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
    const ref = useRef<HTMLDivElement>(null);
    const isInView = useInView(ref, { once: true, amount: 0.1 });
    return (
        <motion.div
            ref={ref}
            initial={{ opacity: 0, y: 60, scale: 0.92, filter: "blur(8px)" }}
            animate={isInView ? { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" } : {}}
            transition={{ duration: 1.0, delay, ease: [0.16, 1, 0.3, 1] }}
            className={className}
        >
            {children}
        </motion.div>
    );
}

// ── Animated Background Particles ──────────────────
const FloatingParticles = () => (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {Array.from({ length: 20 }).map((_, i) => (
            <motion.div
                key={i}
                className="absolute rounded-full"
                style={{
                    width: `${2 + Math.random() * 4}px`,
                    height: `${2 + Math.random() * 4}px`,
                    left: `${Math.random() * 100}%`,
                    top: `${Math.random() * 100}%`,
                    background: `radial-gradient(circle, rgba(45,212,191,0.7) 0%, transparent 70%)`,
                    boxShadow: "0 0 8px rgba(45,212,191,0.5)",
                }}
                animate={{
                    y: [0, -60, 0],
                    opacity: [0, 1, 0.8, 0],
                    scale: [0.8, 1.3, 1, 0.8],
                }}
                transition={{
                    duration: 4 + Math.random() * 6,
                    repeat: Infinity,
                    delay: Math.random() * 5,
                }}
            />
        ))}
    </div>
);

// ── Route (instant loader – now uses api.get to fix 401) ──
export const Route = createFileRoute("/admin")({
    ssr: false,
    loader: async () => {
        try {
            const [pending, users, dash] = await Promise.all([
                api.get<PendingUser[]>("/admin/pending-users"),
                api.get<UserRow[]>("/admin/users"),
                api.get<DashboardData>("/dashboard/"),
            ]);
            return { pending, users, dash };
        } catch {
            throw new Error("Failed to load admin data");
        }
    },
    component: AdminPage,
});

function AdminPage() {
    const { user, setUser } = useAuth();
    const navigate = useNavigate();

    const match = useMatch({ from: Route.to });
    const initialData = match?.loaderData as {
        pending: PendingUser[];
        users: UserRow[];
        dash: DashboardData;
    } | null;

    const [pending, setPending] = useState<PendingUser[]>(initialData?.pending ?? []);
    const [allUsers, setAllUsers] = useState<UserRow[]>(initialData?.users ?? []);
    const [dashData, setDashData] = useState<DashboardData | null>(initialData?.dash ?? null);

    const [milestones, setMilestones] = useState<any[]>([]);
    const [showMilestonePopup, setShowMilestonePopup] = useState(false);
    const [photoUploading, setPhotoUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const timer = setTimeout(() => {
            api.get<any[]>("/dashboard/milestones")
                .then(data => {
                    if (data.length > 0) {
                        setMilestones(data);
                        setShowMilestonePopup(true);
                    }
                })
                .catch(() => { });
        }, 500);
        return () => clearTimeout(timer);
    }, []);

    // Background dashboard refresh every 60 seconds
    useEffect(() => {
        const interval = setInterval(async () => {
            try {
                const data = await api.get<DashboardData>("/dashboard/");
                setDashData(data);
            } catch (e) { console.error(e); }
        }, 60000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        if (user?.role !== "Admin") {
            navigate({ to: "/dashboard" });
        }
    }, [user, navigate]);

    const loadData = async () => {
        try {
            const [pendingData, usersData] = await Promise.all([
                api.get<PendingUser[]>("/admin/pending-users"),
                api.get<UserRow[]>("/admin/users"),
            ]);
            setPending(pendingData);
            setAllUsers(usersData);

        } catch (e) { console.error(e); }
    };

    const handleApprove = async (employeeId: string) => {
        await api.post(`/admin/approve/${employeeId}`, {});
        toast.success(`User ${employeeId} approved`);
        loadData();
    };
    const handleReject = async (employeeId: string) => {
        await api.post(`/admin/reject/${employeeId}`, {});
        toast.error(`User ${employeeId} rejected`);
        loadData();
    };

    const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 2 * 1024 * 1024) {
            toast.error("Image must be under 2 MB");
            return;
        }
        setPhotoUploading(true);
        try {
            const token = await getValidToken();
            if (!token) throw new Error("Not authenticated");
            const formData = new FormData();
            formData.append("file", file);
            const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api";
            const res = await fetch(`${API_BASE}/profile/photo`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body: formData,
            });
            if (res.ok) {
                toast.success("Profile photo updated");
                const data = await res.json();
                if (data.profile_photo && user) {
                    const updatedUser = { ...user, profile_photo: data.profile_photo };
                    setUser(updatedUser);
                    localStorage.setItem("user", JSON.stringify(updatedUser));
                }
            } else {
                toast.error("Upload failed");
            }
        } catch {
            toast.error("Upload failed");
        } finally {
            setPhotoUploading(false);
        }
    };

    if (user?.role !== "Admin") return null;

    const activeEmployees = allUsers.length - pending.length;
    const topUploaders: TopContributor[] = dashData?.top_contributors?.map(tc => ({
        name: tc.name, count: tc.uploads, empId: tc.employee_id, points: tc.points
    })) || [];
    const activityFeed: ActivityItem[] = (dashData?.recent_activity || [])
        .map(a => ({
            id: a.id,   // <-- the activity log id
            doc: { id: a.id, title: a.title, uploadedBy: a.uploaded_by_name || a.uploaded_by },
            action: a.action,
            time: formatDistanceToNow(new Date(a.updated_at), { addSuffix: true })
        }))
        .slice(0, 10);

    return (
        <PageTransition>
            <div className="space-y-6 max-w-7xl relative selection:bg-teal-500/30 text-base bg-gray-950">
                {/* Ambient light fields */}
                <div className="absolute -top-40 left-1/4 w-96 h-96 bg-cyan-500/5 rounded-full blur-[140px] pointer-events-none" />
                <div className="absolute top-1/2 right-10 w-[450px] h-[450px] bg-fuchsia-500/5 rounded-full blur-[160px] pointer-events-none" />
                <FloatingParticles />

                {/* ── Welcome Banner (Admin style, similar to dashboard) ── */}
                <ScrollReveal>
                    <div className="relative overflow-hidden rounded-2xl bg-[#080f1a] bg-gradient-to-br from-[#0c192e] via-[#091324] to-[#050a12] border border-[#1e3a67] p-1 shadow-[0_0_50px_rgba(0,0,0,0.6)] group">
                        <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff02_1px,transparent_1px),linear-gradient(to_bottom,#ffffff02_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none" />
                        <motion.div className="absolute -top-12 -right-12 w-56 h-56 bg-teal-500/10 rounded-full blur-3xl group-hover:bg-teal-500/15 transition-all duration-700" animate={{ scale: [1, 1.2, 1] }} transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }} />
                        <motion.div className="absolute -bottom-10 -left-10 w-44 h-44 bg-fuchsia-500/10 rounded-full blur-2xl animate-pulse" />

                        <div className="flex flex-col md:flex-row items-center justify-between gap-6 relative z-10">
                            {/* Left side: Profile photo + Welcome text */}
                            <div className="flex flex-col sm:flex-row items-center text-center sm:text-left gap-5">
                                <div className="shrink-0">
                                    <motion.div
                                        className="relative group/photo"
                                        whileHover={{ scale: 1.03 }}
                                        transition={{ type: "spring", stiffness: 300 }}
                                    >
                                        <div
                                            className="w-24 h-24 rounded-full overflow-hidden border-[3px] border-teal-400/60 shadow-[0_0_25px_rgba(20,184,166,0.3)] hover:border-teal-300 transition-all duration-300 cursor-pointer"
                                            onClick={() => fileInputRef.current?.click()}
                                        >
                                            {user?.profile_photo ? (
                                                <img
                                                    src={user.profile_photo}
                                                    alt="Profile"
                                                    className="w-full h-full object-cover"
                                                />
                                            ) : (
                                                <div className="w-full h-full bg-gradient-to-br from-teal-500 to-cyan-600 flex items-center justify-center">
                                                    <span className="text-4xl font-black text-white">
                                                        {user?.name?.charAt(0)?.toUpperCase() || "A"}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                        <div
                                            className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center opacity-0 group-hover/photo:opacity-100 transition-opacity cursor-pointer"
                                            onClick={() => fileInputRef.current?.click()}
                                        >
                                            <Camera className="w-7 h-7 text-white" />
                                        </div>
                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={handlePhotoUpload}
                                            disabled={photoUploading}
                                        />
                                    </motion.div>
                                </div>
                                <div>
                                    <h1 className="text-xl font-bold text-slate-400 tracking-wide flex items-center gap-1.5 justify-center sm:justify-start">
                                        Welcome,
                                    </h1>
                                    <p className="text-3xl font-black bg-clip-text text-transparent bg-gradient-to-r from-teal-400 via-cyan-200 to-white drop-shadow-sm tracking-tight mt-0.5">
                                        Admin
                                    </p>

                                </div>
                            </div>

                            {/* Right side: Admin Stats (enhanced animations) */}
                            <div className="flex flex-wrap items-center justify-center gap-6 md:gap-8 bg-black/40 border border-white/[0.04] p-5 rounded-xl backdrop-blur-md">
                                <motion.div
                                    className="text-center px-4 py-1.5 min-w-[105px]"
                                    whileHover={{ scale: 1.1, y: -3 }}
                                    transition={{ type: "spring", stiffness: 300, damping: 10 }}
                                >
                                    <motion.div
                                        className="inline-block"
                                        animate={{ scale: [1, 1.05, 1] }}
                                        transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
                                        whileHover={{ scale: 1.25, rotate: [0, -5, 5, 0] }}
                                    >
                                        <span className="text-4xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-b from-amber-300 to-amber-500 font-mono drop-shadow-[0_2px_10px_rgba(251,191,36,0.4)]">
                                            {pending.length}
                                        </span>
                                    </motion.div>
                                    <p className="text-[11px] font-black uppercase tracking-widest text-amber-300/70 mt-1">Pending</p>
                                </motion.div>
                                <div className="w-px h-10 bg-gradient-to-b from-transparent via-slate-700 to-transparent" />
                                <motion.div
                                    className="text-center px-4 py-1.5 min-w-[105px]"
                                    whileHover={{ scale: 1.1, y: -3 }}
                                    transition={{ type: "spring", stiffness: 300, damping: 10 }}
                                >
                                    <motion.div
                                        className="inline-block"
                                        animate={{ scale: [1, 1.05, 1] }}
                                        transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut", delay: 0.3 }}
                                        whileHover={{ scale: 1.25, y: -6 }}
                                    >
                                        <span className="text-4xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-b from-blue-300 to-blue-500 font-mono drop-shadow-[0_2px_10px_rgba(59,130,246,0.4)]">
                                            {allUsers.length}
                                        </span>
                                    </motion.div>
                                    <p className="text-[11px] font-black uppercase tracking-widest text-blue-300/70 mt-1">Total Users</p>
                                </motion.div>
                                <div className="w-px h-10 bg-gradient-to-b from-transparent via-slate-700 to-transparent" />
                                <motion.div
                                    className="text-center px-4 py-1.5 min-w-[105px]"
                                    whileHover={{ scale: 1.1, y: -3 }}
                                    transition={{ type: "spring", stiffness: 300, damping: 10 }}
                                >
                                    <motion.div
                                        className="inline-block"
                                        animate={{ scale: [1, 1.1, 1] }}
                                        transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
                                        whileHover={{ scale: 1.3, rotate: 360 }}
                                    >
                                        <span className="text-4xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-b from-green-300 to-green-500 font-mono drop-shadow-[0_2px_10px_rgba(34,197,94,0.4)]">
                                            {activeEmployees}
                                        </span>
                                    </motion.div>
                                    <p className="text-[11px] font-black uppercase tracking-widest text-green-300/70 mt-1">Active</p>
                                </motion.div>
                            </div>
                        </div>
                    </div>
                </ScrollReveal>

                {/* ── Row 1: Elite Contributors + All Users ── */}
                <div className="grid lg:grid-cols-2 gap-6">
                    {/* Elite Contributors */}
                    <ScrollReveal>
                        <Card className="relative overflow-hidden p-6 bg-[#0c1829]/90 backdrop-blur-xl border border-teal-500/20 shadow-2xl min-h-[520px] group hover:border-teal-400/40 transition-all duration-700 flex flex-col">
                            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/50 pointer-events-none z-20" />
                            <motion.div
                                className="absolute top-0 left-1/2 -translate-x-1/2 w-[140%] h-24 bg-gradient-to-b from-yellow-500/10 via-amber-500/5 to-transparent blur-3xl pointer-events-none z-10"
                                animate={{ opacity: [0.4, 0.75, 0.4], y: [-5, 5, -5] }}
                                transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
                            />
                            <div className="relative z-10 flex flex-col h-full">
                                <div className="flex items-center justify-between mb-4 shrink-0">
                                    <h2 className="text-2xl font-extrabold flex items-center gap-2.5 tracking-tight bg-gradient-to-r from-teal-300 to-cyan-200 bg-clip-text text-transparent">
                                        <motion.div animate={{ rotate: [0, 8, -8, 0], scale: [1, 1.1, 1] }} transition={{ duration: 4, repeat: Infinity }}>
                                            <Crown className="w-6 h-6 text-yellow-400 drop-shadow-[0_0_8px_rgba(234,179,8,0.6)]" />
                                        </motion.div>
                                        Elite Contributors
                                    </h2>
                                    <span className="text-xs font-mono font-bold bg-teal-950/60 border border-teal-500/30 text-teal-300 px-2.5 py-1 rounded-full">
                                        Active: {topUploaders.reduce((s, u) => s + u.count, 0)} Uploads
                                    </span>
                                </div>
                                <div className="h-[400px] overflow-hidden relative rounded-xl bg-black/20 border border-white/[0.02] p-2">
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
                                                { text: "text-yellow-400 drop-shadow-[0_0_12px_rgba(234,179,8,0.8)]", bg: "bg-yellow-500/10 border-yellow-400/30" },
                                                { text: "text-slate-300 drop-shadow-[0_0_12px_rgba(203,213,225,0.7)]", bg: "bg-slate-400/10 border-slate-300/30" },
                                                { text: "text-amber-600 drop-shadow-[0_0_12px_rgba(217,119,6,0.7)]", bg: "bg-amber-700/10 border-amber-600/30" },
                                            ];
                                            return (
                                                <motion.div
                                                    key={`${u.name}-${i}`}
                                                    initial={{ opacity: 0, x: -20 }}
                                                    animate={{ opacity: 1, x: 0 }}
                                                    transition={{ duration: 0.5, delay: i * 0.1 }}
                                                    className={`flex items-center justify-between px-4 py-3 rounded-xl border backdrop-blur-md ${isMedal ? `${medalStyles[rank - 1].bg} shadow-md` : "bg-slate-900/40 border-white/[0.04]"}`}
                                                >
                                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                                        {isMedal ? (
                                                            <motion.div animate={{ scale: [1, 1.3, 1] }} transition={{ duration: 2, repeat: Infinity }}>
                                                                <Medal className={`w-5 h-5 ${medalStyles[rank - 1].text}`} />
                                                            </motion.div>
                                                        ) : (
                                                            <span className="w-6 h-6 rounded-full bg-teal-950/80 border border-teal-500/30 flex items-center justify-center text-xs font-bold text-teal-300">
                                                                {rank}
                                                            </span>
                                                        )}
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-2">
                                                                <span className={`text-base font-extrabold truncate ${isMedal ? "text-white" : "text-slate-200"}`}>
                                                                    {u.name}
                                                                </span>
                                                                <span className="text-xs font-mono bg-black/40 px-1.5 py-0.5 rounded text-teal-400/70 border border-white/[0.02]">
                                                                    {u.empId}
                                                                </span>
                                                            </div>
                                                            <div className="flex items-center gap-1 mt-1 text-sm font-semibold text-yellow-400/90">
                                                                <Zap className="w-4 h-4 fill-current text-yellow-400" />
                                                                <span>{u.points.toLocaleString()} Appraisal Points</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="flex flex-col items-end shrink-0">
                                                        <span className="text-xs text-teal-400/50 uppercase tracking-widest font-bold">Uploads</span>
                                                        <span className={`text-lg font-black font-mono ${isMedal ? medalStyles[rank - 1].text : "text-teal-300"}`}>
                                                            {u.count}
                                                        </span>
                                                    </div>
                                                </motion.div>
                                            );
                                        })}
                                    </motion.div>
                                </div>
                            </div>
                        </Card>
                    </ScrollReveal>

                    {/* All Users */}
                    <ScrollReveal delay={0.1}>
                        <Card className="p-6 bg-[#0b1626]/90 backdrop-blur-xl border border-teal-500/20 shadow-2xl min-h-[520px] group hover:border-teal-400/40 transition-all duration-700 flex flex-col">
                            <h2 className="text-2xl font-extrabold mb-4 shrink-0 bg-gradient-to-r from-teal-300 to-cyan-200 bg-clip-text text-transparent">All Users ({allUsers.length})</h2>
                            <div className="flex-1 overflow-y-auto custom-scrollbar-admin pr-1">
                                {allUsers.length === 0 ? (
                                    <div className="flex items-center justify-center h-full">
                                        <p className="text-slate-500 text-lg font-medium">No users found.</p>
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {allUsers.map((u, i) => (
                                            <motion.div
                                                key={u.id}
                                                initial={{ opacity: 0, x: -10 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                transition={{ delay: i * 0.04 }}
                                                whileHover={{ scale: 1.01, x: 2 }}
                                                className="flex items-center justify-between p-3 bg-slate-900/60 rounded-xl border border-white/[0.05]"
                                            >
                                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                                    <span className="font-bold text-white text-base truncate">{u.name}</span>
                                                    <span className="text-sm text-slate-300 truncate">{u.email} · {u.phone}</span>
                                                </div>
                                                <Badge className="bg-teal-500/20 text-teal-300 border-teal-500/40 text-xs shrink-0 ml-2">{u.id}</Badge>
                                            </motion.div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </Card>
                    </ScrollReveal>
                </div>

                {/* ── Row 2: Global Activity Log + Pending Approvals ── */}
                <div className="grid lg:grid-cols-2 gap-6">
                    {/* Global Activity Log */}
                    <ScrollReveal>
                        <Card className="p-6 bg-[#0b1626]/90 backdrop-blur-xl border border-teal-500/20 shadow-2xl h-full min-h-[420px] group hover:border-teal-400/40 transition-all duration-700">
                            <div className="flex items-center justify-between mb-4">
                                <h2 className="text-2xl font-extrabold flex items-center gap-2.5 bg-gradient-to-r from-teal-300 to-cyan-200 bg-clip-text text-transparent">
                                    <Activity className="w-6 h-6 text-orange-400" />
                                    Global Activity Log
                                </h2>
                                <Badge className="bg-orange-500/20 text-orange-300 border-orange-500/40 text-xs font-mono">Live Master Feed</Badge>
                            </div>
                            <div className="space-y-4">
                                {activityFeed.length === 0 ? (
                                    <p className="text-slate-500 text-center py-12 text-lg font-medium">No recent activity recorded.</p>
                                ) : (
                                    activityFeed.map((item, i) => (
                                        <motion.div
                                            key={item.id}
                                            initial={{ opacity: 0, y: 15 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            transition={{ delay: i * 0.06 }}
                                            whileHover={{ x: 3 }}
                                            className="flex items-center justify-between gap-3 border-b border-white/[0.02] pb-3 last:border-0 last:pb-0"
                                        >
                                            <div className="flex items-start gap-3 flex-1 min-w-0">
                                                <motion.div
                                                    className="w-3 h-3 mt-2 rounded-full bg-emerald-400 shadow-emerald-400/50 shrink-0"
                                                    animate={{ scale: [1, 1.6, 1] }}
                                                    transition={{ duration: 2, repeat: Infinity, delay: i * 0.3 }}
                                                />
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-base font-semibold text-slate-200">
                                                        <span className="text-teal-200 font-bold">{item.action} – {item.doc.title}</span>
                                                    </p>
                                                    <p className="text-xs font-mono font-medium text-teal-400/50 mt-1 flex items-center gap-1.5">
                                                        <Clock className="w-3 h-3" /> {item.time}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="shrink-0 text-right">
                                                <Badge
                                                    variant="outline"
                                                    className="border-teal-500/30 text-teal-300 font-bold text-xs bg-teal-950/60 px-2 py-0.5"
                                                >
                                                    {item.doc.uploadedBy}
                                                </Badge>
                                            </div>
                                        </motion.div>
                                    ))
                                )}
                            </div>
                        </Card>
                    </ScrollReveal>

                    {/* Pending Approvals */}
                    <ScrollReveal delay={0.1}>
                        <Card className="p-6 bg-[#0b1626]/90 backdrop-blur-xl border border-teal-500/20 shadow-2xl h-full min-h-[420px] group hover:border-teal-400/40 transition-all duration-700 flex flex-col">
                            <h2 className="text-2xl font-extrabold mb-4 shrink-0 bg-gradient-to-r from-teal-300 to-cyan-200 bg-clip-text text-transparent">Pending Approvals ({pending.length})</h2>
                            <div className="flex-1 space-y-3 overflow-y-auto custom-scrollbar pr-1">
                                {pending.length === 0 ? (
                                    <p className="text-slate-500 text-center py-12 text-lg font-medium">No pending approvals.</p>
                                ) : (
                                    pending.map((p, i) => (
                                        <motion.div
                                            key={p.employee_id}
                                            initial={{ opacity: 0, x: -20 }}
                                            animate={{ opacity: 1, x: 0 }}
                                            transition={{ delay: i * 0.05 }}
                                            whileHover={{ scale: 1.01, x: 3 }}
                                            className="flex items-center justify-between p-3 bg-slate-900/60 rounded-xl border border-white/[0.05]"
                                        >
                                            <div className="min-w-0">
                                                <div className="font-bold text-white text-base">{p.name}</div>
                                                <div className="text-sm text-slate-400">{p.email} · {p.phone}</div>
                                                <div className="flex gap-2 mt-1.5">
                                                    <Badge className="bg-teal-500/20 text-teal-300 border-teal-500/40 text-xs">{p.employee_id}</Badge>
                                                    <span className="text-xs text-slate-400">
                                                        {formatDistanceToNow(new Date(p.requested_at), { addSuffix: true })}
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="flex gap-2 shrink-0 ml-4">
                                                <Button size="sm" onClick={() => handleApprove(p.employee_id)} className="bg-teal-600 hover:bg-teal-500 text-white font-bold">Approve</Button>
                                                <Button size="sm" variant="outline" className="text-red-400 border-red-400/30 hover:bg-red-500/10" onClick={() => handleReject(p.employee_id)}>Reject</Button>
                                            </div>
                                        </motion.div>
                                    ))
                                )}
                            </div>
                        </Card>
                    </ScrollReveal>
                </div>

                {/* Custom scrollbar */}
                <style>{`
  .custom-scrollbar::-webkit-scrollbar { width: 4px; }
  .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
  .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(20,200,200,0.2); border-radius: 4px; }
  
  .custom-scrollbar-admin::-webkit-scrollbar { width: 6px; }
  .custom-scrollbar-admin::-webkit-scrollbar-track { background: rgba(15, 23, 42, 0.8); border-radius: 4px; }
  .custom-scrollbar-admin::-webkit-scrollbar-thumb { background: linear-gradient(to bottom, #2dd4bf, #0e7490); border-radius: 4px; }
  .custom-scrollbar-admin::-webkit-scrollbar-thumb:hover { background: linear-gradient(to bottom, #5eead4, #0ea5e9); }
`}</style>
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