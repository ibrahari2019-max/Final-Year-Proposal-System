<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';

$admin = requireRole('admin');
$conn = getDB();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: ../admin/assign-supervisor.php');
    exit;
}

if (!verifyCsrfToken($_POST['csrf_token'] ?? null)) {
    setFlash('error', 'Invalid security token.');
    header('Location: ../admin/assign-supervisor.php');
    exit;
}

$studentId = (int)($_POST['student_id'] ?? 0);
$supervisorId = (int)($_POST['supervisor_id'] ?? 0);

if ($studentId <= 0 || $supervisorId <= 0) {
    setFlash('error', 'Please select both a student and a supervisor.');
    header('Location: ../admin/assign-supervisor.php');
    exit;
}

$student = db_fetch_one(
    $conn,
    "SELECT user_id, full_name FROM users WHERE user_id = ? AND role = 'student' LIMIT 1",
    'i',
    array($studentId)
);

$supervisor = db_fetch_one(
    $conn,
    "SELECT user_id, full_name FROM users WHERE user_id = ? AND role = 'supervisor' AND account_status = 'active' LIMIT 1",
    'i',
    array($supervisorId)
);

if (!$student || !$supervisor) {
    setFlash('error', 'Selected student or active supervisor could not be verified.');
    header('Location: ../admin/assign-supervisor.php');
    exit;
}

mysqli_begin_transaction($conn);

$upsert = db_execute(
    $conn,
    'INSERT INTO supervisor_assignments (student_id, supervisor_id, assigned_by, assigned_at)
     VALUES (?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE supervisor_id = VALUES(supervisor_id), assigned_by = VALUES(assigned_by), assigned_at = NOW()',
    'iii',
    array($studentId, $supervisorId, (int)$admin['user_id'])
);

$syncProposals = db_execute(
    $conn,
    "UPDATE proposals SET supervisor_id = ?
     WHERE student_id = ? AND status IN ('Draft', 'Pending Review', 'Under Review', 'Revision Required', 'Resubmitted')",
    'ii',
    array($supervisorId, $studentId)
);

if (!$upsert['ok'] || !$syncProposals['ok']) {
    mysqli_rollback($conn);
    setFlash('error', 'Failed to assign supervisor. Please try again.');
    header('Location: ../admin/assign-supervisor.php');
    exit;
}

createNotification(
    $conn,
    $studentId,
    null,
    'Supervisor assigned: ' . $supervisor['full_name'] . ' has been assigned as your project supervisor.'
);
createNotification(
    $conn,
    $supervisorId,
    null,
    'New student assignment: ' . $student['full_name'] . ' has been assigned to you for project supervision.'
);

mysqli_commit($conn);
setFlash('success', 'Supervisor assigned successfully.');
header('Location: ../admin/assign-supervisor.php');
exit;
