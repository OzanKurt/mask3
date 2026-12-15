<?php

use Illuminate\Support\Facades\Validator;
use OzanKurt\Mask3\Checksums;
use OzanKurt\Mask3\Mask3;
use OzanKurt\Mask3\Pattern;
use OzanKurt\Mask3\Rules\Card;
use OzanKurt\Mask3\Rules\Iban;
use OzanKurt\Mask3\Rules\Mask;
use OzanKurt\Mask3\Rules\Tckn;

it('checks the same checksums as the JavaScript presets', function () {
    expect(Checksums::tckn('10000000146'))->toBeTrue()
        ->and(Checksums::tckn('10000000147'))->toBeFalse()
        ->and(Checksums::vkn('1234567890'))->toBeTrue()
        ->and(Checksums::vkn('1234567891'))->toBeFalse()
        ->and(Checksums::iban('TR33 0006 1005 1978 6457 8413 26'))->toBeTrue()
        ->and(Checksums::iban('TR34 0006 1005 1978 6457 8413 26'))->toBeFalse()
        ->and(Checksums::luhn('4111111111111111'))->toBeTrue()
        ->and(Checksums::cardBrand('9792 0000'))->toBe('troy')
        ->and(Checksums::plateTr('34 ABC 123'))->toBeTrue()
        ->and(Checksums::plateTr('82 A 1234'))->toBeFalse();
});

it('validates with rule objects and string rules', function () {
    $v = Validator::make(
        ['tc' => '10000000147', 'iban' => 'DE89 3704 0044 0532 0130 00', 'card' => '4111 1111 1111 1111', 'plate' => '34 abc 123', 'vkn' => '1234567890'],
        ['tc' => [new Tckn()], 'iban' => 'iban:tr', 'card' => ['required', Card::make()->brands('mastercard')], 'plate' => 'plate_tr', 'vkn' => 'vkn'],
    );
    expect($v->errors()->toArray())->toBe([
        'tc' => ['The tc is not a valid Turkish identity number.'],
        'iban' => ['The iban must be an IBAN from TR.'],
        'card' => ['The card must be a mastercard card.'],
    ]);
});

it('uses the Turkish messages', function () {
    app()->setLocale('tr');
    $v = Validator::make(['iban' => 'TR34 0006 1005 1978 6457 8413 26'], ['iban' => [Iban::make()]], [], ['iban' => 'IBAN']);
    expect($v->errors()->first('iban'))->toBe('IBAN geçerli bir IBAN değil.');
});

it('lets empty values through for required to handle', function () {
    expect(Validator::make(['tc' => ''], ['tc' => 'nullable|tckn'])->passes())->toBeTrue();
});

it('matches mask3 patterns on the server', function () {
    expect((new Pattern('(999) 999 99 99'))->matches('(532) 123 45 67'))->toBeTrue()
        ->and((new Pattern('(999) 999 99 99'))->matches('532 123 45 67'))->toBeFalse()
        ->and((new Pattern('9999[-999]'))->matches('1234'))->toBeTrue()
        ->and((new Pattern('(aa-99|99-aa)'))->matches('12-ab'))->toBeTrue()
        ->and((new Pattern('9{1,3}.9{1,3}'))->matches('192.1'))->toBeTrue()
        ->and(fn () => new Pattern('{il}') && (new Pattern('{il}'))->regex())->toThrow(InvalidArgumentException::class);
    $v = Validator::make(['p' => '12-3'], ['p' => [new Mask('99-99')]]);
    expect($v->errors()->first('p'))->toBe('The p must look like 99-99.');
});

it('unmasks like the browser does', function () {
    expect(Mask3::unmask('tr33 0006 1005', 'iban'))->toBe('TR3300061005')
        ->and(Mask3::unmask('4111 1111 1111 1111', 'card'))->toBe('4111111111111111')
        ->and(Mask3::unmask('₺1.234,50', 'currency', ',', '.'))->toBe('1234.50')
        ->and(Mask3::unmask('-1,234.5', 'decimal'))->toBe('-1234.5')
        ->and(Mask3::unmask('(532) 123', '(999) 999'))->toBe('532123')
        ->and(Mask3::unmask('', 'decimal'))->toBe('');
});
