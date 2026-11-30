/*
   ADMINS TAB - who may sign in (owners only)
   ==========================================
   Lists the admins and lets an owner add or remove them. The rules (only
   owners, never yourself, never the last owner) are checked in auth.js, so
   they also hold if someone skips this page.
*/
(function () {
  'use strict';

  const app = window.adminApp;

  // Draw the list of admins as a table
  async function renderAdmins() {
    const body = document.getElementById('admins-table-body');
    if (!body || !app.user || app.user.role !== 'owner') return;
    let admins = [];
    try {
      admins = await auth.listAdmins();
    } catch (err) {
      app.showMessage('admins-message', app.errorKey(err));
      return;
    }
    body.innerHTML = '';
    admins.forEach(admin => body.appendChild(adminRow(admin)));
    document.getElementById('admins-demo-note').hidden = auth.mode !== 'demo';
  }

  // One table cell; `labelKey` is shown before the value on phones (cards)
  function cell(text, labelKey, className) {
    const td = makeEl('td', className || null, text);
    if (labelKey) td.setAttribute('data-label', app.t(labelKey));
    return td;
  }

  // One table row: email, name, role and a Remove button
  function adminRow(admin) {
    const row = document.createElement('tr');
    const emailCell = cell(admin.email, 'admins_th_email', 'cell-wrap');
    if (admin.email === app.user.email) emailCell.appendChild(makeEl('span', 'admins-you', ` ${app.t('admins_you')}`));
    row.appendChild(emailCell);
    row.appendChild(cell(admin.name, 'admins_th_name', 'cell-wrap'));
    row.appendChild(cell(app.t(`role_${admin.role}`), 'admins_th_role'));

    const actions = cell('', null, 'cell-actions');
    const remove = makeEl('button', 'btn-small btn-danger', app.t('btn_remove'));
    remove.type = 'button';
    remove.setAttribute('data-remove-admin', admin.email);
    remove.addEventListener('click', () => removeAdmin(admin.email));
    actions.appendChild(remove);
    row.appendChild(actions);
    return row;
  }

  async function removeAdmin(email) {
    app.hideMessage('admins-message');
    const yes = await confirmDialog({
      title: app.t('confirm_remove_admin', { email: email }),
      message: app.t('confirm_remove_admin_detail'),
      confirmText: app.t('btn_remove_admin_named', { email: email }),
      cancelText: app.t('btn_cancel'),
      danger: true
    });
    if (!yes) return;
    try {
      await auth.removeAdmin(email);
      app.showMessage('admins-message', 'admin_removed', { email: email }, 'success');
    } catch (err) {
      app.showMessage('admins-message', app.errorKey(err));
    }
    await renderAdmins();
  }

  // "Add an admin" form: errors are shown next to the field they belong to
  async function addAdmin(event) {
    event.preventDefault();
    const form = document.getElementById('form-add-admin');
    app.clearFieldErrors(form);
    app.hideMessage('admins-message');
    const details = {
      email: document.getElementById('new-admin-email').value,
      name: document.getElementById('new-admin-name').value,
      role: document.getElementById('new-admin-role').value
    };
    try {
      const added = await auth.addAdmin(details);
      form.reset();
      app.showMessage('admins-message', 'admin_added', { email: added.email }, 'success');
    } catch (err) {
      const fieldFor = { invalid_email: 'new-admin-email', duplicate_admin: 'new-admin-email',
                         invalid_name: 'new-admin-name', invalid_role: 'new-admin-role' };
      if (fieldFor[err.code]) app.showFieldError(fieldFor[err.code], app.errorKey(err));
      else app.showMessage('admins-message', app.errorKey(err));
    }
    await renderAdmins();
  }

  app.onReady(() => {
    document.getElementById('form-add-admin').addEventListener('submit', addAdmin);
  });
  app.onSection('admins', renderAdmins);
  app.onLanguage(() => { if (app.currentSection === 'admins') renderAdmins(); });
})();
