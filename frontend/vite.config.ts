import tw from "@tailwindcss/vite";export default {plugins:[tw()],esbuild:{jsx:"automatic"},server:{proxy:{"/api":"http://localhost:8000"}}};
