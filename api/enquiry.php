<?php
/*
 * PRINCE LUBRICANTS: the Contact and Become a Distributor forms.
 *
 * A form posts here; its fields go by email to the company inbox, through the hosting's own
 * mail server (PHP's mail()), so no password is kept in any file. The visitor's address is the
 * Reply-To, so a reply goes straight back to them.
 *
 * With JavaScript the page posts with "Accept: application/json" and gets {"ok": true} or
 * {"ok": false, "error": "..."}; without it the browser posts the form and is sent on to the
 * thank-you page, or shown what to correct.
 *
 * Kept out: a request from another site (its Origin is not this host), a filled honeypot field,
 * a form sent within two seconds of the page opening, more than five sends an hour from one
 * address. A bot is told it succeeded and nothing is sent.
 *
 * Works on PHP 7.0 and later, without the mbstring extension.
 * Testing: with the environment variable ENQUIRY_MAIL_DIR set, each message is written to a
 * file there instead of being sent. ENQUIRY_DATA_DIR moves the rate limit's notes.
 */
declare(strict_types=1);

const TO = 'hello@princelubricants.com';
const FROM = 'hello@princelubricants.com';
const FROM_NAME = 'PRINCE LUBRICANTS website';
const LIMIT = 5;            // sends ...
const WINDOW = 3600;        // ... per hour from one address
const MIN_MS = 2000;        // a person takes longer than this to fill a form

// [label, required, longest, allowed values or null]
const FORMS = [
    'contact' => [
        'subject' => 'Website enquiry',
        'page' => '../contact/#get-in-touch',
        'fields' => [
            'name' => ['Name', true, 120, null],
            'company' => ['Company', false, 160, null],
            'email' => ['Email', true, 254, null],
            'phone' => ['Phone', false, 40, null],
            'country' => ['Country', true, 80, null],
            'enquiry_type' => ['Enquiry type', true, 60, ['Product enquiry', 'Technical support', 'Distribution opportunity']],
            'message' => ['Message', true, 5000, null],
        ],
    ],
    'distributor' => [
        'subject' => 'Distributor application',
        'page' => '../become-a-distributor/#apply',
        'fields' => [
            'company' => ['Company', true, 160, null],
            'name' => ['Contact name', true, 120, null],
            'email' => ['Email', true, 254, null],
            'phone' => ['Phone', false, 40, null],
            'country' => ['Country or territory', true, 80, null],
            'business_type' => ['Business type', true, 60, ['Importer', 'Distributor', 'Market partner', 'Other']],
            'brands' => ['Brands currently carried', false, 300, null],
            'message' => ['About the business', false, 5000, null],
        ],
    ],
];

function wants_json(): bool
{
    return strpos($_SERVER['HTTP_ACCEPT'] ?? '', 'application/json') !== false;
}

function respond(int $status, bool $ok, string $error = '', string $back = '../contact/')
{
    if (wants_json()) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode($ok ? ['ok' => true] : ['ok' => false, 'error' => $error]);
        exit;
    }
    if ($ok) {
        // Relative to this script, so the site works from any folder.
        header('Location: ../thank-you/', true, 303);
        exit;
    }
    http_response_code($status);
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
    $text = htmlspecialchars($error, ENT_QUOTES, 'UTF-8');
    $to = htmlspecialchars(TO, ENT_QUOTES, 'UTF-8');
    $form = htmlspecialchars($back, ENT_QUOTES, 'UTF-8');
    echo "<!DOCTYPE html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
        . "<meta name=\"robots\" content=\"noindex\"><title>Your message was not sent | PRINCE LUBRICANTS</title>"
        . "<style>body{margin:0;font:16px/1.6 system-ui,sans-serif;color:#111;background:#fffbea}main{max-width:560px;margin:12vh auto;padding:32px}"
        . "h1{font-size:26px;margin:0 0 12px}a{color:#8a6400}</style></head><body><main><h1>Your message was not sent</h1>"
        . "<p>{$text}</p><p><a href=\"{$form}\">Go back to the form</a>, or write to <a href=\"mailto:{$to}\">{$to}</a>.</p></main></body></html>";
    exit;
}

// One line of text: no control characters, single spaces.
function line(string $value): string
{
    return trim(preg_replace('/\s+/u', ' ', preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $value)));
}

// A message: its line breaks kept, nothing else that is not printable.
function text(string $value): string
{
    $value = str_replace(["\r\n", "\r"], "\n", $value);
    return trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $value));
}

function length(string $value): int
{
    return (int) preg_match_all('/./us', $value);
}

// A header's words in UTF-8 (RFC 2047), so a name or company in any script arrives intact: in
// pieces of whole characters, each encoded word within 75 characters.
function encoded(string $value): string
{
    if (preg_match('/^[\x20-\x7E]*$/', $value)) {
        return $value;
    }
    preg_match_all('/.{1,15}/us', $value, $pieces);
    return implode(' ', array_map(function ($piece) {
        return '=?UTF-8?B?' . base64_encode($piece) . '?=';
    }, $pieces[0]));
}

// A person's name before an address: quoted, or encoded when it is not plain ASCII.
function display_name(string $name): string
{
    $name = str_replace(['"', '\\'], '', $name);
    return preg_match('/^[\x20-\x7E]*$/', $name) ? '"' . $name . '"' : encoded($name);
}

// A posted field as text: nothing for a missing field, a list or bytes that are not UTF-8.
function posted(string $name): string
{
    $value = $_POST[$name] ?? '';
    return is_string($value) && preg_match('//u', $value) ? $value : '';
}

