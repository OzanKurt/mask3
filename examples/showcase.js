document.documentElement.dataset.scheme = new URLSearchParams(location.search).get('scheme') ?? 'light';

const masks = {
    phone: { mask: '(999) 999 99 99', showMask: 'always' },
    amount: { mask: 'currency', currency: 'TRY', locale: 'tr' },
    iban: 'iban',
    card: 'card',
    tckn: 'tckn',
    date: { mask: 'date', format: 'DD.MM.YYYY', min: '2027-01-01' },
};

for (const [id, options] of Object.entries(masks)) {
    const input = document.getElementById(id);
    const output = document.querySelector(`output[for="${id}"]`);
    const mask = Mask3.Mask3.get(input) ?? Mask3.createMask3(input, options);
    const show = () => {
        const { brand, country } = mask.meta;
        output.textContent = [
            `unmaskedValue: "${mask.unmaskedValue}"`,
            brand && `brand: ${brand}`,
            country && `country: ${country}`,
            mask.isComplete() && mask.isValid() && 'valid',
        ].filter(Boolean).join(' · ');
    };
    mask.on('accept', show);
    show();
}

document.querySelectorAll('form').forEach((form) => Mask3.validateForm(form));

document.fonts.ready.then(() => {
    document.body.dataset.ready = 'true';
});
