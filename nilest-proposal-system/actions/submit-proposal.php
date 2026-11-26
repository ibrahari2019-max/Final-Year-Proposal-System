<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';

$student = requireRole('student');
$conn = getDB();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: ../student/submit-proposal.php');
    exit;
}

if (!verifyCsrfToken($_POST['csrf_token'] ?? null)) {
    setFlash('error', 'Invalid security token.');
    header('Location: ../student/submit-proposal.php');
    exit;
}

$title = trim((string)($_POST['title'] ?? ''));
$abstract = trim((string)($_POST['abstract'] ?? ''));
$department = trim((string)($_POST['department'] ?? $student['department']));
$submitMode = (string)($_POST['submit_mode'] ?? 'submit');
$status = $submitMode === 'draft' ? 'Draft' : 'Pending Review';

if ($title === '' || $abstract === '' || $department === '') {
    setFlash('error', 'Project title, abstract, and department are required.');
    header('Location: ../student/submit-proposal.php');
    exit;
}

$upload = handleProposalUpload($_FILES['document'] ?? array());
if (!$upload['ok']) {
    setFlash('error', $upload['error']);
    header('Location: ../student/submit-proposal.php');
    exit;
}

$assignedSupervisor = getAssignedSupervisorForStudent($conn, (int)$student['user_id']);
$supervisorId = $assignedSupervisor ? (int)$assignedSupervisor['user_id'] : null;

mysqli_begin_transaction($conn);

if ($supervisorId !== null && $status === 'Pending Review') {
    $res = db_execute(
        $conn,
        'INSERT INTO proposals (student_id, supervisor_id, title, abstract, department, document_path, status, submitted_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())',
        'iisssss',
        array((int)$student['user_id'], $supervisorId, $title, $abstract, $department, $upload['relative_path'], $status)
    );
} elseif ($supervisorId !== null) {
    $res = db_execute(
        $conn,
        'INSERT INTO proposals (student_id, supervisor_id, title, abstract, department, document_path, status, submitted_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NOW())',
        'iisssss',
        array((int)$student['user_id'], $supervisorId, $title, $abstract, $department, $upload['relative_path'], $status)
    );
} elseif ($status === 'Pending Review') {
    $res = db_execute(
        $conn,
        'INSERT INTO proposals (student_id, supervisor_id, title, abstract, department, document_path, status, submitted_at, updated_at)
         VALUES (?, NULL, ?, ?, ?, ?, ?, NOW(), NOW())',
        'isssss',
        array((int)$student['user_id'], $title, $abstract, $department, $upload['relative_path'], $status)
    );
} else {
    $res = db_execute(
        $conn,
        'INSERT INTO proposals (student_id, supervisor_id, title, abstract, department, document_path, status, submitted_at, updated_at)
         VALUES (?, NULL, ?, ?, ?, ?, ?, NULL, NOW())',
        'isssss',
        array((int)$student['user_id'], $title, $abstract, $department, $upload['relative_path'], $status)
    );
}

$proposalId = $res['ok'] ? (int)$res['insert_id'] : 0;
$verOk = false;
if ($proposalId > 0) {
    $verRes = db_execute(
        $conn,
        'INSERT INTO proposal_versions (proposal_id, version_number, document_path, uploaded_by, uploaded_at)
         VALUES (?, 1, ?, ?, NOW())',
        'isi',
        array($proposalId, $upload['relative_path'], (int)$student['user_id'])
    );
    $verOk = $verRes['ok'];
}

if ($proposalId <= 0 || !$verOk) {
    mysqli_rollback($conn);
    $fullDiskPath = dirname(__DIR__) . '/' . $upload['relative_path'];
    if (is_file($fullDiskPath)) {
        @unlink($fullDiskPath);
    }
    setFlash('error', 'Unable to submit proposal right now. Please try again.');
    header('Location: ../student/submit-proposal.php');
    exit;
}

recordStatusHistory(
    $conn,
    $proposalId,
    null,
    $status,
    (int)$student['user_id'],
    $status === 'Draft' ? 'Saved initial draft.' : 'Initial proposal submission.'
);

if ($status === 'Pending Review') {
    createNotification(
        $conn,
        (int)$student['user_id'],
        $proposalId,
        'Proposal submitted successfully: "' . $title . '" is now Pending Review.'
    );
    if ($supervisorId !== null) {
        createNotification(
            $conn,
            $supervisorId,
            $proposalId,
            'New proposal received from ' . $student['full_name'] . ': "' . $title . '".'
        );
    }
}

mysqli_commit($conn);
setFlash('success', $status === 'Draft' ? 'Proposal saved as draft.' : 'Proposal submitted successfully.');
header('Location: ../student/my-proposals.php');
exit;
