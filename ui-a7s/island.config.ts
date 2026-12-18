import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({publicDir:false,define:{"process.env.NODE_ENV":JSON.stringify("production")},plugins:[react()],build:{outDir:'dist/island',lib:{entry:'src/library-island.tsx',formats:['es'],fileName:()=> 'library-island.mjs'}}})
