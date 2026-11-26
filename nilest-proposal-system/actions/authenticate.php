<?php
require_once __DIR__ . '/../includes/auth.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: ../login.php');
    exit;
}

if (!verifyCsrfToken($_POST['csrf_token'] ?? null)) {
    setFlash('error', 'Security verification failed. Please try logging in again.');
    header('Location: ../login.php');
    exit;
}

$identifier = strtolower(trim((string)($_POST['email'] ?? '')));
$password = (string)($_POST['password'] ?? '');

if ($identifier === '' || $password === '') {
    setFlash('error', 'Please provide both username/email and password.');
    header('Location: ../login.php');
    exit;
}

$conn = getDB();
$user = db_fetch_one(
    $conn,
    'SELECT user_id, full_name, username, email, password_hash, role, account_status
     FROM users
     WHERE LOWER(email) = ? OR LOWER(username) = ?
     LIMIT 1',
    'ss',
    array($identifier, $identifier)
);

if (!$user || !password_verify($password, $user['password_hash'])) {
    setFlash('error', 'Invalid username/email or password.');
    header('Location: ../login.php');
    exit;
}

if ($user['account_status'] !== 'active') {
    setFlash('warning', 'Your account has been deactivated. Contact the system administrator.');
    header('Location: ../login.php');
    exit;
}

session_regenerate_id(true);
$_SESSION['user_id'] = (int)$user['user_id'];
$_SESSION['role'] = $user['role'];
$_SESSION['csrf_token'] = bin2hex(random_bytes(32));

setFlash('success', 'Welcome back, ' . $user['full_name'] . '.');
header('Location: ../' . redirectByRole($user['role']));
exit;
