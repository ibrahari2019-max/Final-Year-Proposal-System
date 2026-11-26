<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';

$student = requireRole('student');
$conn = getDB();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: ../student/my-proposals.php');
    exit;
}

$proposalId = (int)($_POST['proposal_id'] ?? 0);
$redirectUrl = '../student/revision.php?id=' . $proposalId;

if (!verifyCsrfToken($_POST['csrf_token'] ?? null)) {
    setFlash('error', 'Invalid security token.');
    header('Location: ' . $redirectUrl);
    exit;
}

$proposal = db_fetch_one(
    $conn,
    'SELECT proposal_id, student_id, supervisor_id, title, status FROM proposals WHERE proposal_id = ? LIMIT 1',
    'i',
    array($proposalId)
);

if (!$proposal || (int)$proposal['student_id'] !== (int)$student['user_id']) {
    setFlash('error', 'You do not have permission to revise this proposal.');
    header('Location: ../student/my-proposals.php');
    exit;
}

if ($proposal['status'] === 'Approved') {
    setFlash('error', 'Approved proposals cannot be modified through the revision workflow.');
    header('Location: ../student/proposal-details.php?id=' . $proposalId);
    exit;
}

if (!in_array($proposal['status'], array('Revision Required', 'Draft'), true)) {
    setFlash('warning', 'A revised document can only be uploaded when status is Revision Required or Draft.');
    header('Location: ../student/proposal-details.php?id=' . $proposalId);
    exit;
}

$upload = handleProposalUpload($_FILES['document'] ?? array());
if (!$upload['ok']) {
    setFlash('error', $upload['error']);
    header('Location: ' . $redirectUrl);
    exit;
}

$newTitle = trim((string)($_POST['title'] ?? $proposal['title']));
$newAbstract = trim((string)($_POST['abstract'] ?? ''));
$revisionNotes = trim((string)($_POST['revision_notes'] ?? ''));
$nextStatus = $proposal['status'] === 'Draft' ? 'Pending Review' : 'Resubmitted';

mysqli_begin_transaction($conn);

$maxVer = (int)db_scalar($conn, 'SELECT COALESCE(MAX(version_number), 0) FROM proposal_versions WHERE proposal_id = ?', 'i', array($proposalId));
$nextVersion = $maxVer + 1;

$insVer = db_execute(
    $conn,
    'INSERT INTO proposal_versions (proposal_id, version_number, document_path, uploaded_by, uploaded_at)
     VALUES (?, ?, ?, ?, NOW())',
    'iisi',
    array($proposalId, $nextVersion, $upload['relative_path'], (int)$student['user_id'])
);

if ($newAbstract !== '') {
    $updProp = db_execute(
        $conn,
        'UPDATE proposals SET title = ?, abstract = ?, document_path = ?, status = ?, submitted_at = COALESCE(submitted_at, NOW()), updated_at = NOW() WHERE proposal_id = ?',
        'ssssi',
        array($newTitle, $newAbstract, $upload['relative_path'], $nextStatus, $proposalId)
    );
} else {
    $updProp = db_execute(
        $conn,
        'UPDATE proposals SET title = ?, document_path = ?, status = ?, submitted_at = COALESCE(submitted_at, NOW()), updated_at = NOW() WHERE proposal_id = ?',
        'sssi',
        array($newTitle, $upload['relative_path'], $nextStatus, $proposalId)
    );
}

if (!$insVer['ok'] || !$updProp['ok']) {
    mysqli_rollback($conn);
    $fullDiskPath = dirname(__DIR__) . '/' . $upload['relative_path'];
    if (is_file($fullDiskPath)) {
        @unlink($fullDiskPath);
    }
    setFlash('error', 'Failed to upload revised proposal.');
    header('Location: ' . $redirectUrl);
    exit;
}

$remarks = $revisionNotes !== ''
    ? 'Version ' . $nextVersion . ' uploaded: ' . $revisionNotes
    : 'Version ' . $nextVersion . ' uploaded.';
recordStatusHistory($conn, $proposalId, $proposal['status'], $nextStatus, (int)$student['user_id'], $remarks);

createNotification(
    $conn,
    (int)$student['user_id'],
    $proposalId,
    'Version ' . $nextVersion . ' uploaded for "' . $newTitle . '".'
);

if (!empty($proposal['supervisor_id'])) {
    createNotification(
        $conn,
        (int)$proposal['supervisor_id'],
        $proposalId,
        $student['full_name'] . ' uploaded revised proposal (Version ' . $nextVersion . ') for "' . $newTitle . '".'
    );
}

mysqli_commit($conn);
setFlash('success', 'Revised proposal (Version ' . $nextVersion . ') uploaded successfully.');
header('Location: ../student/proposal-details.php?id=' . $proposalId);
exit;
