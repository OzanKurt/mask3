<?php

namespace OzanKurt\Mask3;

use InvalidArgumentException;

/**
 * mask3 pattern syntax as a PHP regex: 9 digit, a letter, A letter (stored uppercase), * letter or digit,
 * & letter or digit (uppercase), H hex, [..] optional, {n} / {n,m} repeat, (x|y) either, \ escape.
 * Parentheses without a | inside and without a {n} after are literal, as in "(999) 999".
 * Named blocks ({name}) need their JavaScript callbacks and are not supported here.
 */
final class Pattern
{
    private const SLOTS = [
        '9' => '\d',
        'a' => '\p{L}',
        'A' => '\p{L}',
        '*' => '[\p{L}\d]',
        '&' => '[\p{L}\d]',
        'H' => '[0-9A-Fa-f]',
    ];

    private string $src;

    private int $i = 0;

    /** @var array<int, true> */
    private array $literalParen = [];

    public function __construct(string $pattern)
    {
        $this->src = $pattern;
    }

    /** Full-match regex, case-insensitive for uppercase slots. */
    public function regex(): string
    {
        $this->i = 0;
        $this->literalParen = [];
        $body = $this->alt(null);
        if ($this->i < mb_strlen($this->src)) {
            $this->fail('unexpected '.$this->at($this->i));
        }

        return '/^'.$body.'$/u';
    }

    public function matches(string $value): bool
    {
        return (bool) preg_match($this->regex(), $value);
    }

    private function at(int $i): string
    {
        return mb_substr($this->src, $i, 1);
    }

    private function fail(string $what): never
    {
        throw new InvalidArgumentException("mask3: {$what} at position {$this->i} in \"{$this->src}\".");
    }

    private function alt(?string $close): string
    {
        $opts = [$this->seq($close)];
        while ($this->at($this->i) === '|') {
            $this->i++;
            $opts[] = $this->seq($close);
        }

        return count($opts) === 1 ? $opts[0] : '(?:'.implode('|', $opts).')';
    }

    private function seq(?string $close): string
    {
        $out = '';
        $len = mb_strlen($this->src);
        while ($this->i < $len && $this->at($this->i) !== '|' && ! ($this->at($this->i) === $close && ! isset($this->literalParen[$this->i]))) {
            $atom = $this->atom();
            if (preg_match('/^\{(\d+)(?:,(\d+))?\}/', mb_substr($this->src, $this->i), $q)) {
                $this->i += strlen($q[0]);
                $atom = '(?:'.$atom.')'.$q[0];
            }
            $out .= $atom;
        }

        return $out;
    }

    private function atom(): string
    {
        $c = $this->at($this->i++);
        if ($c === '\\') {
            if ($this->i >= mb_strlen($this->src)) {
                $this->fail('trailing backslash');
            }

            return preg_quote($this->at($this->i++), '/');
        }
        if ($c === '[') {
            $body = $this->alt(']');
            if ($this->at($this->i++) !== ']') {
                $this->fail('missing ]');
            }

            return '(?:'.$body.')?';
        }
        if ($c === '(') {
            $end = $this->matching($this->i - 1);
            $rest = $end >= 0 ? mb_substr($this->src, $end + 1) : '';
            if ($end < 0 || (! $this->hasBar(mb_substr($this->src, $this->i, $end - $this->i)) && ! preg_match('/^\{\d/', $rest))) {
                if ($end >= 0) {
                    $this->literalParen[$end] = true;
                }

                return '\(';
            }
            $body = $this->alt(')');
            if ($this->at($this->i++) !== ')') {
                $this->fail('missing )');
            }

            return '(?:'.$body.')';
        }
        if ($c === ')' && isset($this->literalParen[$this->i - 1])) {
            return '\)';
        }
        if ($c === '{') {
            $this->fail('named blocks are not supported on the server; use a dedicated rule (date_format, between)');
        }
        if ($c === ']' || $c === ')' || $c === '}') {
            $this->fail("unexpected {$c}");
        }

        return self::SLOTS[$c] ?? preg_quote($c, '/');
    }

    private function matching(int $open): int
    {
        $depth = 0;
        $len = mb_strlen($this->src);
        for ($j = $open; $j < $len; $j++) {
            $c = $this->at($j);
            if ($c === '\\') {
                $j++;
            } elseif ($c === '(') {
                $depth++;
            } elseif ($c === ')' && --$depth === 0) {
                return $j;
            }
        }

        return -1;
    }

    private function hasBar(string $body): bool
    {
        $depth = 0;
        $len = mb_strlen($body);
        for ($j = 0; $j < $len; $j++) {
            $c = mb_substr($body, $j, 1);
            if ($c === '\\') {
                $j++;
            } elseif ($c === '(' || $c === '[') {
                $depth++;
            } elseif ($c === ')' || $c === ']') {
                $depth--;
            } elseif ($c === '|' && $depth === 0) {
                return true;
            }
        }

        return false;
    }
}
