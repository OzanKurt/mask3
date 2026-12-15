<?php

namespace OzanKurt\Mask3;

use Illuminate\Contracts\Validation\Factory;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Blade;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;
use OzanKurt\Mask3\Http\AssetController;
use OzanKurt\Mask3\Rules\Card;
use OzanKurt\Mask3\Rules\Iban;
use OzanKurt\Mask3\Rules\Ean13;
use OzanKurt\Mask3\Rules\Imei;
use OzanKurt\Mask3\Rules\Isbn;
use OzanKurt\Mask3\Rules\PlateTr;
use OzanKurt\Mask3\Rules\PostalTr;
use OzanKurt\Mask3\Rules\Swift;
use OzanKurt\Mask3\Rules\Tckn;
use OzanKurt\Mask3\Rules\Vkn;

class Mask3ServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../config/mask3.php', 'mask3');
    }

    public function boot(): void
    {
        $this->loadViewsFrom(__DIR__.'/../resources/views', 'mask3');
        $this->loadTranslationsFrom(__DIR__.'/../lang', 'mask3');
        Blade::componentNamespace('OzanKurt\\Mask3\\View\\Components', 'mask3');

        // A route prefix of "/" would turn this into a catch-all, so it needs a real segment.
        if (($route = trim((string) config('mask3.assets.route'), '/')) !== '') {
            Route::get($route.'/{path}', AssetController::class)->where('path', '.*')->name('mask3.asset');
        }
        Blade::directive('mask3Scripts', fn () => '<?php echo \\OzanKurt\\Mask3\\Mask3ServiceProvider::scripts(); ?>');

        $this->callAfterResolving('validator', fn (Factory $factory) => $this->registerRules($factory));

        if ($this->app->runningInConsole()) {
            $this->publishes([__DIR__.'/../config/mask3.php' => $this->app->configPath('mask3.php')], 'mask3-config');
            $this->publishes([__DIR__.'/../lang' => $this->app->langPath('vendor/mask3')], 'mask3-lang');
            $this->publishes([__DIR__.'/../resources/views' => $this->app->resourcePath('views/vendor/mask3')], 'mask3-views');
            $this->publishes([__DIR__.'/../resources/dist' => $this->app->publicPath('vendor/mask3')], 'mask3-assets');
        }
    }

    /** String rules: tckn, vkn, iban, iban:TR,DE, card, card:visa,troy, plate_tr, isbn, ean13, imei, postal_tr, swift. Patterns need the Mask rule object. */
    protected function registerRules(Factory $factory): void
    {
        $rules = [
            'tckn' => fn () => new Tckn(),
            'vkn' => fn () => new Vkn(),
            'iban' => fn (array $p) => Iban::make()->countries(...$p),
            'card' => fn (array $p) => Card::make()->brands(...$p),
            'plate_tr' => fn () => new PlateTr(),
            'isbn' => fn () => new Isbn(),
            'ean13' => fn () => new Ean13(),
            'imei' => fn () => new Imei(),
            'postal_tr' => fn () => new PostalTr(),
            'swift' => fn () => new Swift(),
        ];
        foreach ($rules as $name => $make) {
            $factory->extend($name, fn (string $attribute, mixed $value, array $parameters) => $make($parameters)->messageKey($value) === null);
            // Apps can override the message in lang/*/validation.php; otherwise use the rule's own (iban vs iban_country).
            $factory->replacer($name, function (string $message, string $attribute, string $rule, array $parameters, $validator) use ($make, $name) {
                if ($message !== 'validation.'.$name) {
                    return $message;
                }
                $key = $make($parameters)->messageKey(Arr::get($validator->getData(), $attribute)) ?? $name;

                return trans('mask3::validation.'.$key, [
                    'attribute' => $validator->getDisplayableAttribute($attribute),
                    'countries' => implode(', ', array_map('strtoupper', $parameters)),
                    'brands' => implode(', ', $parameters),
                ]);
            });
        }
    }

    /** Stylesheet and script tags for the bundled assets; the file's mtime busts caches after upgrades. */
    public static function scripts(): string
    {
        $base = config('mask3.assets.url') ?: (trim((string) config('mask3.assets.route'), '/') !== '' ? url(trim((string) config('mask3.assets.route'), '/')) : null);
        if (! $base) {
            return '<!-- mask3: set mask3.assets.route or mask3.assets.url -->';
        }
        $url = static function (string $file) use ($base): string {
            $v = @filemtime(__DIR__.'/../resources/dist/'.$file) ?: '0';

            return e(rtrim($base, '/').'/'.$file.'?v='.$v);
        };

        return '<link rel="stylesheet" href="'.$url('mask3.css').'"><script src="'.$url('mask3.global.js').'" defer></script>';
    }
}
