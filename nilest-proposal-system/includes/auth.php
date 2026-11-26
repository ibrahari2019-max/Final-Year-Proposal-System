<?php
/**
 * Authentication, Session, CSRF & Role-Based Access Control (Procedural PHP)
 */
require_once __DIR__ . '/../config/database.php';

if (session_status() === PHP_SESSION_NONE) {
    $fwdProto = strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''));
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || strpos($fwdProto, 'https') !== false;

    $cookieParams = array(
        'lifetime' => 86400,
        'path' => '/',
        'httponly' => true,
        'secure' => $isHttps,
        'samesite' => $isHttps ? 'None' : 'Lax',
    );
    session_set_cookie_params($cookieParams);
    session_start();
}

function e($value)
{
    return htmlspecialchars((string)$value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function getBasePath()
{
    $script = str_replace('\\', '/', (string)($_SERVER['SCRIPT_NAME'] ?? ''));
    $dirs = array('/admin/', '/student/', '/supervisor/', '/actions/');
    foreach ($dirs as $sub) {
        if (strpos($script, $sub) !== false) {
            return '..';
        }
    }
    return '.';
}

function getCsrfToken()
{
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function verifyCsrfToken($token)
{
    if (empty($_SESSION['csrf_token']) || empty($token) || !is_string($token)) {
        return false;
    }
    return hash_equals($_SESSION['csrf_token'], $token);
}

function setFlash($type, $message)
{
    $_SESSION['flash'] = array('type' => $type, 'message' => $message);
}

function popFlash()
{
    if (empty($_SESSION['flash'])) {
        return null;
    }
    $flash = $_SESSION['flash'];
    unset($_SESSION['flash']);
    return $flash;
}

function currentUser()
{
    if (empty($_SESSION['user_id'])) {
        return null;
    }

    $conn = getDB();
    $userId = (int)$_SESSION['user_id'];
    $user = db_fetch_one(
        $conn,
        'SELECT user_id, full_name, username, email, role, department, registration_number, account_status, created_at FROM users WHERE user_id = ? LIMIT 1',
        'i',
        array($userId)
    );

    if (!$user || $user['account_status'] !== 'active') {
        $_SESSION = array();
        session_destroy();
        return null;
    }

    return $user;
}

function requireLogin()
{
    $user = currentUser();
    if (!$user) {
        setFlash('warning', 'Please log in to access the portal.');
        header('Location: ' . getBasePath() . '/login.php');
        exit;
    }
    return $user;
}

function requireRole()
{
    $allowedRoles = func_get_args();
    $user = requireLogin();
    if (!in_array($user['role'], $allowedRoles, true)) {
        setFlash('error', 'You do not have permission to perform this action.');
        switch ($user['role']) {
            case 'admin':
                $redirect = '/admin/dashboard.php';
                break;
            case 'supervisor':
                $redirect = '/supervisor/dashboard.php';
                break;
            default:
                $redirect = '/student/dashboard.php';
                break;
        }
        header('Location: ' . getBasePath() . $redirect);
        exit;
    }
    return $user;
}

function hasAnyAdmin($conn)
{
    $cnt = (int)db_scalar($conn, "SELECT COUNT(*) FROM users WHERE role = 'admin'");
    return $cnt > 0;
}

function redirectByRole($role)
{
    switch ($role) {
        case 'admin':
            return 'admin/dashboard.php';
        case 'supervisor':
            return 'supervisor/dashboard.php';
        default:
            return 'student/dashboard.php';
    }
}
