import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { TanStackRouterVite } from "@tanstack/router-plugin/vite";
import tailwindcss from "@tailwindcss/vite";   // ← new import
import path from "path";

export default defineConfig({
  plugins: [
    tailwindcss(),              // ← must be first
    TanStackRouterVite(),
    react(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "react-hook-form",
      "@hookform/resolvers",
      "zod",
      "framer-motion",
      "lucide-react",
      "sonner",
      "@radix-ui/react-select",
      "@radix-ui/react-dialog",
      "@radix-ui/react-popover",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-hover-card",
      "cmdk",
      "date-fns",
      "react-pdf",
    ],
  },
});