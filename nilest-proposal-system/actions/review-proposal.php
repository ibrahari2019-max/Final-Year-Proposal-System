<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';

$supervisor = requireRole('supervisor');
$conn = getDB();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: ../supervisor/proposals.php');
    exit;
}

$proposalId = (int)($_POST['proposal_id'] ?? 0);
$redirectUrl = '../supervisor/review-proposal.php?id=' . $proposalId;

if (!verifyCsrfToken($_POST['csrf_token'] ?? null)) {
    setFlash('error', 'Invalid security token.');
    header('Location: ' . $redirectUrl);
    exit;
}

$decision = (string)($_POST['decision'] ?? '');
$comments = trim((string)($_POST['comments'] ?? ''));

$allowedDecisions = array(
    'under_review' => 'Under Review',
    'approve' => 'Approved',
    'request_correction' => 'Revision Required',
    'reject' => 'Rejected',
);

if ($proposalId <= 0 || !isset($allowedDecisions[$decision])) {
    setFlash('error', 'Invalid review action.');
    header('Location: ../supervisor/proposals.php');
    exit;
}

if (in_array($decision, array('request_correction', 'reject'), true) && $comments === '') {
    setFlash('error', 'Please provide review comments explaining the required corrections or rejection reason.');
    header('Location: ' . $redirectUrl);
    exit;
}

$proposal = db_fetch_one(
    $conn,
    'SELECT proposal_id, student_id, supervisor_id, title, status FROM proposals WHERE proposal_id = ? LIMIT 1',
    'i',
    array($proposalId)
);

if (!$proposal || (int)$proposal['supervisor_id'] !== (int)$supervisor['user_id']) {
    setFlash('error', 'You do not have permission to review this proposal.');
    header('Location: ../supervisor/proposals.php');
    exit;
}

if ($proposal['status'] === 'Approved') {
    setFlash('warning', 'This proposal has already been approved.');
    header('Location: ' . $redirectUrl);
    exit;
}

if ($proposal['status'] === 'Draft') {
    setFlash('warning', 'Draft proposals cannot be reviewed before submission.');
    header('Location: ' . $redirectUrl);
    exit;
}

$newStatus = $allowedDecisions[$decision];
$previousStatus = $proposal['status'];
$commentText = $comments !== '' ? $comments : 'Proposal marked as Under Review.';

mysqli_begin_transaction($conn);

$r1 = db_execute($conn, 'UPDATE proposals SET status = ?, updated_at = NOW() WHERE proposal_id = ?', 'si', array($newStatus, $proposalId));
$r2 = db_execute(
    $conn,
    'INSERT INTO reviews (proposal_id, supervisor_id, comments, decision, reviewed_at) VALUES (?, ?, ?, ?, NOW())',
    'iiss',
    array($proposalId, (int)$supervisor['user_id'], $commentText, $newStatus)
);

if (!$r1['ok'] || !$r2['ok']) {
    mysqli_rollback($conn);
    setFlash('error', 'Failed to record proposal review.');
    header('Location: ' . $redirectUrl);
    exit;
}

recordStatusHistory($conn, $proposalId, $previousStatus, $newStatus, (int)$supervisor['user_id'], $commentText);

switch ($newStatus) {
    case 'Approved':
        $notifMessage = 'Your proposal "' . $proposal['title'] . '" has been approved.';
        break;
    case 'Revision Required':
        $notifMessage = 'Corrections have been requested by your supervisor for "' . $proposal['title'] . '".';
        break;
    case 'Rejected':
        $notifMessage = 'Your proposal "' . $proposal['title'] . '" was rejected. Check review remarks for details.';
        break;
    default:
        $notifMessage = 'Your proposal "' . $proposal['title'] . '" is now Under Review.';
        break;
}
createNotification($conn, (int)$proposal['student_id'], $proposalId, $notifMessage);

mysqli_commit($conn);
setFlash('success', 'Review decision saved: Proposal status updated to ' . $newStatus . '.');
header('Location: ' . $redirectUrl);
exit;
