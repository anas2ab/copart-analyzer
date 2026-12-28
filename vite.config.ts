import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// "npm run dev" also starts the Worker on this port. Once deployed, the Worker serves the page itself.
export default defineConfig({ plugins: [react()], server: { proxy: { "/api": "http://127.0.0.1:8787" } } });
