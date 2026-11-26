<?php
require_once __DIR__ . '/includes/auth.php';

$user = requireLogin();
$conn = getDB();

$proposalId = isset($_GET['proposal_id']) ? (int)$_GET['proposal_id'] : 0;
$versionId = isset($_GET['version_id']) ? (int)$_GET['version_id'] : 0;

if ($proposalId <= 0 && $versionId <= 0) {
    http_response_code(400);
    exit('Invalid document request.');
}

if ($versionId > 0) {
    $record = db_fetch_one(
        $conn,
        'SELECT pv.document_path, pv.version_number, p.proposal_id, p.student_id, p.supervisor_id, p.title
         FROM proposal_versions pv
         INNER JOIN proposals p ON p.proposal_id = pv.proposal_id
         WHERE pv.version_id = ? LIMIT 1',
        'i',
        array($versionId)
    );
} else {
    $record = db_fetch_one(
        $conn,
        'SELECT proposal_id, student_id, supervisor_id, title, document_path, 0 AS version_number
         FROM proposals
         WHERE proposal_id = ? LIMIT 1',
        'i',
        array($proposalId)
    );
}

if (!$record) {
    http_response_code(404);
    exit('Requested proposal document was not found.');
}

$authorized = false;
if ($user['role'] === 'admin') {
    $authorized = true;
} elseif ($user['role'] === 'student' && (int)$record['student_id'] === (int)$user['user_id']) {
    $authorized = true;
} elseif ($user['role'] === 'supervisor' && (int)$record['supervisor_id'] === (int)$user['user_id']) {
    $authorized = true;
}

if (!$authorized) {
    http_response_code(403);
    exit('You do not have permission to download this document.');
}

$uploadsRoot = realpath(__DIR__ . '/uploads/proposals');
$requestedPath = realpath(__DIR__ . '/' . ltrim((string)$record['document_path'], '/'));

if (!$uploadsRoot || !$requestedPath || strpos($requestedPath, $uploadsRoot . DIRECTORY_SEPARATOR) !== 0 || !is_file($requestedPath)) {
    http_response_code(404);
    exit('Document file could not be located on disk.');
}

$ext = strtolower(pathinfo($requestedPath, PATHINFO_EXTENSION));
$mimeMap = array(
    'pdf' => 'application/pdf',
    'doc' => 'application/msword',
    'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
);
$mime = isset($mimeMap[$ext]) ? $mimeMap[$ext] : 'application/octet-stream';
$safeSlug = preg_replace('/[^a-zA-Z0-9_-]+/', '_', (string)$record['title']);
$versionSuffix = ((int)$record['version_number'] > 0) ? '_v' . (int)$record['version_number'] : '';
$downloadName = trim($safeSlug, '_') . $versionSuffix . '.' . $ext;

header('Content-Type: ' . $mime);
header('Content-Disposition: attachment; filename="' . $downloadName . '"');
header('Content-Length: ' . filesize($requestedPath));
header('X-Content-Type-Options: nosniff');
readfile($requestedPath);
exit;
