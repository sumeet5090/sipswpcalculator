<?php

declare(strict_types=1);

namespace Core\Http;

class Response
{
    private string $content;
    private int $statusCode;
    /** @var array<string, string> */
    private array $headers;
    /**
     * @var list<array{
     *     name: string,
     *     value: string,
     *     expires: int,
     *     path: string,
     *     domain: string,
     *     secure: bool,
     *     httponly: bool,
     *     samesite: 'Lax'|'Strict'|'None'
     * }>
     */
    private array $cookies = [];

    /**
     * @param array<string, string> $headers
     */
    public function __construct(string $content = '', int $statusCode = 200, array $headers = [])
    {
        $this->content = $content;
        $this->statusCode = $statusCode;
        $this->headers = $headers;
    }

    public function getStatusCode(): int
    {
        return $this->statusCode;
    }

    public function getContent(): string
    {
        return $this->content;
    }

    public function getBody(): string
    {
        return $this->content;
    }

    /**
     * @return array<string, string>
     */
    public function getHeaders(): array
    {
        return $this->headers;
    }

    public function getHeader(string $name, ?string $default = null): ?string
    {
        foreach ($this->headers as $headerName => $value) {
            if (strcasecmp($headerName, $name) === 0) {
                return (string) $value;
            }
        }
        return $default;
    }

    /**
     * Return a clone with an attached HTTP cookie.
     *
     * @param 'Lax'|'Strict'|'None' $sameSite
     */
    public function withCookie(
        string $name,
        string $value,
        int $expires = 0,
        string $path = '/',
        string $domain = '',
        bool $secure = false,
        bool $httpOnly = true,
        string $sameSite = 'Lax'
    ): self {
        $clone = clone $this;
        $clone->cookies[] = [
            'name' => $name,
            'value' => $value,
            'expires' => $expires,
            'path' => $path,
            'domain' => $domain,
            'secure' => $secure,
            'httponly' => $httpOnly,
            'samesite' => $sameSite,
        ];
        return $clone;
    }

    /**
     * Return a clone with an expired cookie to clear it on the client.
     *
     * @param 'Lax'|'Strict'|'None' $sameSite
     */
    public function withoutCookie(
        string $name,
        string $path = '/',
        string $domain = '',
        bool $secure = false,
        bool $httpOnly = true,
        string $sameSite = 'Lax'
    ): self {
        return $this->withCookie($name, '', time() - 42000, $path, $domain, $secure, $httpOnly, $sameSite);
    }

    /**
     * @return list<array{
     *     name: string,
     *     value: string,
     *     expires: int,
     *     path: string,
     *     domain: string,
     *     secure: bool,
     *     httponly: bool,
     *     samesite: 'Lax'|'Strict'|'None'
     * }>
     */
    public function getCookies(): array
    {
        return $this->cookies;
    }

    public function send(): void
    {
        http_response_code($this->statusCode);

        $hasContentType = false;
        foreach ($this->headers as $name => $value) {
            if (strcasecmp($name, 'Content-Type') === 0) {
                $hasContentType = true;
            }
            header(sprintf('%s: %s', $name, $value));
        }

        if (!$hasContentType && $this->statusCode !== 301 && $this->statusCode !== 302 && $this->statusCode !== 204) {
            header('Content-Type: text/plain; charset=utf-8');
        }

        foreach ($this->cookies as $cookie) {
            setcookie($cookie['name'], $cookie['value'], [
                'expires' => $cookie['expires'],
                'path' => $cookie['path'],
                'domain' => $cookie['domain'],
                'secure' => $cookie['secure'],
                'httponly' => $cookie['httponly'],
                'samesite' => $cookie['samesite'],
            ]);
        }

        echo $this->content;
    }

    /**
     * @param array<mixed> $data
     */
    public static function json(array $data, int $statusCode = 200): self
    {
        return new self(
            json_encode($data, JSON_THROW_ON_ERROR),
            $statusCode,
            ['Content-Type' => 'application/json']
        );
    }

    public static function redirect(string $url, int $statusCode = 302): self
    {
        return new self('', $statusCode, ['Location' => $url]);
    }

    /**
     * @param array<string, string> $headers
     */
    public static function html(string $html, int $statusCode = 200, array $headers = []): self
    {
        if (!isset($headers['Content-Type'])) {
            $headers['Content-Type'] = 'text/html; charset=utf-8';
        }
        if (!isset($headers['Cache-Control'])) {
            $headers['Cache-Control'] = 'no-cache, private';
        }

        return new self($html, $statusCode, $headers);
    }

    public static function csv(string $csvContent, string $filename = 'export.csv', int $statusCode = 200): self
    {
        $sanitized = preg_replace('/[^a-zA-Z0-9_\-\.]/', '_', $filename) ?: 'export.csv';
        $encoded = rawurlencode($filename);

        return new self($csvContent, $statusCode, [
            'Content-Type' => 'text/csv; charset=utf-8',
            'Content-Disposition' => "attachment; filename=\"{$sanitized}\"; filename*=UTF-8''{$encoded}",
            'Content-Length' => (string) strlen($csvContent),
            'Cache-Control' => 'no-cache, must-revalidate',
            'Pragma' => 'no-cache',
            'X-Accel-Buffering' => 'no',
        ]);
    }
}
