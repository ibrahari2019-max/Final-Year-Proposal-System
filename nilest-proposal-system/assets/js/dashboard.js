(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    var shell = document.getElementById('appShell');
    var toggleBtn = document.getElementById('sidebarToggleBtn');
    var backdrop = document.getElementById('sidebarBackdrop');

    if (shell && toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        if (window.innerWidth <= 900) {
          shell.classList.toggle('mobile-sidebar-open');
        } else {
          shell.classList.toggle('sidebar-collapsed');
        }
      });
    }

    if (shell && backdrop) {
      backdrop.addEventListener('click', function () {
        shell.classList.remove('mobile-sidebar-open');
      });
    }

    // Profile dropdown menu
    var profileBtn = document.getElementById('profileDropdownBtn');
    var profileMenu = document.getElementById('profileDropdownMenu');
    if (profileBtn && profileMenu) {
      profileBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        var open = profileMenu.classList.toggle('is-open');
        profileBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });

      document.addEventListener('click', function (e) {
        if (!profileMenu.contains(e.target) && !profileBtn.contains(e.target)) {
          profileMenu.classList.remove('is-open');
          profileBtn.setAttribute('aria-expanded', 'false');
        }
      });
    }

    // Animate native CSS chart bars based on data-width
    document.querySelectorAll('.chart-fill[data-percent]').forEach(function (bar) {
      var pct = parseFloat(bar.getAttribute('data-percent') || '0');
      var clamped = Math.max(0, Math.min(100, pct));
      requestAnimationFrame(function () {
        bar.style.width = clamped + '%';
      });
    });

    // Print Report trigger
    var printBtn = document.getElementById('printReportBtn');
    if (printBtn) {
      printBtn.addEventListener('click', function () {
        window.print();
      });
    }

    // Populate Edit User Modal when clicking edit buttons
    document.querySelectorAll('[data-edit-user]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var modal = document.getElementById('editUserModal');
        if (!modal) return;
        document.getElementById('editUserId').value = btn.getAttribute('data-user-id') || '';
        document.getElementById('editFullName').value = btn.getAttribute('data-full-name') || '';
        document.getElementById('editEmail').value = btn.getAttribute('data-email') || '';
        document.getElementById('editDepartment').value = btn.getAttribute('data-department') || '';
        var regWrap = document.getElementById('editRegWrap');
        var regInput = document.getElementById('editRegNumber');
        if (regInput && regWrap) {
          var role = btn.getAttribute('data-role');
          if (role === 'student') {
            regWrap.style.display = 'block';
            regInput.value = btn.getAttribute('data-reg-number') || '';
          } else {
            regWrap.style.display = 'none';
            regInput.value = '';
          }
        }
        document.getElementById('editAccountStatus').value = btn.getAttribute('data-status') || 'active';
        modal.classList.add('is-open');
        modal.setAttribute('aria-hidden', 'false');
      });
    });

    document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var targetId = btn.getAttribute('data-close-modal');
        var modal = document.getElementById(targetId);
        if (modal) {
          modal.classList.remove('is-open');
          modal.setAttribute('aria-hidden', 'true');
        }
      });
    });
  });
})();
