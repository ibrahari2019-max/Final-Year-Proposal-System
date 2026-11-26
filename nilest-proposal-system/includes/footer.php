<?php
$basePath = getBasePath();
$flash = popFlash();
?>
    </main>
  </div>
</div>

<!-- Custom Confirmation Modal -->
<div class="modal-backdrop" id="nilestConfirmModal" role="dialog" aria-modal="true" aria-labelledby="nilestConfirmTitle" aria-hidden="true">
  <div class="modal-dialog">
    <div class="modal-header">
      <h3 class="modal-title" id="nilestConfirmTitle">Confirm Action</h3>
      <button type="button" class="modal-close" id="nilestConfirmClose" aria-label="Close confirmation dialog">
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
    </div>
    <div class="modal-body" id="nilestConfirmBody">Are you sure you want to continue?</div>
    <div class="modal-actions">
      <button type="button" class="btn btn-outline btn-sm" id="nilestConfirmCancel">Cancel</button>
      <button type="button" class="btn btn-navy btn-sm" id="nilestConfirmOk">Confirm</button>
    </div>
  </div>
</div>

<?php if ($flash): ?>
  <div id="nilestFlashData" data-type="<?= e($flash['type']) ?>" data-message="<?= e($flash['message']) ?>" hidden></div>
<?php endif; ?>

<script src="https://cdn.jsdelivr.net/npm/izitoast@1.4.0/dist/js/iziToast.min.js"></script>
<script src="<?= e($basePath) ?>/assets/js/main.js"></script>
<script src="<?= e($basePath) ?>/assets/js/dashboard.js"></script>
<script src="<?= e($basePath) ?>/assets/js/notifications.js"></script>
</body>
</html>
