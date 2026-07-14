import { Link, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard,
  FileText,
  Archive,
  Bot,
  LogOut,
  User as UserIcon,
  ChevronsLeft,
  ChevronsRight,
  Shield,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { NordiaLogo } from "@/components/NordiaLogo";

export function AppSidebar() {
  const { user, logout } = useAuth();
  const path = useRouterState({ select: (r) => r.location.pathname });
  const [collapsed, setCollapsed] = useState(false);

  const items = [
    ...(user?.role !== "Admin"
      ? [{ to: "/dashboard", icon: LayoutDashboard, label: "Dashboard" }]
      : []),
    { to: "/clients", icon: FileText, label: "Documents" },
    ...(user?.role === "Admin"
      ? [
        { to: "/admin", icon: Shield, label: "Admin" },
        { to: "/archived", icon: Archive, label: "Archived" },
      ]
      : []),
    { to: "/chatbot", icon: Bot, label: "Chatbot" },
  ];

  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 76 : 264 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="sticky top-0 h-screen bg-[#0a0a16] border-r border-teal-500/15 flex flex-col z-20 relative overflow-hidden"
    >
      {/* Ambient pulsing background glow */}
      <motion.div
        className="absolute inset-0 bg-gradient-to-b from-teal-500/5 via-transparent to-cyan-500/5 pointer-events-none"
        animate={{ opacity: [0.2, 0.6, 0.2] }}
        transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* Floating light particles */}
      {Array.from({ length: 20 }).map((_, i) => (
        <motion.div
          key={i}
          className="absolute rounded-full"
          style={{
            width: `${4 + Math.random() * 8}px`,        // bigger soft balls
            height: `${4 + Math.random() * 8}px`,
            left: `${Math.random() * 100}%`,
            top: `${Math.random() * 100}%`,
            background: "radial-gradient(circle at 30% 30%, rgba(20,220,220,0.9) 0%, rgba(20,200,200,0.6) 40%, rgba(20,150,150,0) 70%)",
            boxShadow: "0 0 12px rgba(20, 200, 200, 0.5)",
          }}
          animate={{
            y: [0, -50, 0],
            opacity: [0, 1, 0.7, 0],
          }}
          transition={{
            duration: 5 + Math.random() * 7,
            repeat: Infinity,
            delay: Math.random() * 4,
          }}
        />
      ))}
      {/* ---- LOGO – PERMANENT, ANIMATED, BIGGER ---- */}
      <div className="p-4 flex items-center gap-3 h-16 border-b border-teal-500/15 relative">
        <motion.div
          animate={{ scale: [1, 1.03, 1] }}    // gentle breathing animation
          transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
          className="flex items-center"
        >
          <NordiaLogo
            src="https://www.nordia.in/assets/img/nordia/nordia-logo%20(2).png"
            className="w-auto h-100"   // BIGGER and always visible
          />
        </motion.div>

        {/* Glow behind the logo */}
        <div className="absolute left-4 top-1/2 -translate-y-1/2 w-20 h-20 bg-teal-400/20 blur-2xl rounded-full -z-10" />

        {!collapsed && <div className="flex-1 min-w-0" />}
        <motion.button
          whileHover={{ scale: 1.15, rotate: 180 }}
          whileTap={{ scale: 0.9 }}
          onClick={() => setCollapsed((c) => !c)}
          className="ml-auto p-1 rounded hover:bg-teal-500/10 text-teal-300/50 hover:text-teal-300 transition-colors"
        >
          {collapsed ? <ChevronsRight className="w-4 h-4" /> : <ChevronsLeft className="w-4 h-4" />}
        </motion.button>
      </div>

      {/* ---- NAVIGATION CARDS WITH ANIMATIONS ---- */}
      <nav className="flex-1 py-4 px-2 space-y-5 pt-10 overflow-y-auto">
        {items.map((item, index) => {
          const active = path === item.to || (item.to !== "/dashboard" && path.startsWith(item.to));
          return (
            <motion.div
              key={item.to}
              initial={{ opacity: 0, x: -20, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              transition={{ delay: index * 0.06, type: "spring", stiffness: 200 }}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
            >
              <Link
                to={item.to}
                className={`flex items-center gap-3 px-5 py-6 rounded-lg text-lg font-medium transition-colors duration-300 group relative overflow-hidden ${active
                  ? "text-teal-200"
                  : "text-teal-100/50 hover:text-teal-200"
                  }`}
              >
                {/* Active background glow */}
                {active && (
                  <motion.div
                    layoutId="activeBg"
                    className="absolute inset-0 bg-teal-500/20 rounded-lg shadow-[0_0_15px_rgba(20,200,200,0.3)]"
                    transition={{ type: "spring", stiffness: 300, damping: 25 }}
                  />
                )}

                {/* Hover border glow */}
                <motion.div
                  className="absolute inset-0 rounded-lg border border-teal-400/0 group-hover:border-teal-400/30 transition-colors duration-500"
                />

                {/* Icon – scales & rotates on hover */}
                <motion.div
                  whileHover={{ scale: 1.3, rotate: 8 }}
                  className="relative z-10 text-teal-400 group-hover:text-teal-200 transition-colors duration-300"
                >
                  <item.icon className="w-5 h-5 shrink-0" />
                </motion.div>

                {!collapsed && (
                  <motion.span
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="relative z-10"
                  >
                    {item.label}
                  </motion.span>
                )}

                {/* Active dot */}
                {active && !collapsed && (
                  <motion.div
                    layoutId="activeDot"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-teal-400 shadow-lg shadow-teal-400/60"
                    transition={{ type: "spring", stiffness: 400, damping: 20 }}
                  />
                )}
              </Link>
            </motion.div>
          );
        })}
      </nav>

      <Separator className="bg-teal-500/10" />

      {/* ---- USER PROFILE POPOVER ---- */}
      <Popover>
        <PopoverTrigger asChild>
          <motion.button
            whileHover={{ backgroundColor: "rgba(20, 200, 200, 0.1)" }}
            className="p-3 flex items-center gap-3 transition-colors w-full relative"
            onMouseEnter={(e) => {
              const btn = e.currentTarget;
              btn.dispatchEvent(new Event("click", { bubbles: true }));
            }}
          >
            <Avatar className="w-9 h-9 ring-2 ring-teal-500/30 relative z-10">
              <AvatarFallback className="bg-teal-500/20 text-teal-300 text-xs font-semibold">
                {user?.id?.slice(0, 2) || "NR"}
              </AvatarFallback>
            </Avatar>
            {!collapsed && (
              <div className="flex-1 min-w-0 text-left relative z-10">
                <div className="text-sm font-semibold truncate text-teal-100">
                  {user?.id || "NR201"}
                </div>

              </div>
            )}
          </motion.button>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align="start"
          sideOffset={8}
          className="w-64 p-0 overflow-hidden border-teal-500/20 bg-[#0f0f1f] backdrop-blur-xl"
          onMouseLeave={(e) => {
            const content = e.currentTarget;
            const btn = document.querySelector("[data-sidebar-trigger]");
            if (btn) btn.dispatchEvent(new Event("click", { bubbles: true }));
          }}
        >
          <AnimatePresence>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
            >
              <div className="bg-gradient-to-br from-teal-600 to-cyan-500 p-4 text-white">
                <div className="flex items-center gap-3">
                  <Avatar className="w-12 h-12 ring-2 ring-white/40">
                    <AvatarFallback className="bg-white/20 text-white font-semibold">
                      {user?.id?.slice(0, 2)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <div className="font-semibold">{user?.name}</div>
                    <div className="text-xs opacity-90">{user?.email}</div>
                  </div>
                </div>
              </div>
              <div className="p-3 space-y-2 text-sm text-teal-100">


                <Row label="Phone" value={user?.phone || "—"} />
              </div>
              <Separator className="bg-teal-500/10" />
              <div className="p-2 grid gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="justify-start text-teal-200 hover:text-teal-100 hover:bg-teal-500/10"
                  asChild
                >
                  <Link to="/profile">
                    <UserIcon className="w-4 h-4 mr-2" />Profile
                  </Link>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="justify-start text-red-400 hover:text-red-300 hover:bg-red-500/10"
                  onClick={logout}
                >
                  <LogOut className="w-4 h-4 mr-2" />Logout
                </Button>
              </div>
            </motion.div>
          </AnimatePresence>
        </PopoverContent>
      </Popover>
    </motion.aside>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-teal-200/50">{label}</span>
      <span className="font-medium text-teal-100 text-right">{value}</span>
    </div>
  );
}