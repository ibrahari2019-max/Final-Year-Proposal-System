(function () {
  'use strict';

  window.NilestUI = {
    toast: function (type, title, message) {
      if (typeof window.iziToast === 'undefined') {
        return;
      }
      var opts = {
        title: title || '',
        message: message || '',
        position: 'topRight',
        timeout: 4500,
        progressBar: true,
        transitionIn: 'fadeInDown',
      };
      if (type === 'success') window.iziToast.success(opts);
      else if (type === 'error') window.iziToast.error(opts);
      else if (type === 'warning') window.iziToast.warning(opts);
      else window.iziToast.info(opts);
    },

    confirmAction: function (title, message, onConfirm) {
      var backdrop = document.getElementById('nilestConfirmModal');
      if (!backdrop) {
        if (typeof onConfirm === 'function') onConfirm();
        return;
      }
      var titleEl = document.getElementById('nilestConfirmTitle');
      var bodyEl = document.getElementById('nilestConfirmBody');
      var okBtn = document.getElementById('nilestConfirmOk');
      var cancelBtn = document.getElementById('nilestConfirmCancel');
      var closeBtn = document.getElementById('nilestConfirmClose');

      if (titleEl) titleEl.textContent = title || 'Confirm Action';
      if (bodyEl) bodyEl.textContent = message || 'Are you sure you want to proceed?';

      backdrop.classList.add('is-open');
      backdrop.setAttribute('aria-hidden', 'false');
      if (okBtn) okBtn.focus();

      function cleanup() {
        backdrop.classList.remove('is-open');
        backdrop.setAttribute('aria-hidden', 'true');
        if (okBtn) okBtn.removeEventListener('click', handleOk);
        if (cancelBtn) cancelBtn.removeEventListener('click', cleanup);
        if (closeBtn) closeBtn.removeEventListener('click', cleanup);
        backdrop.removeEventListener('click', handleBackdrop);
      }

      function handleOk() {
        cleanup();
        if (typeof onConfirm === 'function') onConfirm();
      }

      function handleBackdrop(e) {
        if (e.target === backdrop) cleanup();
      }

      if (okBtn) okBtn.addEventListener('click', handleOk);
      if (cancelBtn) cancelBtn.addEventListener('click', cleanup);
      if (closeBtn) closeBtn.addEventListener('click', cleanup);
      backdrop.addEventListener('click', handleBackdrop);
    },
  };

  document.addEventListener('DOMContentLoaded', function () {
    // Landing mobile navigation toggle
    var menuToggle = document.getElementById('landingMenuToggle');
    var navLinks = document.getElementById('landingNavLinks');
    if (menuToggle && navLinks) {
      menuToggle.addEventListener('click', function () {
        var expanded = navLinks.classList.toggle('is-open');
        menuToggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      });
    }

    // Flash messages emitted by server as data attributes
    var flashEl = document.getElementById('nilestFlashData');
    if (flashEl) {
      var type = flashEl.getAttribute('data-type');
      var message = flashEl.getAttribute('data-message');
      if (message) {
        var titles = {
          success: 'Success',
          error: 'Error',
          warning: 'Notice',
          info: 'Information',
        };
        window.NilestUI.toast(type || 'info', titles[type] || 'Notice', message);
      }
    }

    // Intercept forms/buttons marked with data-confirm
    document.querySelectorAll('form[data-confirm]').forEach(function (form) {
      form.addEventListener('submit', function (e) {
        if (form.getAttribute('data-confirmed') === 'true') {
          return;
        }
        e.preventDefault();
        var title = form.getAttribute('data-confirm-title') || 'Confirm Action';
        var msg = form.getAttribute('data-confirm') || 'Please confirm this action.';
        window.NilestUI.confirmAction(title, msg, function () {
          form.setAttribute('data-confirmed', 'true');
          form.submit();
        });
      });
    });

    // Client-side file size & extension preview validation
    document.querySelectorAll('input[type="file"][data-max-mb]').forEach(function (input) {
      input.addEventListener('change', function () {
        var file = input.files && input.files[0];
        if (!file) return;
        var maxMb = parseFloat(input.getAttribute('data-max-mb') || '10');
        var ext = (file.name.split('.').pop() || '').toLowerCase();
        var allowed = ['pdf', 'doc', 'docx'];
        if (allowed.indexOf(ext) === -1) {
          window.NilestUI.toast('error', 'Invalid File', 'Invalid file format. Please upload PDF, DOC, or DOCX.');
          input.value = '';
          return;
        }
        if (file.size > maxMb * 1024 * 1024) {
          window.NilestUI.toast('error', 'File Too Large', 'Document exceeds the ' + maxMb + 'MB upload limit.');
          input.value = '';
        }
      });
    });
  });
})();
