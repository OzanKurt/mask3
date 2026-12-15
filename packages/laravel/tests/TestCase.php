<?php

namespace OzanKurt\Mask3\Tests;

use Orchestra\Testbench\TestCase as Orchestra;
use OzanKurt\Mask3\Mask3ServiceProvider;

abstract class TestCase extends Orchestra
{
    protected function getPackageProviders($app): array
    {
        return [Mask3ServiceProvider::class];
    }
}
