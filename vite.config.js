import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' para que el build funcione abierto desde cualquier carpeta o servidor
export default defineConfig({
  base: './',
  plugins: [react()],
});
