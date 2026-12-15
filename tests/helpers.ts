/** Simulates the browser: beforeinput (cancelable), the default edit, then input. */
export function typeInto(el: HTMLInputElement, text: string): void {
    el.focus();
    for (const ch of text) edit(el, 'insertText', ch);
}

export function backspace(el: HTMLInputElement, times = 1): void {
    el.focus();
    for (let i = 0; i < times; i++) edit(el, 'deleteContentBackward', null);
}

export function caret(el: HTMLInputElement, pos: number): void {
    el.focus();
    el.setSelectionRange(pos, pos);
}

export function paste(el: HTMLInputElement, text: string): void {
    el.focus();
    edit(el, 'insertFromPaste', text);
}

function edit(el: HTMLInputElement, inputType: string, data: string | null): void {
    const before = new InputEvent('beforeinput', { inputType, data, cancelable: true, bubbles: true });
    if (!el.dispatchEvent(before)) return;
    const s = el.selectionStart ?? el.value.length;
    const e = el.selectionEnd ?? s;
    let v = el.value;
    let pos = s;
    if (inputType === 'deleteContentBackward') {
        if (s === e && s > 0) {
            v = v.slice(0, s - 1) + v.slice(e);
            pos = s - 1;
        } else v = v.slice(0, s) + v.slice(e);
    } else {
        v = v.slice(0, s) + (data ?? '') + v.slice(e);
        pos = s + (data ?? '').length;
    }
    el.value = v;
    el.setSelectionRange(pos, pos);
    el.dispatchEvent(new InputEvent('input', { inputType, data, bubbles: true }));
}