function client_ip(): string
{
    return $_SERVER['REMOTE_ADDR'] ?? '';
}

// True if this address may send again; records the send.
function allowed(string $ip): bool
{
    $dir = getenv('ENQUIRY_DATA_DIR') ?: dirname(__DIR__, 2) . '/form-limits';
    if (!is_dir($dir) && !@mkdir($dir, 0700, true)) {
        return true;                       // no place to count in: do not turn people away
    }
    $file = $dir . '/' . hash('sha256', $ip . '|prince-enquiry') . '.json';
    $now = time();
    $handle = @fopen($file, 'c+');
    if (!$handle) {
        return true;
    }
    flock($handle, LOCK_EX);
    $seen = json_decode(stream_get_contents($handle) ?: '[]', true);
    $recent = array_values(array_filter(is_array($seen) ? $seen : [], function ($t) use ($now) {
        return is_int($t) && $t > $now - WINDOW;
    }));
    $ok = count($recent) < LIMIT;
    if ($ok) {
        $recent[] = $now;
    }
    ftruncate($handle, 0);
    rewind($handle);
    fwrite($handle, json_encode($recent));
    flock($handle, LOCK_UN);
    fclose($handle);
    return $ok;
}

function deliver(string $subject, string $body, string $replyTo): bool
{
    $headers = [
        'From: ' . encoded(FROM_NAME) . ' <' . FROM . '>',
        'Reply-To: ' . $replyTo,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: 8bit',
        'X-Mailer: princelubricants.com',
    ];
    $dir = getenv('ENQUIRY_MAIL_DIR');
    if ($dir) {
        $file = rtrim($dir, '/\\') . '/' . date('Ymd-His') . '-' . bin2hex(random_bytes(4)) . '.eml';
        return file_put_contents($file, 'To: ' . TO . "\nSubject: {$subject}\n" . implode("\n", $headers) . "\n\n" . $body) !== false;
    }
    return mail(TO, $subject, $body, implode("\r\n", $headers), '-f' . FROM);
}

// ---------------------------------------------------------------------------------------------

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respond(405, false, 'This address only takes the website\'s forms.');
}

// Another site may not post its visitors here.
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && $origin !== 'null' && strcasecmp((string) parse_url($origin, PHP_URL_HOST), explode(':', $_SERVER['HTTP_HOST'] ?? '')[0]) !== 0) {
    respond(403, false, 'This form can only be sent from the PRINCE LUBRICANTS website.');
}

$kind = posted('form');
if (!isset(FORMS[$kind])) {
    respond(400, false, 'This form is not one the website knows.');
}
$spec = FORMS[$kind];

// A bot fills the hidden field, or sends faster than a person can type: it is told the message
// went, and nothing is sent.
$elapsed = posted('elapsed');
if (trim(posted('website')) !== '' || ($elapsed !== '' && (int) $elapsed < MIN_MS)) {
    respond(200, true);
}

$values = [];
$problems = [];
foreach ($spec['fields'] as $name => list($label, $required, $longest, $allowed)) {
    $raw = posted($name);
    $value = $name === 'message' ? text($raw) : line($raw);
    if ($value === '') {
        if ($required) {
            $problems[] = "{$label} is needed.";
        }
        continue;
    }
    if (length($value) > $longest) {
        $problems[] = "{$label} is longer than {$longest} characters.";
    } elseif ($name === 'email' && !filter_var($value, FILTER_VALIDATE_EMAIL)) {
        $problems[] = 'The email address does not look right.';
    } elseif ($allowed !== null && !in_array($value, $allowed, true)) {
        $problems[] = "Please choose the {$label} from the list.";
    }
    $values[$name] = $value;
}
if ($problems) {
    respond(422, false, implode(' ', $problems), $spec['page']);
}

if (!allowed(client_ip())) {
    respond(429, false, 'Thank you, we have your messages already. Please write to ' . TO . ' if you need to add anything.', $spec['page']);
}

// The mail: a subject a person can sort by, every field on its own line.
$who = $values['name'];
$about = $kind === 'contact'
    ? "{$values['enquiry_type']} from {$who}" . (isset($values['company']) ? ", {$values['company']}" : '')
    : "{$values['company']}, {$values['country']}";
$subject = encoded("{$spec['subject']}: {$about}");
$lines = [];
foreach ($spec['fields'] as $name => list($label)) {
    if (!isset($values[$name])) {
        continue;
    }
    $lines[] = $name === 'message' ? "\n{$label}:\n{$values[$name]}" : str_pad($label . ':', 26) . $values[$name];
}
$referer = $_SERVER['HTTP_REFERER'] ?? '';
$page = is_string($referer) && preg_match('//u', $referer) ? line($referer) : '';
$sent = (new DateTime('now', new DateTimeZone('Asia/Singapore')))->format('j M Y, H:i');
$body = 'A new ' . lcfirst($spec['subject']) . " from the PRINCE LUBRICANTS website.\nReply to this email to answer {$who} directly.\n\n"
    . implode("\n", $lines) . "\n\n--\nSent {$sent} Singapore time" . ($page !== '' ? " from {$page}" : '')
    . "\nSender's IP address: " . client_ip() . "\n";
$replyTo = display_name($who) . ' <' . $values['email'] . '>';

if (!deliver($subject, $body, $replyTo)) {
    respond(500, false, 'Sorry, the message could not be sent just now. Please write to ' . TO . '.', $spec['page']);
}
respond(200, true);
