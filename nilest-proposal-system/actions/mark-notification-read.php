<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/notifications.php';

$user = requireLogin();
$conn = getDB();
$isAjax = strtolower((string)($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '')) === 'xmlhttprequest';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    if ($isAjax) {
        header('Content-Type: application/json');
        http_response_code(405);
        echo json_encode(array('ok' => false, 'message' => 'Method not allowed'));
        exit;
    }
    header('Location: ../index.php');
    exit;
}

if (!verifyCsrfToken($_POST['csrf_token'] ?? null)) {
    if ($isAjax) {
        header('Content-Type: application/json');
        http_response_code(403);
        echo json_encode(array('ok' => false, 'message' => 'Invalid security token'));
        exit;
    }
    setFlash('error', 'Invalid security token.');
    header('Location: ../index.php');
    exit;
}

if (!empty($_POST['mark_all'])) {
    db_execute(
        $conn,
        'UPDATE notifications SET is_read = 1 WHERE user_id = ?',
        'i',
        array((int)$user['user_id'])
    );
} else {
    $notificationId = (int)($_POST['notification_id'] ?? 0);
    if ($notificationId > 0) {
        db_execute(
            $conn,
            'UPDATE notifications SET is_read = 1 WHERE notification_id = ? AND user_id = ?',
            'ii',
            array($notificationId, (int)$user['user_id'])
        );
    }
}

$unread = getUnreadNotificationCount($conn, (int)$user['user_id']);

if ($isAjax) {
    header('Content-Type: application/json');
    echo json_encode(array('ok' => true, 'unread_count' => $unread));
    exit;
}

switch ($user['role']) {
    case 'admin':
        $redirect = '../admin/dashboard.php';
        break;
    case 'supervisor':
        $redirect = '../supervisor/notifications.php';
        break;
    default:
        $redirect = '../student/notifications.php';
        break;
}
setFlash('success', 'Notifications updated.');
header('Location: ' . $redirect);
exit;
