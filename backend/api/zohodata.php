<?php
declare(strict_types=1);

header('Content-Type: application/json');

$logDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'logs';
$logFile = $logDir . DIRECTORY_SEPARATOR . 'zoho-call-log-webhook.txt';

if (!is_dir($logDir)) {
    mkdir($logDir, 0775, true);
}

$rawBody = file_get_contents('php://input') ?: '';
$decodedBody = json_decode($rawBody, true);
$jsonError = json_last_error();

$headers = function_exists('getallheaders') ? getallheaders() : [];

$zohoFields = [
    'callid',
    'callownerid',
    'callowner',
    'subject',
    'calltype',
    'purpose',
    'callstarttime',
    'createdtime',
    'callresult',
    'outcallstatus',
    'tonumber',
    'duration',
];

$zohoCallData = [];
foreach ($zohoFields as $field) {
    $zohoCallData[$field] = $_POST[$field] ?? null;
}

$entry = [
    'received_at' => date('c'),
    'method' => $_SERVER['REQUEST_METHOD'] ?? null,
    'remote_ip' => $_SERVER['REMOTE_ADDR'] ?? null,
    'content_type' => $_SERVER['CONTENT_TYPE'] ?? null,
    'headers' => $headers,
    'zoho_call_data' => $zohoCallData,
    'all_form_data' => $_POST,
    'uploaded_files' => $_FILES,
    'raw_body' => $rawBody,
    'json_valid' => $jsonError === JSON_ERROR_NONE,
    'json_error' => $jsonError === JSON_ERROR_NONE ? null : json_last_error_msg(),
    'json_body' => $jsonError === JSON_ERROR_NONE ? $decodedBody : null,
];

$line = str_repeat('=', 80) . PHP_EOL
    . json_encode($entry, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . PHP_EOL;

$logged = file_put_contents($logFile, $line, FILE_APPEND | LOCK_EX);

if ($logged === false) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => 'Webhook received, but log write failed.',
    ]);
    exit;
}

echo json_encode([
    'success' => true,
    'message' => 'Zoho call log webhook received.',
]);
