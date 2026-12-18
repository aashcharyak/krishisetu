/**
 * KrishiSetu Official Admin Portal Controller
 * Powers schemes CRUD, loans CRUD, user role & status governance,
 * application pipeline review, audit logs, and global site settings.
 */

(function () {
  let allSchemes = [];
  let allLoans = [];
  let allUsers = [];
  let allApps = [];
  let pendingDeleteKey = null;

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg, type = 'success') {
    const el = document.getElementById('adminToast');
    if (!el) return;
    el.textContent = msg;
    el.className = `admin-toast visible ${type}`;
    clearTimeout(window._adminToastTimer);
    window._adminToastTimer = setTimeout(() => {
      el.classList.remove('visible');
    }, 3600);
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) {
      el.classList.add('open');
      el.setAttribute('aria-hidden', 'false');
    }
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) {
      el.classList.remove('open');
      el.setAttribute('aria-hidden', 'true');
    }
  }

  function linesToArray(val) {
    return String(val || '')
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(Boolean);
  }

  function arrayToLines(arr) {
    return Array.isArray(arr) ? arr.join('\n') : '';
  }

  // -------------------------------------------------------------------------
  // Auth Guard & Init
  // -------------------------------------------------------------------------
  document.addEventListener('DOMContentLoaded', async () => {
    if (typeof KrishiApi === 'undefined' || !KrishiApi.isAdmin()) {
      window.location.href = 'admin-login.html';
      return;
    }

    const user = KrishiApi.getCurrentUser();
    const nameEl = document.getElementById('adminNameLabel');
    const avatarEl = document.getElementById('adminAvatar');
    if (nameEl && user) nameEl.textContent = user.fullName || user.email || 'Official';
    if (avatarEl && user && user.fullName) avatarEl.textContent = user.fullName.charAt(0).toUpperCase();

    const modeEl = document.getElementById('adminModeBadge');
    if (modeEl) {
      const token = KrishiApi.getToken() || '';
      modeEl.textContent = token.startsWith('demo-local-')
        ? '🛡️ Official Admin Mode (Local Workspace Sync)'
        : '🛡️ Official Admin Mode (MySQL Live Backend)';
    }

    bindEvents();
    await refreshAll();
  });

  function bindEvents() {
    // Logout
    const logoutBtn = document.getElementById('adminLogoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        await KrishiApi.logout();
        window.location.href = 'admin-login.html';
      });
    }

    // Tabs
    document.querySelectorAll('.admin-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-tab');
        document.querySelectorAll('.admin-tab-btn').forEach(b => {
          b.classList.remove('active');
          b.setAttribute('aria-selected', 'false');
        });
        document.querySelectorAll('.admin-tab-panel').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        const panel = document.getElementById(`tab-${target}`);
        if (panel) panel.classList.add('active');
      });
    });

    // Modal close buttons
    document.querySelectorAll('[data-close-modal]').forEach(btn => {
      btn.addEventListener('click', () => closeModal(btn.getAttribute('data-close-modal')));
    });

    // Quick add & toolbar add buttons
    document.getElementById('btnAddScheme')?.addEventListener('click', () => openSchemeModal(null));
    document.getElementById('btnQuickAddScheme')?.addEventListener('click', () => openSchemeModal(null));
    document.getElementById('btnAddLoan')?.addEventListener('click', () => openLoanModal(null));
    document.getElementById('btnQuickAddLoan')?.addEventListener('click', () => openLoanModal(null));
    document.getElementById('btnAddUser')?.addEventListener('click', () => {
      document.getElementById('userForm')?.reset();
      openModal('userModal');
    });

    // Filters
    document.getElementById('adminSchemeSearch')?.addEventListener('input', renderSchemesTable);
    document.getElementById('adminSchemeCatFilter')?.addEventListener('change', renderSchemesTable);
    document.getElementById('adminLoanSearch')?.addEventListener('input', renderLoansTable);
    document.getElementById('adminLoanCatFilter')?.addEventListener('change', renderLoansTable);
    document.getElementById('adminUserSearch')?.addEventListener('input', renderUsersTable);

    // Forms
    document.getElementById('schemeForm')?.addEventListener('submit', handleSchemeSubmit);
    document.getElementById('loanForm')?.addEventListener('submit', handleLoanSubmit);
    document.getElementById('userForm')?.addEventListener('submit', handleUserSubmit);
    document.getElementById('adminSettingsForm')?.addEventListener('submit', handleSettingsSubmit);
    document.getElementById('btnResetOverrides')?.addEventListener('click', async () => {
      KrishiApi.admin.resetLocalOverrides();
      showToast('Local demo overrides cleared. Restored default catalog.', 'success');
      await refreshAll();
    });
  }

  async function refreshAll() {
    const [overviewRes, schemes, loans, usersRes, appsRes, settingsRes] = await Promise.all([
      KrishiApi.admin.getOverview(),
      KrishiApi.admin.getSchemes(),
      KrishiApi.admin.getLoans(),
      KrishiApi.admin.getUsers(),
      KrishiApi.admin.getApplications(),
      KrishiApi.admin.getSettings()
    ]);

    allSchemes = Array.isArray(schemes) ? schemes : [];
    allLoans = Array.isArray(loans) ? loans : [];
    allUsers = usersRes && usersRes.success ? usersRes.data : [];
    allApps = appsRes && appsRes.success ? appsRes.data : [];

    populateCategoryFilters();
    renderKPIs(overviewRes && overviewRes.success ? overviewRes.data : null);
    renderSchemesTable();
    renderLoansTable();
    renderUsersTable();
    renderApplicationsTable();
    renderAuditLogs(overviewRes && overviewRes.success ? overviewRes.data.recentAuditLogs : []);
    if (settingsRes && settingsRes.success && settingsRes.data) {
      populateSettingsForm(settingsRes.data);
    }
  }

  function renderKPIs(ov) {
    const activeSchemes = allSchemes.filter(s => s.isActive !== false).length;
    const activeLoans = allLoans.filter(l => l.isActive !== false).length;
    const adminCount = allUsers.filter(u => u.role === 'ADMIN').length;
    const farmerCount = allUsers.length - adminCount;

    document.getElementById('kpiSchemes').textContent = `${activeSchemes} / ${allSchemes.length}`;
    document.getElementById('kpiSchemesSub').textContent = `${allSchemes.length - activeSchemes} archived`;

    document.getElementById('kpiLoans').textContent = `${activeLoans} / ${allLoans.length}`;
    document.getElementById('kpiLoansSub').textContent = `${allLoans.length - activeLoans} archived`;

    document.getElementById('kpiUsers').textContent = ov?.users?.total ?? allUsers.length;
    document.getElementById('kpiUsersSub').textContent = `${adminCount} Officials · ${farmerCount} Farmers`;

    document.getElementById('kpiApps').textContent = allApps.length;
    document.getElementById('kpiAppsSub').textContent = `${ov?.savedSchemesCount ?? 0} saved bookmarks`;
  }

  function populateCategoryFilters() {
    const sFilter = document.getElementById('adminSchemeCatFilter');
    if (sFilter) {
      const prev = sFilter.value;
      const cats = Array.from(new Set(allSchemes.map(s => s.category).filter(Boolean))).sort();
      sFilter.innerHTML = '<option value="all">All Categories</option>' +
        cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
      if (cats.includes(prev)) sFilter.value = prev;
    }

    const lFilter = document.getElementById('adminLoanCatFilter');
    if (lFilter) {
      const prev = lFilter.value;
      const cats = Array.from(new Set(allLoans.map(l => l.category).filter(Boolean))).sort();
      lFilter.innerHTML = '<option value="all">All Loan Categories</option>' +
        cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
      if (cats.includes(prev)) lFilter.value = prev;
    }
  }

  // -------------------------------------------------------------------------
  // Schemes Table & Modal
  // -------------------------------------------------------------------------
  function renderSchemesTable() {
    const tbody = document.getElementById('adminSchemesBody');
    if (!tbody) return;
    const q = (document.getElementById('adminSchemeSearch')?.value || '').trim().toLowerCase();
    const cat = document.getElementById('adminSchemeCatFilter')?.value || 'all';

    const list = allSchemes.filter(s => {
      if (cat !== 'all' && s.category !== cat) return false;
      if (q) {
        const hay = `${s.code || ''} ${s.id || ''} ${s.name || ''} ${s.issuingBody || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="admin-empty-cell">No matching schemes found.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(s => {
      const active = s.isActive !== false;
      const delKey = `scheme:${s.id}`;
      const isConfirming = pendingDeleteKey === delKey;
      return `
        <tr>
          <td><span class="mono-num">${esc(s.code || s.id)}</span></td>
          <td>
            <strong>${esc(s.name)}</strong>
            <div class="admin-cell-sub">${esc(s.issuingBody || '')}</div>
          </td>
          <td><span class="admin-pill">${esc(s.category || 'General')}</span></td>
          <td>${esc(s.subsidyHighlight || '—')}</td>
          <td>
            <span class="admin-status-badge ${active ? 'active' : 'inactive'}">${active ? 'Active' : 'Archived'}</span>
          </td>
          <td class="admin-actions-cell">
            <button type="button" class="admin-btn-sm" data-edit-scheme="${esc(s.id)}">Edit</button>
            <button type="button" class="admin-btn-sm" data-toggle-scheme="${esc(s.id)}">${active ? 'Archive' : 'Publish'}</button>
            <button type="button" class="admin-btn-sm danger" data-delete-scheme="${esc(s.id)}">${isConfirming ? 'Confirm?' : 'Delete'}</button>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('[data-edit-scheme]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = allSchemes.find(x => x.id === btn.getAttribute('data-edit-scheme'));
        if (item) openSchemeModal(item);
      });
    });

    tbody.querySelectorAll('[data-toggle-scheme]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const item = allSchemes.find(x => x.id === btn.getAttribute('data-toggle-scheme'));
        if (!item) return;
        const nextActive = item.isActive === false;
        const res = await KrishiApi.admin.saveScheme({ id: item.id, isActive: nextActive }, true);
        if (res.success) {
          showToast(`Scheme "${item.name}" ${nextActive ? 'published' : 'archived'}.`);
          await refreshAll();
        } else {
          showToast(res.error?.message || 'Failed to update scheme status.', 'error');
        }
      });
    });

    tbody.querySelectorAll('[data-delete-scheme]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-delete-scheme');
        const key = `scheme:${id}`;
        if (pendingDeleteKey !== key) {
          pendingDeleteKey = key;
          renderSchemesTable();
          return;
        }
        pendingDeleteKey = null;
        const res = await KrishiApi.admin.deleteScheme(id);
        if (res.success) {
          showToast('Scheme removed from catalog.');
          await refreshAll();
        } else {
          showToast(res.error?.message || 'Failed to delete scheme.', 'error');
        }
      });
    });
  }

  function openSchemeModal(scheme) {
    const isEdit = !!scheme;
    document.getElementById('schemeModalTitle').textContent = isEdit ? `Edit Scheme: ${scheme.name}` : 'Add New Scheme';
    document.getElementById('sfIsEdit').value = isEdit ? '1' : '0';
    const idEl = document.getElementById('sfId');
    idEl.value = scheme?.id || '';
    idEl.readOnly = isEdit;
    document.getElementById('sfCode').value = scheme?.code || '';
    document.getElementById('sfName').value = scheme?.name || '';
    document.getElementById('sfNameHi').value = scheme?.nameHi || '';
    document.getElementById('sfCategory').value = scheme?.category || 'Income Support & Pension';
    document.getElementById('sfIssuingBody').value = scheme?.issuingBody || '';
    document.getElementById('sfSubsidy').value = scheme?.subsidyHighlight || '';
    document.getElementById('sfBadge').value = scheme?.badge || 'Official Scheme';
    document.getElementById('sfSummary').value = scheme?.summary || scheme?.tagline || '';
    document.getElementById('sfSummaryHi').value = scheme?.summaryHi || scheme?.taglineHi || '';
    document.getElementById('sfBenefits').value = arrayToLines(scheme?.benefits);
    document.getElementById('sfEligibility').value = arrayToLines(scheme?.eligibility);
    document.getElementById('sfDocuments').value = arrayToLines(scheme?.documents);
    document.getElementById('sfOfficialUrl').value = scheme?.officialUrl || 'https://agriwelfare.gov.in';
    document.getElementById('sfApplyUrl').value = scheme?.applyUrl || '';
    document.getElementById('sfMinLand').value = scheme?.minLand ?? 0;
    document.getElementById('sfMaxLand').value = scheme?.maxLand ?? 999;
    document.getElementById('sfDeadline').value = scheme?.deadline || 'Open Year-Round';
    document.getElementById('sfLastVerified').value = scheme?.lastVerified || 'December 2026';
    document.getElementById('sfIsActive').checked = scheme ? scheme.isActive !== false : true;
    openModal('schemeModal');
  }

  async function handleSchemeSubmit(e) {
    e.preventDefault();
    const isEdit = document.getElementById('sfIsEdit').value === '1';
    const payload = {
      id: document.getElementById('sfId').value.trim(),
      code: document.getElementById('sfCode').value.trim(),
      name: document.getElementById('sfName').value.trim(),
      nameHi: document.getElementById('sfNameHi').value.trim() || document.getElementById('sfName').value.trim(),
      category: document.getElementById('sfCategory').value.trim(),
      issuingBody: document.getElementById('sfIssuingBody').value.trim(),
      subsidyHighlight: document.getElementById('sfSubsidy').value.trim(),
      badge: document.getElementById('sfBadge').value.trim(),
      summary: document.getElementById('sfSummary').value.trim(),
      tagline: document.getElementById('sfSummary').value.trim(),
      summaryHi: document.getElementById('sfSummaryHi').value.trim(),
      taglineHi: document.getElementById('sfSummaryHi').value.trim(),
      benefits: linesToArray(document.getElementById('sfBenefits').value),
      eligibility: linesToArray(document.getElementById('sfEligibility').value),
      documents: linesToArray(document.getElementById('sfDocuments').value),
      officialUrl: document.getElementById('sfOfficialUrl').value.trim(),
      applyUrl: document.getElementById('sfApplyUrl').value.trim() || null,
      minLand: parseFloat(document.getElementById('sfMinLand').value || '0'),
      maxLand: parseFloat(document.getElementById('sfMaxLand').value || '999'),
      deadline: document.getElementById('sfDeadline').value.trim(),
      lastVerified: document.getElementById('sfLastVerified').value.trim() || 'December 2026',
      isActive: document.getElementById('sfIsActive').checked
    };

    const res = await KrishiApi.admin.saveScheme(payload, isEdit);
    if (res.success) {
      closeModal('schemeModal');
      showToast(isEdit ? 'Scheme updated successfully.' : 'New scheme added to catalog.');
      await refreshAll();
    } else {
      showToast(res.error?.message || 'Failed to save scheme.', 'error');
    }
  }

  // -------------------------------------------------------------------------
  // Loans Table & Modal
  // -------------------------------------------------------------------------
  function renderLoansTable() {
    const tbody = document.getElementById('adminLoansBody');
    if (!tbody) return;
    const q = (document.getElementById('adminLoanSearch')?.value || '').trim().toLowerCase();
    const cat = document.getElementById('adminLoanCatFilter')?.value || 'all';

    const list = allLoans.filter(l => {
      if (cat !== 'all' && l.category !== cat) return false;
      if (q) {
        const hay = `${l.code || ''} ${l.id || ''} ${l.name || ''} ${l.issuingBody || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="admin-empty-cell">No matching loans found.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(l => {
      const active = l.isActive !== false;
      const delKey = `loan:${l.id}`;
      const isConfirming = pendingDeleteKey === delKey;
      return `
        <tr>
          <td><span class="mono-num">${esc(l.code || l.id)}</span></td>
          <td>
            <strong>${esc(l.name)}</strong>
            <div class="admin-cell-sub">${esc(l.issuingBody || '')}</div>
          </td>
          <td><span class="admin-pill">${esc(l.category || 'General')}</span></td>
          <td>${esc(l.subsidyHighlight || l.interestRate || '—')}</td>
          <td>
            <span class="admin-status-badge ${active ? 'active' : 'inactive'}">${active ? 'Active' : 'Archived'}</span>
          </td>
          <td class="admin-actions-cell">
            <button type="button" class="admin-btn-sm" data-edit-loan="${esc(l.id)}">Edit</button>
            <button type="button" class="admin-btn-sm" data-toggle-loan="${esc(l.id)}">${active ? 'Archive' : 'Publish'}</button>
            <button type="button" class="admin-btn-sm danger" data-delete-loan="${esc(l.id)}">${isConfirming ? 'Confirm?' : 'Delete'}</button>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('[data-edit-loan]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = allLoans.find(x => x.id === btn.getAttribute('data-edit-loan'));
        if (item) openLoanModal(item);
      });
    });

    tbody.querySelectorAll('[data-toggle-loan]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const item = allLoans.find(x => x.id === btn.getAttribute('data-toggle-loan'));
        if (!item) return;
        const nextActive = item.isActive === false;
        const res = await KrishiApi.admin.saveLoan({ id: item.id, isActive: nextActive }, true);
        if (res.success) {
          showToast(`Loan "${item.name}" ${nextActive ? 'published' : 'archived'}.`);
          await refreshAll();
        }
      });
    });

    tbody.querySelectorAll('[data-delete-loan]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-delete-loan');
        const key = `loan:${id}`;
        if (pendingDeleteKey !== key) {
          pendingDeleteKey = key;
          renderLoansTable();
          return;
        }
        pendingDeleteKey = null;
        await KrishiApi.admin.deleteLoan(id);
        showToast('Loan removed from catalog.');
        await refreshAll();
      });
    });
  }

  function openLoanModal(loan) {
    const isEdit = !!loan;
    document.getElementById('loanModalTitle').textContent = isEdit ? `Edit Loan: ${loan.name}` : 'Add New Agricultural Loan';
    document.getElementById('lfIsEdit').value = isEdit ? '1' : '0';
    const idEl = document.getElementById('lfId');
    idEl.value = loan?.id || '';
    idEl.readOnly = isEdit;
    document.getElementById('lfCode').value = loan?.code || '';
    document.getElementById('lfName').value = loan?.name || '';
    document.getElementById('lfNameHi').value = loan?.nameHi || '';
    document.getElementById('lfCategory').value = loan?.category || 'Crop & Working Capital';
    document.getElementById('lfIssuingBody').value = loan?.issuingBody || '';
    document.getElementById('lfInterestRate').value = loan?.interestRate || '';
    document.getElementById('lfMaxAmount').value = loan?.maxLoanAmount || '';
    document.getElementById('lfSubsidy').value = loan?.subsidyHighlight || '';
    document.getElementById('lfCollateral').value = loan?.collateral || '';
    document.getElementById('lfTagline').value = loan?.tagline || '';
    document.getElementById('lfEligibility').value = arrayToLines(loan?.eligibility);
    document.getElementById('lfDocuments').value = arrayToLines(loan?.documents);
    document.getElementById('lfOfficialUrl').value = loan?.officialUrl || 'https://www.jansamarth.in';
    document.getElementById('lfIsActive').checked = loan ? loan.isActive !== false : true;
    openModal('loanModal');
  }

  async function handleLoanSubmit(e) {
    e.preventDefault();
    const isEdit = document.getElementById('lfIsEdit').value === '1';
    const payload = {
      id: document.getElementById('lfId').value.trim(),
      code: document.getElementById('lfCode').value.trim(),
      name: document.getElementById('lfName').value.trim(),
      nameHi: document.getElementById('lfNameHi').value.trim() || document.getElementById('lfName').value.trim(),
      category: document.getElementById('lfCategory').value.trim(),
      issuingBody: document.getElementById('lfIssuingBody').value.trim(),
      interestRate: document.getElementById('lfInterestRate').value.trim(),
      maxLoanAmount: document.getElementById('lfMaxAmount').value.trim(),
      subsidyHighlight: document.getElementById('lfSubsidy').value.trim(),
      collateral: document.getElementById('lfCollateral').value.trim(),
      tagline: document.getElementById('lfTagline').value.trim(),
      eligibility: linesToArray(document.getElementById('lfEligibility').value),
      documents: linesToArray(document.getElementById('lfDocuments').value),
      officialUrl: document.getElementById('lfOfficialUrl').value.trim(),
      isActive: document.getElementById('lfIsActive').checked
    };

    const res = await KrishiApi.admin.saveLoan(payload, isEdit);
    if (res.success) {
      closeModal('loanModal');
      showToast(isEdit ? 'Loan updated successfully.' : 'New loan added to catalog.');
      await refreshAll();
    } else {
      showToast(res.error?.message || 'Failed to save loan.', 'error');
    }
  }

  // -------------------------------------------------------------------------
  // Users & Privileges
  // -------------------------------------------------------------------------
  function renderUsersTable() {
    const tbody = document.getElementById('adminUsersBody');
    if (!tbody) return;
    const q = (document.getElementById('adminUserSearch')?.value || '').trim().toLowerCase();
    const current = KrishiApi.getCurrentUser();

    const list = allUsers.filter(u => {
      if (!q) return true;
      const hay = `${u.fullName || ''} ${u.email || ''} ${u.mobile || ''} ${u.role || ''}`.toLowerCase();
      return hay.includes(q);
    });

    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="admin-empty-cell">No users found.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(u => {
      const isSelf = current && String(current.id) === String(u.id);
      const isAdminRole = u.role === 'ADMIN';
      const active = u.isActive !== false;
      return `
        <tr>
          <td>
            <strong>${esc(u.fullName)}</strong>
            ${isSelf ? '<span class="admin-pill" style="margin-left:6px;">You</span>' : ''}
          </td>
          <td>
            <div>${esc(u.email || '—')}</div>
            <div class="admin-cell-sub">${esc(u.mobile || '')}</div>
          </td>
          <td>${esc(u.state || '—')}</td>
          <td>
            <span class="admin-status-badge ${isAdminRole ? 'admin-role' : 'farmer-role'}">${esc(u.role || 'FARMER')}</span>
          </td>
          <td>
            <span class="admin-status-badge ${active ? 'active' : 'inactive'}">${active ? 'Active' : 'Suspended'}</span>
          </td>
          <td class="admin-actions-cell">
            <button type="button" class="admin-btn-sm" data-toggle-role="${esc(u.id)}" ${isSelf ? 'disabled title="Cannot demote yourself"' : ''}>
              ${isAdminRole ? 'Make Farmer' : 'Make Admin'}
            </button>
            <button type="button" class="admin-btn-sm ${active ? 'danger' : ''}" data-toggle-user-active="${esc(u.id)}" ${isSelf ? 'disabled title="Cannot suspend yourself"' : ''}>
              ${active ? 'Suspend' : 'Activate'}
            </button>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('[data-toggle-role]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const uid = btn.getAttribute('data-toggle-role');
        const u = allUsers.find(x => String(x.id) === String(uid));
        if (!u) return;
        const nextRole = u.role === 'ADMIN' ? 'FARMER' : 'ADMIN';
        const res = await KrishiApi.admin.updateUser(uid, { role: nextRole });
        if (res.success) {
          showToast(`Updated ${u.fullName}'s role to ${nextRole}.`);
          await refreshAll();
        } else {
          showToast(res.error?.message || 'Failed to update role.', 'error');
        }
      });
    });

    tbody.querySelectorAll('[data-toggle-user-active]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const uid = btn.getAttribute('data-toggle-user-active');
        const u = allUsers.find(x => String(x.id) === String(uid));
        if (!u) return;
        const nextActive = u.isActive === false;
        const res = await KrishiApi.admin.updateUser(uid, { isActive: nextActive });
        if (res.success) {
          showToast(`${u.fullName}'s account ${nextActive ? 'activated' : 'suspended'}.`);
          await refreshAll();
        } else {
          showToast(res.error?.message || 'Failed to update account status.', 'error');
        }
      });
    });
  }

  async function handleUserSubmit(e) {
    e.preventDefault();
    const payload = {
      fullName: document.getElementById('ufName').value.trim(),
      email: document.getElementById('ufEmail').value.trim(),
      mobile: document.getElementById('ufMobile').value.trim(),
      state: document.getElementById('ufState').value.trim(),
      role: document.getElementById('ufRole').value,
      password: document.getElementById('ufPassword').value
    };
    const res = await KrishiApi.admin.createUser(payload);
    if (res.success) {
      closeModal('userModal');
      showToast(`Created ${payload.role} account for ${payload.fullName}.`);
      await refreshAll();
    } else {
      showToast(res.error?.message || 'Failed to create account.', 'error');
    }
  }

  // -------------------------------------------------------------------------
  // Applications & Audit Logs
  // -------------------------------------------------------------------------
  function renderApplicationsTable() {
    const tbody = document.getElementById('adminAppsBody');
    if (!tbody) return;
    if (!allApps.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="admin-empty-cell">No farmer applications tracked yet.</td></tr>';
      return;
    }

    const statuses = ['NOT_STARTED', 'DOCUMENTS_PENDING', 'APPLIED', 'APPROVED', 'REJECTED'];
    tbody.innerHTML = allApps.map(a => `
      <tr>
        <td>
          <strong>${esc(a.farmerName || 'Farmer')}</strong>
          <div class="admin-cell-sub">${esc(a.email || a.mobile || '')}</div>
        </td>
        <td>${esc(a.schemeName || a.schemeId)}</td>
        <td>
          <select class="admin-select" style="padding:4px 8px; font-size:0.8rem;" data-app-status="${esc(a.id)}">
            ${statuses.map(st => `<option value="${st}" ${a.status === st ? 'selected' : ''}>${st}</option>`).join('')}
          </select>
        </td>
        <td>
          <button type="button" class="admin-btn-sm" data-save-app="${esc(a.id)}">Save</button>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('[data-save-app]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const appId = btn.getAttribute('data-save-app');
        const sel = tbody.querySelector(`[data-app-status="${appId}"]`);
        if (!sel) return;
        const res = await KrishiApi.admin.updateApplication(appId, sel.value);
        if (res.success) {
          showToast('Application status updated.');
        } else {
          showToast(res.error?.message || 'Failed to update application.', 'error');
        }
      });
    });
  }

  function renderAuditLogs(logs) {
    const listEl = document.getElementById('adminAuditList');
    if (!listEl) return;
    if (!Array.isArray(logs) || !logs.length) {
      listEl.innerHTML = '<p class="admin-muted">No recent security or admin events recorded yet.</p>';
      return;
    }
    listEl.innerHTML = logs.map(l => `
      <div class="admin-audit-item">
        <div>
          <strong class="mono-num" style="font-size:0.8rem;">${esc(l.event)}</strong>
          <div class="admin-cell-sub">${esc(l.userName || l.email || 'System')} · ${esc(l.ip || '')}</div>
        </div>
        <span class="admin-cell-sub">${l.createdAt ? esc(new Date(l.createdAt).toLocaleString()) : ''}</span>
      </div>
    `).join('');
  }

  // -------------------------------------------------------------------------
  // Site Settings
  // -------------------------------------------------------------------------
  function populateSettingsForm(data) {
    document.getElementById('settingAnnouncement').value = data.announcementText || '';
    document.getElementById('settingAnnouncementType').value = data.announcementType || 'info';
    document.getElementById('settingVerifiedLabel').value = data.verifiedLabel || 'Directory Data · Updated December 2026';
    document.getElementById('settingHelplinePhone').value = data.helplinePhone || '1800-180-1551';
    document.getElementById('settingHelplineEmail').value = data.helplineEmail || 'support@krishisetu.in';
  }

  async function handleSettingsSubmit(e) {
    e.preventDefault();
    const payload = {
      announcementText: document.getElementById('settingAnnouncement').value.trim(),
      announcementType: document.getElementById('settingAnnouncementType').value,
      verifiedLabel: document.getElementById('settingVerifiedLabel').value.trim(),
      helplinePhone: document.getElementById('settingHelplinePhone').value.trim(),
      helplineEmail: document.getElementById('settingHelplineEmail').value.trim()
    };
    const res = await KrishiApi.admin.saveSettings(payload);
    if (res.success) {
      showToast('Global portal settings saved.');
    } else {
      showToast(res.error?.message || 'Failed to save settings.', 'error');
    }
  }
})();
