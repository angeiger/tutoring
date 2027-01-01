<?php
/**
 * HTML responses. The pages are built by Astro and used as templates: the PHP code reads
 * the finished page and replaces comment markers. A zone is either a single marker
 * (<!--NAME-->) or a pair (<!--NAME-->default text<!--/NAME-->); the default text is what
 * a visitor sees when the page is opened directly.
 */

declare(strict_types=1);

/** Directory that contains the built pages (the document root). */
function ec_docroot(): string
{
    return defined('EC_DOCROOT') ? EC_DOCROOT : dirname(__DIR__, 2) . '/frontend';
}

/**
 * Replace the content of one zone. Returns null if the marker is missing,
 * so a broken template can never swallow an error message.
 */
function ec_fill_zone(string $html, string $name, string $content): ?string
{
    $open = '<!--' . $name . '-->';
    $close = '<!--/' . $name . '-->';
    $start = strpos($html, $open);
    if ($start === false) {
        return null;
    }
    $end = strpos($html, $close, $start);
    $after = $end === false ? $start + strlen($open) : $end + strlen($close);
    return substr($html, 0, $start) . $content . substr($html, $after);
}

/**
 * Loads a built page and fills its zones ($zones: name => trusted HTML).
 * Null if the page is missing or lacks a marker.
 *
 * @param array<string,string> $zones
 */
function ec_render_template(string $relativePath, array $zones): ?string
{
    $html = @file_get_contents(ec_docroot() . $relativePath);
    if (!is_string($html) || $html === '') {
        return null;
    }
    foreach ($zones as $name => $content) {
        $html = ec_fill_zone($html, $name, $content);
        if ($html === null) {
            return null;
        }
    }
    return $html;
}

/** Sends an HTML response with the headers every dynamic page gets. */
function ec_respond(int $status, string $html, array $headers = []): never
{
    http_response_code($status);
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Robots-Tag: noindex');
    foreach ($headers as $line) {
        header($line);
    }
    echo $html;
    exit;
}

function ec_mailto_link(): string
{
    $addr = ec_h(ec_config()['recipient']);
    return '<a href="mailto:' . $addr . '">' . $addr . '</a>';
}

/** Plain page without the site design; used only when a template is unavailable. */
function ec_emergency_page(string $title, string $bodyHtml): string
{
    return '<!doctype html><html lang="de"><head><meta charset="utf-8">'
        . '<meta name="viewport" content="width=device-width, initial-scale=1">'
        . '<meta name="robots" content="noindex"><title>' . ec_h($title) . ' – Einfach Chemie</title></head>'
        . '<body><main><h1>' . ec_h($title) . '</h1>' . $bodyHtml
        . '<p><a href="/">Zur Startseite</a></p></main></body></html>';
}

/**
 * Error page in the site design (/formular-fehler/). The page explains what went wrong
 * and always names the e-mail address as the way around the form.
 * $historyBack = false makes the back link a plain link (after a POST that cannot be restored).
 *
 * @param list<string> $messages plain text, escaped here
 */
function ec_error_page(int $status, string $intro, array $messages = [], string $backHref = '/#anfrage', string $backText = 'Zurück zum Formular', array $headers = [], string $mailLead = 'Du kannst auch direkt schreiben: ', bool $historyBack = true): never
{
    $list = '';
    if ($messages !== []) {
        $list = '<ul class="fehlerliste">';
        foreach ($messages as $m) {
            $list .= '<li>' . ec_h($m) . '</li>';
        }
        $list .= '</ul>';
    }
    $content = '<p class="fehler-einleitung">' . ec_h($intro) . '</p>' . $list
        . '<p>' . ec_h($mailLead) . ec_mailto_link() . '</p>'
        . '<p><a class="knopf"' . ($historyBack ? ' data-zurueck' : '') . ' href="' . ec_h($backHref) . '">' . ec_h($backText) . '</a></p>';

    $html = ec_render_template('/formular-fehler/index.html', ['FEHLER' => $content]);
    if ($html === null) {
        $html = ec_emergency_page('Das hat nicht geklappt', $content);
    }
    ec_respond($status, $html, $headers);
}
