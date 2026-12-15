/**
 * Angular standalone directive with ControlValueAccessor and Validator.
 *
 *   <input [formControl]="iban" mask3="iban">
 *   <input [formControl]="price" [mask3]="{ mask: 'currency', currency: 'TRY' }" [mask3Unmasked]="true">
 *
 * The control value is the masked text, or the stored value with [mask3Unmasked]="true".
 * The validator reports `{ mask3: { error, message } }` for non-empty invalid values.
 */
import { Directive, ElementRef, forwardRef, Input, NgZone, OnChanges, OnDestroy, OnInit } from '@angular/core';
import { NG_VALIDATORS, NG_VALUE_ACCESSOR } from '@angular/forms';
import type { AbstractControl, ControlValueAccessor, ValidationErrors, Validator } from '@angular/forms';
import { Mask3, normalizeOptions } from '../../core/Mask3';
import type { Mask3Options, MaskInput } from '../../types';

@Directive({
    selector: 'input[mask3], textarea[mask3]',
    standalone: true,
    exportAs: 'mask3',
    providers: [
        { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => Mask3Directive), multi: true },
        { provide: NG_VALIDATORS, useExisting: forwardRef(() => Mask3Directive), multi: true },
    ],
})
export class Mask3Directive implements OnInit, OnChanges, OnDestroy, ControlValueAccessor, Validator {
    @Input() mask3: Mask3Options | MaskInput = '';
    @Input() mask3Unmasked = false;

    instance: Mask3 | null = null;
    private pending: string | null = null;
    private onChange: (v: string) => void = () => {};
    private onTouched: () => void = () => {};
    private onValidatorChange: () => void = () => {};

    constructor(
        private el: ElementRef<HTMLInputElement>,
        private zone: NgZone,
    ) {}

    ngOnInit(): void {
        if (typeof document === 'undefined') return;
        const m = this.zone.runOutsideAngular(() => new Mask3(this.el.nativeElement, normalizeOptions(this.mask3)));
        this.instance = m;
        if (this.pending !== null) this.writeValue(this.pending);
        m.on('accept', ({ value, unmasked }) => this.zone.run(() => this.onChange(this.mask3Unmasked ? unmasked : value)));
        this.el.nativeElement.addEventListener('blur', () => this.zone.run(() => this.onTouched()));
    }

    ngOnChanges(): void {
        if (this.instance) {
            this.instance.update(normalizeOptions(this.mask3));
            this.onValidatorChange();
        }
    }

    ngOnDestroy(): void {
        this.instance?.destroy();
        this.instance = null;
    }

    writeValue(value: string | null): void {
        const v = value ?? '';
        const m = this.instance;
        if (!m) this.pending = v;
        else if (this.mask3Unmasked ? v !== m.unmaskedValue : v !== m.value) {
            if (this.mask3Unmasked) m.unmaskedValue = v;
            else m.value = v;
        }
    }

    registerOnChange(fn: (v: string) => void): void {
        this.onChange = fn;
    }

    registerOnTouched(fn: () => void): void {
        this.onTouched = fn;
    }

    setDisabledState(disabled: boolean): void {
        this.el.nativeElement.disabled = disabled;
    }

    validate(_control: AbstractControl): ValidationErrors | null {
        const m = this.instance;
        if (!m || m.isValid()) return null;
        return { mask3: { error: m.error, message: m.message } };
    }

    registerOnValidatorChange(fn: () => void): void {
        this.onValidatorChange = fn;
    }
}
