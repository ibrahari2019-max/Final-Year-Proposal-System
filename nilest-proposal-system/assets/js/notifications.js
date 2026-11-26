(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('.js-mark-read').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-notification-id');
        var csrf = btn.getAttribute('data-csrf') || '';
        var endpoint = btn.getAttribute('data-endpoint') || '../actions/mark-notification-read.php';

        btn.disabled = true;
        var formData = new FormData();
        formData.append('notification_id', id);
        formData.append('csrf_token', csrf);

        fetch(endpoint, {
          method: 'POST',
          body: formData,
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        })
          .then(function (res) {
            return res.json();
          })
          .then(function (data) {
            if (data && data.ok) {
              var item = btn.closest('.notification-item');
              if (item) {
                item.classList.remove('is-unread');
              }
              btn.remove();
              updateBellCount(data.unread_count);
              if (window.NilestUI) {
                window.NilestUI.toast('success', 'Notification', 'Marked as read.');
              }
            } else {
              btn.disabled = false;
              if (window.NilestUI) {
                window.NilestUI.toast('error', 'Error', (data && data.message) || 'Could not update notification.');
              }
            }
          })
          .catch(function () {
            btn.disabled = false;
            if (window.NilestUI) {
              window.NilestUI.toast('error', 'Error', 'Network error while updating notification.');
            }
          });
      });
    });

    var markAllBtn = document.getElementById('markAllReadBtn');
    if (markAllBtn) {
      markAllBtn.addEventListener('click', function () {
        var csrf = markAllBtn.getAttribute('data-csrf') || '';
        var endpoint = markAllBtn.getAttribute('data-endpoint') || '../actions/mark-notification-read.php';

        markAllBtn.disabled = true;
        var formData = new FormData();
        formData.append('mark_all', '1');
        formData.append('csrf_token', csrf);

        fetch(endpoint, {
          method: 'POST',
          body: formData,
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        })
          .then(function (res) {
            return res.json();
          })
          .then(function (data) {
            if (data && data.ok) {
              document.querySelectorAll('.notification-item.is-unread').forEach(function (el) {
                el.classList.remove('is-unread');
              });
              document.querySelectorAll('.js-mark-read').forEach(function (el) {
                el.remove();
              });
              updateBellCount(0);
              if (window.NilestUI) {
                window.NilestUI.toast('success', 'Notifications', 'All notifications marked as read.');
              }
            } else {
              markAllBtn.disabled = false;
            }
          })
          .catch(function () {
            markAllBtn.disabled = false;
          });
      });
    }

    function updateBellCount(count) {
      var badge = document.getElementById('topbarNotifBadge');
      if (badge) {
        var n = Math.max(0, parseInt(count, 10) || 0);
        badge.setAttribute('data-count', String(n));
        badge.textContent = String(n);
      }
    }
  });
})();
