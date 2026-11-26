<?php
/**
 * Procedural Notification Queries (mysqli)
 */

function getUnreadNotificationCount($conn, $userId)
{
    return (int)db_scalar(
        $conn,
        'SELECT COUNT(*) FROM notifications WHERE user_id = ? AND is_read = 0',
        'i',
        array((int)$userId)
    );
}

function getUserNotifications($conn, $userId, $limit = 50)
{
    return db_fetch_all(
        $conn,
        'SELECT n.*, p.title AS proposal_title
         FROM notifications n
         LEFT JOIN proposals p ON p.proposal_id = n.proposal_id
         WHERE n.user_id = ?
         ORDER BY n.created_at DESC, n.notification_id DESC
         LIMIT ?',
        'ii',
        array((int)$userId, (int)$limit)
    );
}
