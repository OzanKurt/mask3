/**
 * Vue 3 adapter: a `v-mask3` directive and a `<Mask3Input>` component with v-model.
 *
 *   app.use(mask3Plugin)
 *   <input v-mask3="'iban'" name="iban">
 *   <Mask3Input v-model="price" :mask="{ mask: 'currency', currency: 'TRY' }" unmasked />
 */
import { defineComponent, h, onBeforeUnmount, onMounted, ref, watch, type App, type Directive, type PropType } from 'vue';
import { Mask3, normalizeOptions } from '../core/Mask3';
import type { CheckResult, Mask3Options, MaskInput } from '../types';

type El = HTMLInputElement & { _mask3Key?: string };
const keyOf = (v: unknown): string => JSON.stringify(v, (_k, x: unknown) => (typeof x === 'function' || x instanceof RegExp ? String(x) : x));

export const vMask3: Directive<El, Mask3Options | MaskInput> = {
    mounted(el, { value }) {
        el._mask3Key = keyOf(value);
        new Mask3(el, normalizeOptions(value));
    },
    updated(el, { value }) {
        const key = keyOf(value);
        if (key === el._mask3Key) return;
        el._mask3Key = key;
        Mask3.get(el)?.update(normalizeOptions(value));
    },
    unmounted(el) {
        Mask3.get(el)?.destroy();
    },
};

export const Mask3Input = defineComponent({
    name: 'Mask3Input',
    inheritAttrs: false,
    props: {
        mask: { type: [String, Object, Array] as PropType<MaskInput>, required: true },
        options: { type: Object as PropType<Omit<Mask3Options, 'mask'>>, default: () => ({}) },
        modelValue: { type: String, default: undefined },
        /** v-model carries the stored value (digits, ISO date, "1234.5") instead of the text. */
        unmasked: { type: Boolean, default: false },
    },
    emits: ['update:modelValue', 'accept', 'complete'],
    setup(props, { emit, attrs, expose }) {
        const el = ref<HTMLInputElement | null>(null);
        let m: Mask3 | null = null;
        const read = (): string => (m ? (props.unmasked ? m.unmaskedValue : m.value) : '');
        const write = (v: string | undefined): void => {
            if (!m || v === undefined || v === read()) return;
            if (props.unmasked) m.unmaskedValue = v;
            else m.value = v;
        };
        onMounted(() => {
            m = new Mask3(el.value!, { ...props.options, mask: props.mask });
            write(props.modelValue);
            m.on('accept', () => {
                emit('update:modelValue', read());
                emit('accept', m!.state as CheckResult);
            });
            m.on('complete', () => emit('complete', m!.state as CheckResult));
        });
        watch(() => props.modelValue, write);
        watch(
            () => keyOf([props.mask, props.options]),
            () => m?.update({ ...props.options, mask: props.mask }),
        );
        onBeforeUnmount(() => m?.destroy());
        expose({ instance: () => m });
        return () => h('input', { ...attrs, ref: el });
    },
});

export const mask3Plugin = {
    install(app: App): void {
        app.directive('mask3', vMask3);
        app.component('Mask3Input', Mask3Input);
    },
};

export default mask3Plugin;
