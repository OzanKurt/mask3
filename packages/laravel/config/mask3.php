<?php

return [
    'assets' => [
        // URL prefix the package serves its JS and CSS from (no CDN). Set to null to publish the
        // files instead (php artisan vendor:publish --tag=mask3-assets) and point "url" at them.
        'route' => 'vendor/mask3',
        // Full base URL of the assets, e.g. asset('vendor/mask3'); overrides "route".
        'url' => null,
    ],

    // Attributes every <x-mask3::input> gets unless the tag sets them, e.g. ['class' => 'form-control'].
    'defaults' => [],
];
