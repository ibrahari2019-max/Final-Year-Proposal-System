<?php
require_once __DIR__ . '/../includes/auth.php';

$user = requireLogin();
$conn = getDB();

$redirectMap = array(
    'admin' => '../admin/settings.php',
    'supervisor' => '../supervisor/profile.php',
    'student' => '../student/profile.php',
);
$redirectUrl = isset($redirectMap[$user['role']]) ? $redirectMap[$user['role']] : '../index.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: ' . $redirectUrl);
    exit;
}

if (!verifyCsrfToken($_POST['csrf_token'] ?? null)) {
    setFlash('error', 'Invalid security token.');
    header('Location: ' . $redirectUrl);
    exit;
}

$actionType = (string)($_POST['action_type'] ?? 'profile');

if ($actionType === 'profile') {
    $fullName = trim((string)($_POST['full_name'] ?? ''));
    $department = trim((string)($_POST['department'] ?? ''));

    if ($fullName === '' || $department === '') {
        setFlash('error', 'Full name and department cannot be empty.');
        header('Location: ' . $redirectUrl);
        exit;
    }

    db_execute(
        $conn,
        'UPDATE users SET full_name = ?, department = ? WHERE user_id = ?',
        'ssi',
        array($fullName, $department, (int)$user['user_id'])
    );
    setFlash('success', 'Profile information updated successfully.');
    header('Location: ' . $redirectUrl);
    exit;
}

if ($actionType === 'password') {
    $currentPassword = (string)($_POST['current_password'] ?? '');
    $newPassword = (string)($_POST['new_password'] ?? '');
    $confirmPassword = (string)($_POST['confirm_password'] ?? '');

    if ($currentPassword === '' || $newPassword === '' || $confirmPassword === '') {
        setFlash('error', 'All password fields are required.');
        header('Location: ' . $redirectUrl);
        exit;
    }

    if (strlen($newPassword) < 6) {
        setFlash('error', 'New password must be at least 6 characters.');
        header('Location: ' . $redirectUrl);
        exit;
    }

    if ($newPassword !== $confirmPassword) {
        setFlash('error', 'New password and confirmation do not match.');
        header('Location: ' . $redirectUrl);
        exit;
    }

    $row = db_fetch_one($conn, 'SELECT password_hash FROM users WHERE user_id = ? LIMIT 1', 'i', array((int)$user['user_id']));
    if (!$row || !password_verify($currentPassword, $row['password_hash'])) {
        setFlash('error', 'Current password is incorrect.');
        header('Location: ' . $redirectUrl);
        exit;
    }

    $newHash = password_hash($newPassword, PASSWORD_DEFAULT);
    db_execute($conn, 'UPDATE users SET password_hash = ? WHERE user_id = ?', 'si', array($newHash, (int)$user['user_id']));

    setFlash('success', 'Password changed successfully.');
    header('Location: ' . $redirectUrl);
    exit;
}

header('Location: ' . $redirectUrl);
exit;
