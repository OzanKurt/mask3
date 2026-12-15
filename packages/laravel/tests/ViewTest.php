<?php

use Illuminate\Support\Facades\Blade;

it('renders a masked input with data attributes', function () {
    $html = Blade::render('<x-mask3::input name="iban" mask="iban" class="form-control" />');
    expect($html)->toContain('data-mask="iban"')->toContain('name="iban"')->toContain('class="form-control"');
});

it('posts the stored value through a hidden input that carries wire:model', function () {
    $html = Blade::render('<x-mask3::input name="price" :mask="[\'mask\' => \'currency\', \'currency\' => \'TRY\']" value="1234.5" unmasked wire:model="price" />');
    expect($html)
        ->toContain('data-mask="{&quot;mask&quot;:&quot;currency&quot;,&quot;currency&quot;:&quot;TRY&quot;}"')
        ->toContain('data-mask-unmasked-value="1234.5"')
        ->toContain('data-mask-hidden-name="price"')
        ->toContain('<input type="hidden" name="price" value="1234.5" wire:model="price">');
    expect(substr_count($html, 'wire:model'))->toBe(1);
});

it('restores old input', function () {
    session()->flashInput(['rows' => [['iban' => 'TR33 0006']]]);
    $this->app['request']->setLaravelSession(app('session.store'));
    $html = Blade::render('<x-mask3::input name="rows[0][iban]" mask="iban" />');
    expect($html)->toContain('value="TR33 0006"');
});

it('prints the asset tags and serves the files without a CDN', function () {
    $html = Blade::render('@mask3Scripts');
    expect($html)->toContain('/vendor/mask3/mask3.css?v=')->toContain('/vendor/mask3/mask3.global.js?v=');
    $this->get('/vendor/mask3/mask3.global.js')->assertOk()->assertHeader('Content-Type', 'application/javascript; charset=utf-8');
    $this->get('/vendor/mask3/../composer.json')->assertNotFound();
});

it('escapes old input so it cannot break out of the attribute', function () {
    session()->flashInput(['iban' => '"><script>alert(1)</script>', 'p' => '"onfocus="x']);
    $this->app['request']->setLaravelSession(app('session.store'));
    $html = Blade::render('<x-mask3::input name="iban" mask="iban" /><x-mask3::input name="p" mask="999" unmasked />');
    expect($html)->not->toContain('<script>')->not->toContain('"onfocus')->toContain('value="&quot;&gt;&lt;script&gt;');
});
