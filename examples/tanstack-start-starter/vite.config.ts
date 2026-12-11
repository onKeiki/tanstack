import { keikiStartVite } from '@onkeiki/tanstack/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({ plugins: [keikiStartVite({ auth: 'src/keiki-auth.ts' }), tanstackStart(), react()] })
