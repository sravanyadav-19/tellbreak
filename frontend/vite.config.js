import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // Explicitly load Vite env files for config-time values; VITE_ variables are public.
  const env = loadEnv(mode, process.cwd(), '');
  const backend = env.VITE_DEV_BACKEND_URL || 'http://127.0.0.1:3000';
  return {
    plugins: [react()],
    server: {
      host: '0.0.0.0',
      port: 5173,
      strictPort: true,
      allowedHosts: true,
      proxy: { '/api': { target: backend }, '/health': { target: backend }, '/socket.io': { target: backend, ws: true } }
    }
  };
});
