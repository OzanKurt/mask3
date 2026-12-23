import { defineConfig } from 'tsup';

const shared = { target: 'es2021', sourcemap: true, minify: true } as const;

export default defineConfig([
    {
        ...shared,
        entry: {
            index: 'src/index.ts',
            form: 'src/form.ts',
            card: 'src/card.ts',
            select3: 'src/select3.ts',
            tel3: 'src/tel3.ts',
            auto: 'src/auto.ts',
            'frameworks/react': 'src/frameworks/react.tsx',
            'frameworks/vue': 'src/frameworks/vue.ts',
            'frameworks/alpine': 'src/frameworks/alpine.ts',
            'frameworks/svelte': 'src/frameworks/svelte.ts',
            'frameworks/jquery': 'src/frameworks/jquery.ts',
        },
        format: ['esm'],
        dts: true,
        splitting: true,
        clean: true,
        external: ['react', 'react/jsx-runtime', 'vue'],
        esbuildOptions(o) {
            o.chunkNames = 'chunks/[name]-[hash]';
        },
    },
    {
        ...shared,
        entry: { mask3: 'src/global.ts' },
        format: ['iife'],
        globalName: 'Mask3',
        footer: { js: 'Mask3=Mask3.default;' },
    },
]);
