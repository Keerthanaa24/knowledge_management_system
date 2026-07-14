import { Bell } from "lucide-react";

export function AppHeader() {
  return (
    <header className="h-16 bg-[#0a0a16]/80 backdrop-blur-xl border-b border-teal-500/15 sticky top-0 z-10 flex items-center justify-end gap-4 px-6">
      <button className="p-2 rounded-lg hover:bg-teal-500/10 text-teal-300/50 hover:text-teal-300 relative transition-colors">
        <Bell className="w-5 h-5" />
        <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-teal-400 animate-pulse" />
      </button>
    </header>
  );
}