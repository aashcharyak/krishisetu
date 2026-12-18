/**
 * KrishiSetu - Agricultural Loans Controller
 * Completely isolated from Schemes AppState while sharing krishi_lang,
 * KrishiApi auth/fallback, and KrishiAI integration.
 */

function safeLoanStorageJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw || raw === 'undefined' || raw === 'null') return fallback;
    return JSON.parse(raw);
  } catch (e) {
    return fallback;
  }
}

const LoanAppState = {
  activeCategory: 'all',
  searchQuery: '',
  authorityFilter: 'all',
  sortBy: 'relevant',
  savedLoanIds: safeLoanStorageJson('krishi_saved_loans', []),
  compareLoanIds: safeLoanStorageJson('krishi_compare_loans', []),
  loanTracker: safeLoanStorageJson('krishi_loan_tracker', {})
};

const LOAN_TRANSLATIONS = {
  en: {
    navExploreLoans: "Explore Loans",
    navLoanCompare: "Compare Loans",
    breadcrumbLoans: "Explore Loans",
    loansPageTitle: "Verified Farmer & Agricultural Loans",
    loansPageDesc: "Compare 17+ verified central, NABARD, RBI, and PSU bank agricultural loans with interest subvention rates, collateral-free limits, step-by-step application procedures, and official portal links.",
    loanSearchPlaceholder: "Filter by loan name, bank, purpose, keyword...",
    lenderAll: "All Lenders",
    lenderCentral: "Central Govt / JanSamarth",
    lenderNabard: "NABARD / RBI",
    lenderPsu: "Public Sector Banks",
    sortRelevant: "Most Relevant",
    sortInterest: "Lowest Interest / Subsidized First",
    sortCollateral: "Collateral-Free First",
    sortAlpha: "Alphabetical (A-Z)",
    modalProcedureTitle: "How to Apply — Step-by-Step Guide",
    loanSnapInterest: "Interest Rate",
    loanSnapMax: "Max Loan Amount",
    loanSnapCollateral: "Collateral",
    loanSnapTenure: "Repayment Tenure",
    loanCompareBarLabel: "Compare Loans",
    loanCompareBarBtn: "Compare Side-by-Side →",
    loanEligPageTitle: "Agricultural Credit & Loan Eligibility Finder",
    loanEligPageDesc: "Answer 4 quick questions about your landholding, credit purpose, and collateral preference to discover matching subsidized farm loans.",
    loanWizStep1: "Location & Land",
    loanWizStep2: "Loan Purpose",
    loanWizStep3: "Borrower Profile",
    loanWizStep4: "Matched Loans",
    loanComparePageTitle: "Side-by-Side Agricultural Loan Comparison",
    loanComparePageDesc: "Evaluate up to 3 agricultural loans across interest rates, maximum loan limits, collateral rules, repayment tenures, and required documents.",
    dashSavedLoansTitle: "Saved Agricultural Loans & Credit Pipeline",
    dashSavedLoansDesc: "Track your shortlisted agricultural loans independently from welfare schemes."
  },
  hi: {
    navExploreLoans: "कृषि ऋण खोजें",
    navLoanCompare: "ऋण तुलना",
    breadcrumbLoans: "कृषि ऋण खोजें",
    loansPageTitle: "सत्यापित किसान एवं कृषि ऋण निर्देशिका",
    loansPageDesc: "ब्याज अनुदान दरों, बिना गारंटी सीमा, चरण-दर-चरण आवेदन प्रक्रिया और आधिकारिक पोर्टल लिंक के साथ 17+ सत्यापित सरकारी, नाबार्ड, आरबीआई और बैंक कृषि ऋणों की तुलना करें।",
    loanSearchPlaceholder: "ऋण का नाम, बैंक, उद्देश्य या कीवर्ड खोजें...",
    lenderAll: "सभी ऋणदाता",
    lenderCentral: "केंद्र सरकार / जनसमर्थ",
    lenderNabard: "नाबार्ड / आरबीआई",
    lenderPsu: "सार्वजनिक क्षेत्र के बैंक",
    sortRelevant: "सबसे प्रासंगिक",
    sortInterest: "न्यूनतम ब्याज / अनुदान प्रथम",
    sortCollateral: "बिना गारंटी ऋण प्रथम",
    sortAlpha: "वर्णमाला क्रम (A-Z)",
    modalProcedureTitle: "आवेदन करने की चरण-दर-चरण प्रक्रिया",
    loanSnapInterest: "ब्याज दर",
    loanSnapMax: "अधिकतम ऋण सीमा",
    loanSnapCollateral: "गारंटी / संपार्श्विक",
    loanSnapTenure: "पुनर्भुगतान अवधि",
    loanCompareBarLabel: "ऋण तुलना",
    loanCompareBarBtn: "आमने-सामने तुलना करें →",
    loanEligPageTitle: "कृषि ऋण एवं क्रेडिट पात्रता खोजक",
    loanEligPageDesc: "अपनी भूमि, ऋण उद्देश्य और गारंटी प्राथमिकता के आधार पर उपयुक्त रियायती कृषि ऋण खोजने के लिए 4 सरल प्रश्नों के उत्तर दें।",
    loanWizStep1: "स्थान एवं भूमि",
    loanWizStep2: "ऋण उद्देश्य",
    loanWizStep3: "उधारकर्ता प्रोफ़ाइल",
    loanWizStep4: "उपयुक्त ऋण",
    loanComparePageTitle: "कृषि ऋणों की आमने-सामने तुलना",
    loanComparePageDesc: "ब्याज दर, अधिकतम सीमा, गारंटी नियम, अवधि और आवश्यक दस्तावेजों के आधार पर अधिकतम 3 कृषि ऋणों का मूल्यांकन करें।",
    dashSavedLoansTitle: "सहेजे गए कृषि ऋण एवं आवेदन स्थिति",
    dashSavedLoansDesc: "कल्याणकारी योजनाओं से अलग अपने पसंदीदा कृषि ऋणों की प्रगति ट्रैक करें।"
  }
};

function getLoanLang() {
  return localStorage.getItem('krishi_lang') || 'en';
}

function applyLoanTranslations() {
  const lang = getLoanLang();
  const dict = LOAN_TRANSLATIONS[lang] || LOAN_TRANSLATIONS.en;

  document.querySelectorAll('[data-loan-i18n]').forEach(el => {
    const key = el.getAttribute('data-loan-i18n');
    if (dict[key]) el.textContent = dict[key];
  });

  document.querySelectorAll('[data-loan-i18n-placeholder]').forEach(el => {
    const key = el.getAttribute('data-loan-i18n-placeholder');
    if (dict[key]) el.setAttribute('placeholder', dict[key]);
  });
}

function showLoanToast(message) {
  if (typeof window.showToast === 'function') {
    window.showToast(message);
    return;
  }
  alert(message);
}

// =========================================================================
// 1. Catalog Page (loans.html)
// =========================================================================

function renderLoanCategoryChips() {
  const container = document.getElementById('loanCategoryChips');
  if (!container || typeof LOAN_CATEGORIES === 'undefined') return;
  const isHi = getLoanLang() === 'hi';

  container.innerHTML = LOAN_CATEGORIES.map(cat => `
    <li>
      <button class="chip-btn ${LoanAppState.activeCategory === cat.id ? 'active' : ''}"
              onclick="setLoanCategory('${cat.id}')">
        <span class="chip-icon">${cat.icon}</span>
        <span>${isHi ? cat.nameHi : cat.name}</span>
      </button>
    </li>
  `).join('');
}

function setLoanCategory(catId) {
  LoanAppState.activeCategory = catId;
  renderLoanCategoryChips();
  renderLoansCatalog();
}

function isCollateralFreeLoan(loan) {
  const c = (loan.collateral || '').toLowerCase();
  return c.includes('collateral-free') || c.includes('no extra collateral') || c.includes('no collateral') || c.includes('zero land title');
}

function isSubsidizedLoan(loan) {
  const t = ((loan.interestRate || '') + ' ' + (loan.subsidyHighlight || '')).toLowerCase();
  return t.includes('4%') || t.includes('subvention') || t.includes('subsidy') || t.includes('cfa');
}

function renderLoansCatalog() {
  const grid = document.getElementById('loansGrid');
  const countEl = document.getElementById('loanResultsCount');
  if (!grid || typeof LOANS_DATA === 'undefined') return;

  const isHi = getLoanLang() === 'hi';
  const query = LoanAppState.searchQuery.toLowerCase().trim();

  let filtered = LOANS_DATA.filter(loan => {
    const matchCat = LoanAppState.activeCategory === 'all' || loan.category === LoanAppState.activeCategory;

    let matchAuth = true;
    const body = (loan.issuingBody || '').toLowerCase();
    if (LoanAppState.authorityFilter === 'central') {
      matchAuth = body.includes('moa&fw') || body.includes('mofpi') || body.includes('mnre') || body.includes('dahd') || body.includes('jansamarth') || body.includes('wdra') || body.includes('dfs');
    } else if (LoanAppState.authorityFilter === 'nabard') {
      matchAuth = body.includes('nabard') || body.includes('rbi');
    } else if (LoanAppState.authorityFilter === 'psu') {
      matchAuth = body.includes('bank of baroda') || body.includes('state bank of india') || body.includes('psu bank');
    }

    let matchQuery = true;
    if (query) {
      matchQuery =
        loan.name.toLowerCase().includes(query) ||
        (loan.nameHi && loan.nameHi.toLowerCase().includes(query)) ||
        (loan.code && loan.code.toLowerCase().includes(query)) ||
        (loan.tagline && loan.tagline.toLowerCase().includes(query)) ||
        (loan.issuingBody && loan.issuingBody.toLowerCase().includes(query)) ||
        (loan.category && loan.category.toLowerCase().includes(query)) ||
        (loan.interestRate && loan.interestRate.toLowerCase().includes(query)) ||
        (loan.keywords && loan.keywords.some(k => k.toLowerCase().includes(query)));
    }

    return matchCat && matchAuth && matchQuery;
  });

  if (LoanAppState.sortBy === 'interest') {
    filtered.sort((a, b) => (isSubsidizedLoan(b) ? 1 : 0) - (isSubsidizedLoan(a) ? 1 : 0));
  } else if (LoanAppState.sortBy === 'collateral') {
    filtered.sort((a, b) => (isCollateralFreeLoan(b) ? 1 : 0) - (isCollateralFreeLoan(a) ? 1 : 0));
  } else if (LoanAppState.sortBy === 'alpha') {
    filtered.sort((a, b) => (isHi ? a.nameHi : a.name).localeCompare(isHi ? b.nameHi : b.name));
  }

  if (countEl) {
    countEl.innerHTML = isHi
      ? `<strong>${filtered.length}</strong> सत्यापित कृषि ऋण प्रदर्शित`
      : `Showing <strong>${filtered.length}</strong> verified agricultural loans`;
  }

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 48px; background: #FAF8F2; border-radius: 12px; border: 1px dashed var(--color-surface-border);">
        <p style="font-size: 1.15rem; font-weight: 600; color: var(--color-primary); margin-bottom: 8px;">
          ${isHi ? 'कोई कृषि ऋण नहीं मिला।' : 'No matching agricultural loans found.'}
        </p>
        <p style="color: var(--color-ink-muted); margin-bottom: 16px;">
          ${isHi ? 'कृपया खोज शब्द बदलें या सभी ऋण चुनें।' : 'Try clearing your search or selecting "All Loans".'}
        </p>
        <button class="btn-primary" onclick="resetLoanFilters()">
          ${isHi ? 'सभी फ़िल्टर साफ़ करें' : 'Reset All Filters'}
        </button>
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered.map(loan => {
    const isSaved = LoanAppState.savedLoanIds.includes(loan.id);
    const isCompared = LoanAppState.compareLoanIds.includes(loan.id);
    const colFree = isCollateralFreeLoan(loan);

    return `
      <div class="scheme-card" id="loan-card-${loan.id}">
        <div class="card-meta-top">
          <span class="scheme-code-badge">${loan.code}</span>
          <div style="display: flex; align-items: center; gap: 8px;">
            <span class="badge-pill ${isSubsidizedLoan(loan) ? 'dbt' : 'general'}">${loan.badge}</span>
            <button class="bookmark-btn ${isSaved ? 'saved' : ''}"
                    title="${isSaved ? (isHi ? 'सहेजे गए से हटाएं' : 'Remove from saved loans') : (isHi ? 'ऋण सहेजें' : 'Save loan')}"
                    onclick="toggleSaveLoan('${loan.id}', event)">
              ${isSaved ? '❤️' : '🤍'}
            </button>
          </div>
        </div>

        <h3 class="scheme-title" onclick="openLoanDetail('${loan.id}')">
          ${isHi ? loan.nameHi : loan.name}
        </h3>

        <div class="scheme-ministry">
          🏦 ${isHi ? loan.issuingBodyHi : loan.issuingBody}
        </div>

        <p class="scheme-tagline">
          ${isHi ? loan.taglineHi : loan.tagline}
        </p>

        <div class="subsidy-box">
          <div class="subsidy-label">${isHi ? 'ब्याज दर / मुख्य अनुदान' : 'Interest Rate / Benefit'}</div>
          <div class="subsidy-value">${isHi ? (loan.subsidyHighlightHi || loan.subsidyHighlight) : loan.subsidyHighlight}</div>
        </div>

        <div class="loan-quick-tags">
          <span class="loan-quick-tag">💰 ${isHi ? 'सीमा:' : 'Limit:'} ${(isHi ? (loan.maxLoanAmountHi || loan.maxLoanAmount) : loan.maxLoanAmount).split(';')[0].slice(0, 42)}</span>
          <span class="loan-quick-tag ${colFree ? 'collateral-free' : ''}">
            ${colFree ? (isHi ? '🔓 बिना गारंटी विकल्प' : '🔓 Collateral-Free Option') : (isHi ? '🔒 सुरक्षा नियम लागू' : '🔒 Security Norms Apply')}
          </span>
        </div>

        <div class="card-footer">
          <div class="card-footer-primary">
            <button class="card-view-btn" onclick="openLoanDetail('${loan.id}')">
              <span>${isHi ? 'विवरण व चरण' : 'View Steps'}</span> →
            </button>
            <a href="${loan.applyUrl || loan.officialUrl}" target="_blank" rel="noopener noreferrer"
               class="card-apply-btn" onclick="event.stopPropagation()">
              <span>${isHi ? 'आवेदन ↗' : 'Apply ↗'}</span>
            </a>
          </div>
          <div class="card-footer-secondary">
            <a href="${loan.sourceUrl || loan.officialUrl}" target="_blank" rel="noopener noreferrer"
               class="card-proof-btn" onclick="event.stopPropagation()">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
              <span>${isHi ? 'दिशानिर्देश ↗' : 'Guidelines ↗'}</span>
            </a>
            <label class="card-compare-chk" title="${isHi ? 'तुलना करें' : 'Compare side by side'}">
              <input type="checkbox" ${isCompared ? 'checked' : ''}
                     onchange="toggleCompareLoan('${loan.id}', this.checked)">
              <span>${isHi ? 'तुलना' : 'Compare'}</span>
            </label>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function resetLoanFilters() {
  LoanAppState.activeCategory = 'all';
  LoanAppState.searchQuery = '';
  LoanAppState.authorityFilter = 'all';
  LoanAppState.sortBy = 'relevant';
  const s = document.getElementById('loanSearchInput');
  const a = document.getElementById('loanAuthorityFilter');
  const sort = document.getElementById('loanSortBy');
  if (s) s.value = '';
  if (a) a.value = 'all';
  if (sort) sort.value = 'relevant';
  renderLoanCategoryChips();
  renderLoansCatalog();
}

// =========================================================================
// 2. Save / Bookmark Loans (krishi_saved_loans)
// =========================================================================

async function toggleSaveLoan(loanId, event) {
  if (event) event.stopPropagation();
  const isHi = getLoanLang() === 'hi';
  const idx = LoanAppState.savedLoanIds.indexOf(loanId);

  if (idx === -1) {
    LoanAppState.savedLoanIds.push(loanId);
    if (!LoanAppState.loanTracker[loanId]) {
      LoanAppState.loanTracker[loanId] = 'not_started';
    }
    if (typeof KrishiApi !== 'undefined' && KrishiApi.saveLoan) {
      await KrishiApi.saveLoan(loanId).catch(() => null);
    }
    showLoanToast(isHi ? 'कृषि ऋण आपके डैशबोर्ड में सहेजा गया!' : 'Loan saved to your Dashboard!');
  } else {
    LoanAppState.savedLoanIds.splice(idx, 1);
    if (typeof KrishiApi !== 'undefined' && KrishiApi.removeSavedLoan) {
      await KrishiApi.removeSavedLoan(loanId).catch(() => null);
    }
    showLoanToast(isHi ? 'ऋण सहेजे गए से हटाया गया।' : 'Loan removed from saved list.');
  }

  localStorage.setItem('krishi_saved_loans', JSON.stringify(LoanAppState.savedLoanIds));
  localStorage.setItem('krishi_loan_tracker', JSON.stringify(LoanAppState.loanTracker));

  renderLoansCatalog();
  renderDashboardSavedLoans();
}

// =========================================================================
// 3. Loan Detail Modal, TTS & Printable Checklist
// =========================================================================

function openLoanDetail(loanId) {
  if (typeof LOANS_DATA === 'undefined') return;
  const loan = LOANS_DATA.find(l => l.id === loanId || l.code === loanId);
  if (!loan) return;

  const modal = document.getElementById('loanDetailModal');
  if (!modal) {
    window.location.href = `loans.html?loan=${encodeURIComponent(loan.id)}`;
    return;
  }

  const isHi = getLoanLang() === 'hi';
  const isSaved = LoanAppState.savedLoanIds.includes(loan.id);

  document.getElementById('loanModalCode').textContent = loan.code;
  document.getElementById('loanModalTitle').textContent = isHi ? loan.nameHi : loan.name;
  document.getElementById('loanModalAuthority').textContent = isHi ? loan.issuingBodyHi : loan.issuingBody;
  document.getElementById('loanModalTagline').textContent = isHi ? loan.taglineHi : loan.tagline;
  document.getElementById('loanModalSubsidyHighlight').textContent = isHi ? (loan.subsidyHighlightHi || loan.subsidyHighlight) : loan.subsidyHighlight;

  // 4-cell Loan Snapshot Bar
  document.getElementById('loanModalInterest').textContent = isHi ? (loan.interestRateHi || loan.interestRate) : loan.interestRate;
  document.getElementById('loanModalMaxAmount').textContent = isHi ? (loan.maxLoanAmountHi || loan.maxLoanAmount) : loan.maxLoanAmount;
  document.getElementById('loanModalCollateral').textContent = isHi ? (loan.collateralHi || loan.collateral) : loan.collateral;
  document.getElementById('loanModalTenure').textContent = isHi ? (loan.repaymentTenureHi || loan.repaymentTenure) : loan.repaymentTenure;

  // Benefits
  const benefits = isHi && loan.benefitsHi ? loan.benefitsHi : loan.benefits;
  document.getElementById('loanModalBenefitsList').innerHTML = benefits.map(b => `
    <li style="margin-bottom: 8px; color: var(--color-ink-muted);">
      <strong style="color: var(--color-primary);">✓</strong> ${b}
    </li>
  `).join('');

  // Eligibility
  const elig = isHi && loan.eligibilityHi ? loan.eligibilityHi : loan.eligibility;
  document.getElementById('loanModalEligibilityList').innerHTML = elig.map(e => `
    <li style="margin-bottom: 8px; color: var(--color-ink-muted);">
      <strong style="color: var(--color-primary);">•</strong> ${e}
    </li>
  `).join('');
  document.getElementById('loanModalTargetBeneficiary').textContent = isHi ? (loan.targetBeneficiaryHi || loan.targetBeneficiary) : loan.targetBeneficiary;

  // Documents Checklist
  const docs = isHi && loan.documentsHi ? loan.documentsHi : loan.documents;
  document.getElementById('loanModalDocumentsList').innerHTML = docs.map((doc, idx) => `
    <label class="doc-check-item">
      <input type="checkbox" id="loan_doc_check_${idx}">
      <span>${doc}</span>
    </label>
  `).join('');

  // Procedure Timeline
  const proc = isHi && loan.procedureHi ? loan.procedureHi : loan.procedure;
  document.getElementById('loanModalProcedureTimeline').innerHTML = proc.map(p => `
    <div class="procedure-step-item">
      <div class="procedure-step-badge">${p.step}</div>
      <div class="procedure-step-content">
        <span class="procedure-step-kicker">${isHi ? 'चरण ' + p.step : 'STEP ' + p.step}</span>
        <h5>${p.title}</h5>
        <p>${p.desc}</p>
      </div>
    </div>
  `).join('');

  // Official Documents
  const docsSec = document.getElementById('loanModalOfficialDocsSection');
  const docsGrid = document.getElementById('loanModalOfficialDocsList');
  if (docsSec && docsGrid && loan.officialDocuments && loan.officialDocuments.length) {
    docsSec.style.display = 'block';
    docsGrid.innerHTML = loan.officialDocuments.map(doc => `
      <a href="${doc.url}" target="_blank" rel="noopener noreferrer" class="official-doc-card">
        <div class="doc-icon">📄</div>
        <div class="doc-info">
          <div class="doc-title">${doc.title}</div>
          <div class="doc-meta">${doc.source} · ${doc.year}${doc.type ? ` · ${doc.type.toLowerCase() === 'pdf' ? 'PDF' : doc.type}` : ''}</div>
        </div>
        <span class="doc-open-icon">↗</span>
      </a>
    `).join('');
  } else if (docsSec) {
    docsSec.style.display = 'none';
  }

  document.getElementById('loanModalLastVerified').textContent = `${isHi ? 'सत्यापित:' : 'Verified:'} ${loan.lastVerified}`;
  const officialLink = document.getElementById('loanModalOfficialLink');
  if (officialLink) {
    officialLink.href = loan.applyUrl || loan.officialUrl;
    officialLink.textContent = isHi ? 'आधिकारिक पोर्टल पर आवेदन करें ↗' : 'Apply on Official Portal ↗';
  }

  const proofLink = document.getElementById('loanModalProofDocLink');
  if (proofLink) {
    proofLink.href = loan.sourceUrl || loan.officialUrl;
  }

  const saveBtn = document.getElementById('loanModalSaveBtn');
  if (saveBtn) {
    saveBtn.innerHTML = isSaved ? `❤️ ${isHi ? 'सहेजा गया' : 'Saved'}` : `🤍 ${isHi ? 'ऋण सहेजें' : 'Save Loan'}`;
    saveBtn.onclick = () => {
      toggleSaveLoan(loan.id);
      openLoanDetail(loan.id);
    };
  }

  const ttsBtn = document.getElementById('loanModalTtsBtn');
  if (ttsBtn) {
    ttsBtn.classList.remove('speaking');
    ttsBtn.innerHTML = `🔊 <span>${isHi ? 'ऋण विवरण सुनें' : 'Read Loan Aloud'}</span>`;
    ttsBtn.onclick = () => toggleLoanTTS(loan);
  }

  const printBtn = document.getElementById('loanModalPrintChecklistBtn');
  if (printBtn) {
    printBtn.onclick = () => printLoanChecklist(loan);
  }

  const askAiBtn = document.getElementById('loanModalAskAiBtn');
  if (askAiBtn) {
    askAiBtn.onclick = () => {
      closeLoanModal();
      if (window.KrishiAI) {
        window.KrishiAI.openWithContext(loan);
      }
    };
  }

  modal.classList.add('active');
}

function closeLoanModal() {
  const modal = document.getElementById('loanDetailModal');
  if (modal) modal.classList.remove('active');
  if (window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
}

function toggleLoanTTS(loan) {
  if (!('speechSynthesis' in window)) {
    alert('Speech Synthesis is not supported in this browser.');
    return;
  }
  const ttsBtn = document.getElementById('loanModalTtsBtn');
  const isHi = getLoanLang() === 'hi';

  if (window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();
    if (ttsBtn) {
      ttsBtn.classList.remove('speaking');
      ttsBtn.innerHTML = `🔊 <span>${isHi ? 'ऋण विवरण सुनें' : 'Read Loan Aloud'}</span>`;
    }
    return;
  }

  const docs = isHi && loan.documentsHi ? loan.documentsHi : loan.documents;
  const proc = isHi && loan.procedureHi ? loan.procedureHi : loan.procedure;
  const textToRead = isHi
    ? `${loan.nameHi}। ${loan.taglineHi}। ब्याज दर: ${loan.interestRateHi || loan.interestRate}। अधिकतम सीमा: ${loan.maxLoanAmountHi || loan.maxLoanAmount}। आवश्यक दस्तावेज़: ${docs.join(', ')}। आवेदन प्रक्रिया: ${proc.map(p => p.title).join('। ')}।`
    : `${loan.name}. ${loan.tagline}. Interest rate: ${loan.interestRate}. Maximum loan amount: ${loan.maxLoanAmount}. Required documents: ${docs.join(', ')}. Steps: ${proc.map(p => p.title).join('. ')}.`;

  const utterance = new SpeechSynthesisUtterance(textToRead);
  utterance.lang = isHi ? 'hi-IN' : 'en-IN';
  utterance.rate = 0.95;

  utterance.onstart = () => {
    if (ttsBtn) {
      ttsBtn.classList.add('speaking');
      ttsBtn.innerHTML = `⏹️ <span>${isHi ? 'ऑडियो रोकें' : 'Stop Audio'}</span>`;
    }
  };
  utterance.onend = utterance.onerror = () => {
    if (ttsBtn) {
      ttsBtn.classList.remove('speaking');
      ttsBtn.innerHTML = `🔊 <span>${isHi ? 'ऋण विवरण सुनें' : 'Read Loan Aloud'}</span>`;
    }
  };

  window.speechSynthesis.speak(utterance);
}

function printLoanChecklist(loan) {
  const printWindow = window.open('', '_blank');
  const isHi = getLoanLang() === 'hi';
  const docs = isHi && loan.documentsHi ? loan.documentsHi : loan.documents;

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Loan Document Checklist - ${loan.name}</title>
      <style>
        body { font-family: 'Segoe UI', Arial, sans-serif; padding: 40px; color: #1A1A17; }
        h1 { color: #1F3B2C; margin-bottom: 4px; font-size: 24px; }
        .sub { color: #7A5C3E; font-size: 14px; margin-bottom: 20px; }
        .meta { background: #F6F4EE; padding: 12px 16px; border-radius: 8px; margin-bottom: 24px; font-size: 14px; }
        .checklist-item { display: flex; align-items: center; margin-bottom: 14px; font-size: 16px; }
        .box { width: 22px; height: 22px; border: 2px solid #1F3B2C; border-radius: 4px; margin-right: 14px; }
        .footer { margin-top: 40px; font-size: 12px; color: #888; border-top: 1px solid #ddd; padding-top: 14px; }
      </style>
    </head>
    <body>
      <h1>${isHi ? loan.nameHi : loan.name} (${loan.code})</h1>
      <div class="sub">KrishiSetu Agricultural Loan Document Checklist</div>
      <div class="meta">
        <strong>${isHi ? 'ब्याज दर:' : 'Interest Rate:'}</strong> ${isHi ? (loan.interestRateHi || loan.interestRate) : loan.interestRate}<br>
        <strong>${isHi ? 'अधिकतम सीमा:' : 'Max Amount:'}</strong> ${isHi ? (loan.maxLoanAmountHi || loan.maxLoanAmount) : loan.maxLoanAmount}
      </div>
      <h3>${isHi ? 'आवश्यक दस्तावेज़ों की सूची:' : 'Required Documents Verification Checklist:'}</h3>
      <div style="margin-top: 18px;">
        ${docs.map(d => `<div class="checklist-item"><div class="box"></div><span>${d}</span></div>`).join('')}
      </div>
      <div class="footer">
        Official Portal: <strong>${loan.applyUrl || loan.officialUrl}</strong> | Verified: ${loan.lastVerified}
      </div>
      <script>window.onload = function() { window.print(); }</script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

function handleLoanUrlParam() {
  const params = new URLSearchParams(window.location.search);
  const loanId = params.get('loan');
  if (loanId && document.getElementById('loanDetailModal')) {
    setTimeout(() => openLoanDetail(loanId), 150);
  }
}

// =========================================================================
// 4. Sticky Compare Bar & Compare Page (loan-compare.html)
// =========================================================================

function toggleCompareLoan(loanId, isChecked) {
  const isHi = getLoanLang() === 'hi';
  if (isChecked) {
    if (LoanAppState.compareLoanIds.length >= 3) {
      alert(isHi ? 'आप एक समय में अधिकतम 3 ऋणों की तुलना कर सकते हैं।' : 'You can compare up to 3 loans at a time.');
      renderLoansCatalog();
      return;
    }
    if (!LoanAppState.compareLoanIds.includes(loanId)) {
      LoanAppState.compareLoanIds.push(loanId);
    }
  } else {
    LoanAppState.compareLoanIds = LoanAppState.compareLoanIds.filter(id => id !== loanId);
  }
  localStorage.setItem('krishi_compare_loans', JSON.stringify(LoanAppState.compareLoanIds));
  updateLoanCompareStickyBar();
}

function updateLoanCompareStickyBar() {
  const bar = document.getElementById('loanCompareStickyBar');
  if (!bar || typeof LOANS_DATA === 'undefined') return;

  if (LoanAppState.compareLoanIds.length > 0) {
    bar.classList.add('visible');
    const container = document.getElementById('loanComparePillsContainer');
    if (container) {
      container.innerHTML = LoanAppState.compareLoanIds.map(id => {
        const l = LOANS_DATA.find(x => x.id === id);
        if (!l) return '';
        return `
          <span class="compare-pill-tag">
            ${l.code}
            <span class="remove-compare-btn" onclick="toggleCompareLoan('${id}', false)">✕</span>
          </span>
        `;
      }).join('');
    }
  } else {
    bar.classList.remove('visible');
  }
}

function initLoanComparePage() {
  const container = document.getElementById('loanComparePageMatrix');
  if (!container || typeof LOANS_DATA === 'undefined') return;

  if (LoanAppState.compareLoanIds.length < 2) {
    LoanAppState.compareLoanIds = ['kcc-crop-loan', 'agri-infra-fund', 'pmmy-mudra-allied-agri'];
    localStorage.setItem('krishi_compare_loans', JSON.stringify(LoanAppState.compareLoanIds));
  }
  renderLoanCompareMatrixPage();
}

function updateLoanCompareSlot(slotIdx, loanId) {
  if (!loanId) {
    if (LoanAppState.compareLoanIds.length > slotIdx) {
      LoanAppState.compareLoanIds.splice(slotIdx, 1);
    }
  } else {
    LoanAppState.compareLoanIds[slotIdx] = loanId;
  }
  localStorage.setItem('krishi_compare_loans', JSON.stringify(LoanAppState.compareLoanIds));
  renderLoanCompareMatrixPage();
  updateLoanCompareStickyBar();
}

function renderLoanCompareMatrixPage() {
  const container = document.getElementById('loanComparePageMatrix');
  if (!container || typeof LOANS_DATA === 'undefined') return;

  const isHi = getLoanLang() === 'hi';
  const selected = LoanAppState.compareLoanIds.map(id => LOANS_DATA.find(x => x.id === id)).filter(Boolean);

  container.innerHTML = `
    <div style="margin-bottom: 24px; display: flex; flex-wrap: wrap; gap: 16px; align-items: center; justify-content: space-between; background: var(--color-surface); padding: 18px 22px; border-radius: var(--radius-md); border: 1px solid var(--color-surface-border);">
      <div>
        <h3 style="font-family: var(--font-serif); color: var(--color-primary); margin-bottom: 4px;">
          ${isHi ? 'तुलना के लिए कृषि ऋण चुनें (अधिकतम 3)' : 'Select Agricultural Loans to Compare (Max 3)'}
        </h3>
        <p style="font-size: 0.8125rem; color: var(--color-ink-muted);">
          ${isHi ? 'ब्याज दर, अधिकतम ऋण सीमा, गारंटी नियम और दस्तावेजों की सीधी तुलना करें।' : 'Compare interest subvention, maximum limits, collateral rules, and documents side-by-side.'}
        </p>
      </div>
      <div style="display: flex; flex-wrap: wrap; gap: 10px;">
        ${[0, 1, 2].map(idx => `
          <select onchange="updateLoanCompareSlot(${idx}, this.value)" style="padding: 8px 12px; border-radius: var(--radius-sm); border: 1px solid var(--color-surface-border); background: var(--color-bg); font-size: 0.8125rem; font-family: inherit; font-weight: 500; color: var(--color-ink); max-width: 260px;">
            <option value="">${isHi ? '-- ऋण ' + (idx + 1) + ' चुनें --' : '-- Select Loan ' + (idx + 1) + ' --'}</option>
            ${LOANS_DATA.map(l => `
              <option value="${l.id}" ${selected[idx] && selected[idx].id === l.id ? 'selected' : ''}>
                ${l.code} - ${isHi ? l.nameHi : l.name}
              </option>
            `).join('')}
          </select>
        `).join('')}
      </div>
    </div>

    <div style="background: var(--color-surface); border-radius: var(--radius-lg); border: 1px solid var(--color-surface-border); overflow-x: auto; box-shadow: var(--shadow-sm);">
      <table style="width: 100%; border-collapse: collapse; text-align: left; font-size: 0.875rem;">
        <thead>
          <tr style="background: #F4F1EA; border-bottom: 2px solid var(--color-surface-border);">
            <th style="padding: 16px; width: 20%; color: var(--color-primary); font-size: 0.9375rem;">${isHi ? 'मापदंड' : 'Parameter'}</th>
            ${selected.map(l => `
              <th style="padding: 16px; font-family: var(--font-serif); font-size: 1.05rem; color: var(--color-primary);">
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                  <span>${isHi ? l.nameHi : l.name}</span>
                  <span class="scheme-code-badge">${l.code}</span>
                </div>
              </th>
            `).join('')}
          </tr>
        </thead>
        <tbody>
          <tr style="border-bottom: 1px solid var(--color-surface-border);">
            <td style="padding: 14px 16px; font-weight: 600;">${isHi ? 'ऋणदाता / जारीकर्ता' : 'Lender / Issuing Authority'}</td>
            ${selected.map(l => `<td style="padding: 14px 16px; color: var(--color-secondary); font-weight: 500;">🏦 ${isHi ? l.issuingBodyHi : l.issuingBody}</td>`).join('')}
          </tr>
          <tr style="border-bottom: 1px solid var(--color-surface-border); background: #FAF8F2;">
            <td style="padding: 14px 16px; font-weight: 600;">${isHi ? 'ब्याज दर एवं अनुदान' : 'Interest Rate & Subvention'}</td>
            ${selected.map(l => `<td style="padding: 14px 16px; font-weight: 700; color: var(--color-primary);">${isHi ? (l.interestRateHi || l.interestRate) : l.interestRate}</td>`).join('')}
          </tr>
          <tr style="border-bottom: 1px solid var(--color-surface-border);">
            <td style="padding: 14px 16px; font-weight: 600;">${isHi ? 'अधिकतम ऋण राशि' : 'Maximum Loan Amount'}</td>
            ${selected.map(l => `<td style="padding: 14px 16px;">${isHi ? (l.maxLoanAmountHi || l.maxLoanAmount) : l.maxLoanAmount}</td>`).join('')}
          </tr>
          <tr style="border-bottom: 1px solid var(--color-surface-border); background: #FAF8F2;">
            <td style="padding: 14px 16px; font-weight: 600;">${isHi ? 'गारंटी / संपार्श्विक' : 'Collateral Requirement'}</td>
            ${selected.map(l => `<td style="padding: 14px 16px;">${isHi ? (l.collateralHi || l.collateral) : l.collateral}</td>`).join('')}
          </tr>
          <tr style="border-bottom: 1px solid var(--color-surface-border);">
            <td style="padding: 14px 16px; font-weight: 600;">${isHi ? 'पुनर्भुगतान अवधि' : 'Repayment Tenure'}</td>
            ${selected.map(l => `<td style="padding: 14px 16px;">${isHi ? (l.repaymentTenureHi || l.repaymentTenure) : l.repaymentTenure}</td>`).join('')}
          </tr>
          <tr style="border-bottom: 1px solid var(--color-surface-border); background: #FAF8F2;">
            <td style="padding: 14px 16px; font-weight: 600;">${isHi ? 'लक्षित उधारकर्ता व पात्रता' : 'Target Borrower & Eligibility'}</td>
            ${selected.map(l => `<td style="padding: 14px 16px; color: var(--color-ink-muted);">${isHi ? (l.targetBeneficiaryHi || l.targetBeneficiary) : l.targetBeneficiary}</td>`).join('')}
          </tr>
          <tr style="border-bottom: 1px solid var(--color-surface-border);">
            <td style="padding: 14px 16px; font-weight: 600;">${isHi ? 'आवश्यक दस्तावेज़' : 'Documents Required'}</td>
            ${selected.map(l => `<td style="padding: 14px 16px;"><ul style="padding-left: 18px; margin: 0; color: var(--color-ink-muted);">${(isHi && l.documentsHi ? l.documentsHi : l.documents).map(d => `<li style="margin-bottom: 4px;">${d}</li>`).join('')}</ul></td>`).join('')}
          </tr>
          <tr>
            <td style="padding: 14px 16px; font-weight: 600;">${isHi ? 'आवेदन लिंक' : 'Direct Official Application'}</td>
            ${selected.map(l => `
              <td style="padding: 14px 16px;">
                <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                  <a href="loans.html?loan=${encodeURIComponent(l.id)}" class="card-view-btn" style="font-size: 0.8125rem; text-decoration: none;">
                    ${isHi ? 'विवरण देखें' : 'View Guide'}
                  </a>
                  <a href="${l.applyUrl || l.officialUrl}" target="_blank" rel="noopener noreferrer" class="btn-primary" style="font-size: 0.8125rem; padding: 7px 12px;">
                    ${isHi ? 'आवेदन करें ↗' : 'Apply ↗'}
                  </a>
                </div>
              </td>
            `).join('')}
          </tr>
        </tbody>
      </table>
    </div>
  `;
}

// =========================================================================
// 5. 4-Step Loan Eligibility Wizard (loan-eligibility.html)
// =========================================================================

let loanWizardCurrentStep = 1;
const loanWizardAnswers = {
  state: 'Madhya Pradesh',
  landSize: 1.5,
  tenure: 'owner',
  purpose: 'crop_cultivation',
  amountBand: 'below_2lakh',
  farmerCategory: 'small',
  specialCategory: 'none',
  collateralPref: 'collateral_free_preferred',
  hasKcc: 'no'
};

function setLoanWizardStep(step) {
  loanWizardCurrentStep = step;
  for (let i = 1; i <= 4; i++) {
    const content = document.getElementById(`loanWizardStep${i}`);
    const node = document.getElementById(`loanNodeStep${i}`);
    if (content) content.classList.toggle('active', i === step);
    if (node) {
      node.classList.toggle('active', i === step);
      node.classList.toggle('completed', i < step);
    }
  }
  const fill = document.getElementById('loanWizardProgressFill');
  if (fill) {
    fill.style.width = `${(step / 4) * 100}%`;
  }
}

function nextLoanWizardStep() {
  if (loanWizardCurrentStep === 1) {
    const st = document.getElementById('loanWizState');
    const land = document.getElementById('loanWizLand');
    const ten = document.getElementById('loanWizTenure');
    if (st) loanWizardAnswers.state = st.value;
    if (land) loanWizardAnswers.landSize = parseFloat(land.value) || 0;
    if (ten) loanWizardAnswers.tenure = ten.value;
  } else if (loanWizardCurrentStep === 2) {
    const purp = document.getElementById('loanWizPurpose');
    const amt = document.getElementById('loanWizAmount');
    if (purp) loanWizardAnswers.purpose = purp.value;
    if (amt) loanWizardAnswers.amountBand = amt.value;
  } else if (loanWizardCurrentStep === 3) {
    const cat = document.getElementById('loanWizFarmerCat');
    const spec = document.getElementById('loanWizSpecialCat');
    const col = document.getElementById('loanWizCollateral');
    const kcc = document.getElementById('loanWizKcc');
    if (cat) loanWizardAnswers.farmerCategory = cat.value;
    if (spec) loanWizardAnswers.specialCategory = spec.value;
    if (col) loanWizardAnswers.collateralPref = col.value;
    if (kcc) loanWizardAnswers.hasKcc = kcc.value;
  }

  if (loanWizardCurrentStep < 4) {
    setLoanWizardStep(loanWizardCurrentStep + 1);
    if (loanWizardCurrentStep === 4) {
      calculateLoanEligibilityResults();
    }
  }
}

function prevLoanWizardStep() {
  if (loanWizardCurrentStep > 1) {
    setLoanWizardStep(loanWizardCurrentStep - 1);
  }
}

/**
 * Reusable Loan Scoring Helper for Unified Eligibility Checker
 * Accepts { state, landSize, tenure, purpose, amount, farmerCategory, specialCategory, collateralPref, hasKcc }
 * Returns ranked top 6 loans with score (30-99) and bilingual reasons[].
 */
function scoreLoansForProfile(profile = {}, langOverride = null) {
  if (typeof LOANS_DATA === 'undefined') return [];
  const lang = langOverride || getLoanLang();
  const isHi = lang === 'hi';

  const a = {
    state: profile.state || 'Madhya Pradesh',
    landSize: Number.isFinite(Number(profile.landSize)) ? Number(profile.landSize) : 1.5,
    tenure: profile.tenure || 'owner',
    purpose: profile.purpose || 'crop_cultivation',
    amount: profile.amount || profile.amountBand || 'below_2lakh',
    farmerCategory: profile.farmerCategory || 'small',
    specialCategory: profile.specialCategory || 'none',
    collateralPref: profile.collateralPref || 'collateral_free_preferred',
    hasKcc: profile.hasKcc || 'no'
  };

  const purposeCategoryMap = {
    crop_cultivation: ['Crop & Working Capital', 'Tenant & Group Credit'],
    livestock_dairy_fisheries: ['Livestock, Dairy & Fisheries'],
    warehouse_storage: ['Agri Infrastructure & Storage', 'Post-Harvest & Warehouse'],
    tractor_machinery: ['Farm Mechanization & Equipment'],
    food_processing: ['Food Processing & Value Addition'],
    solar_irrigation: ['Solar, Energy & Irrigation'],
    agri_clinic_business: ['Agri-Business & Enterprises'],
    emergency_offseason: ['Emergency & Short-Term Credit']
  };

  const scored = LOANS_DATA.map(loan => {
    let score = 40;
    const reasons = [];

    // Purpose match
    const targetCats = purposeCategoryMap[a.purpose] || [];
    if (targetCats.includes(loan.category)) {
      score += 35;
      reasons.push(isHi ? 'आपके ऋण उद्देश्य से पूर्ण मेल' : 'Matches your primary credit purpose');
    }

    // Amount band alignment
    if (a.amount === 'below_2lakh' && isCollateralFreeLoan(loan)) {
      score += 8;
    } else if ((a.amount === '10lakh_to_2cr' || a.amount === 'above_2cr') && (loan.id === 'agri-infra-fund' || loan.id === 'sbi-agri-food-enterprises-fpo' || loan.id === 'sbi-kisan-samriddhi-rin' || loan.id === 'ahidf-infrastructure-loan')) {
      score += 12;
      reasons.push(isHi ? 'उच्च ऋण सीमा के अनुकूल' : 'Fits higher project credit requirement');
    }

    // Tenant / landless / JLG match
    if (a.tenure === 'tenant_sharecropper' && (loan.id === 'nabard-jlg-tenant-credit' || loan.id === 'kcc-crop-loan')) {
      score += 22;
      reasons.push(isHi ? 'बटाईदार/भूमिहीन किसानों के लिए उपयुक्त' : 'Supports tenant farmers & sharecroppers');
    }
    if (a.tenure === 'fpo_shg' && (loan.id === 'sbi-agri-food-enterprises-fpo' || loan.id === 'agri-infra-fund' || loan.id === 'pmfme-micro-food-processing' || loan.id === 'ami-storage-godown-loan')) {
      score += 20;
      reasons.push(isHi ? 'FPO / SHG संस्थागत ऋण पात्रता' : 'Dedicated FPO / SHG institutional credit');
    }
    if (a.tenure === 'agri_graduate' && loan.id === 'acabc-agri-clinics') {
      score += 30;
      reasons.push(isHi ? 'कृषि स्नातकों के लिए 36%–44% स्टार्ट-अप अनुदान' : '36%–44% start-up subsidy for agri graduates');
    }

    // Collateral preference
    if (a.collateralPref === 'collateral_free_preferred' && isCollateralFreeLoan(loan)) {
      score += 15;
      reasons.push(isHi ? 'बिना गारंटी (Collateral-free) पात्र' : 'Collateral-free match');
    }

    // Interest subvention
    if (isSubsidizedLoan(loan)) {
      score += 10;
      reasons.push(isHi ? 'ब्याज अनुदान / पूंजीगत सब्सिडी उपलब्ध' : 'Interest subvention eligible');
    }

    // Existing KCC holder -> Tatkal or e-NWR or MISS
    if (a.hasKcc === 'yes' && (loan.id === 'baroda-kisan-tatkal-loan' || loan.id === 'miss-short-term-credit' || loan.id === 'e-kisan-upaj-nidhi')) {
      score += 15;
      reasons.push(isHi ? 'मौजूदा केसीसी धारकों के लिए अतिरिक्त लाभ' : 'KCC holder boost');
    }

    // Special category subsidy (Women / SC-ST / FPO / Agri Graduate)
    if ((a.specialCategory === 'woman' || a.specialCategory === 'sc_st') && (loan.id === 'acabc-agri-clinics' || loan.id === 'ami-storage-godown-loan' || loan.id === 'pmfme-micro-food-processing')) {
      score += 12;
      reasons.push(isHi ? 'महिला / SC-ST विशेष उच्च अनुदान पात्रता' : 'Special-category subsidy');
    }
    if (a.specialCategory === 'agri_graduate' && loan.id === 'acabc-agri-clinics') {
      score += 20;
      reasons.push(isHi ? 'कृषि स्नातक विशेष पात्रता' : 'Agri graduate priority');
    }

    // Land criteria penalty if large-only loan for 0 land
    if (a.landSize < loan.minLand) {
      score -= 25;
    }

    score = Math.max(30, Math.min(99, score));
    if (reasons.length === 0) {
      reasons.push(isHi ? 'सामान्य कृषि ऋण पात्रता मानदंड' : 'Meets baseline agricultural borrower norms');
    }

    return { loan, score, reasons };
  });

  scored.sort((a, b) => b.score - a.score);
  const topMatches = scored.slice(0, 6);
  if (typeof window !== 'undefined') {
    window._lastMatchedLoanIds = topMatches.map(m => m.loan.id);
  }
  return topMatches;
}

function renderMatchedLoanCardHtml(matchObj, langOverride = null) {
  const m = matchObj && matchObj.loan ? matchObj : { loan: matchObj, score: matchObj.score || 85, reasons: matchObj.reasons || [] };
  const lang = langOverride || getLoanLang();
  const isHi = lang === 'hi';
  const isSaved = LoanAppState.savedLoanIds.includes(m.loan.id);
  const reasonsHtml = (m.reasons || []).map(r => `<span class="match-reason-pill">✓ ${r}</span>`).join('');

  return `
    <div class="match-scheme-row">
      <div style="flex: 1; min-width: 220px;">
        <span class="scheme-code-badge" style="margin-bottom: 4px; display: inline-block;">${m.loan.code}</span>
        <h4 style="color: var(--color-primary); font-size: 1.05rem;">
          ${isHi ? m.loan.nameHi : m.loan.name}
        </h4>
        <div class="match-reason-tags">${reasonsHtml}</div>
        <p style="font-size: 0.78rem; color: var(--color-secondary); margin-top: 6px; font-weight: 600;">
          💰 ${isHi ? (m.loan.subsidyHighlightHi || m.loan.subsidyHighlight) : m.loan.subsidyHighlight}
        </p>
      </div>
      <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
        <div class="match-pct-badge">${m.score}% Match</div>
        <a href="loans.html?loan=${encodeURIComponent(m.loan.id)}" class="card-view-btn" style="text-decoration: none;">
          ${isHi ? 'ऋण गाइड देखें →' : 'View Loan Guide →'}
        </a>
        <button class="btn-outline" style="font-size: 0.8rem; padding: 6px 10px;" onclick="toggleSaveLoan('${m.loan.id}'); if (typeof window.calculateEligibilityResults === 'function' && document.getElementById('eligibilityResultsList')) window.calculateEligibilityResults();">
          ${isSaved ? '❤️' : '🤍'} ${isHi ? (isSaved ? 'सहेजा गया' : 'सहेजें') : (isSaved ? 'Saved' : 'Save Loan')}
        </button>
        <a href="${m.loan.applyUrl || m.loan.officialUrl}" target="_blank" rel="noopener noreferrer" class="btn-primary" style="font-size: 0.8rem; padding: 7px 12px;">
          ${isHi ? 'आधिकारिक आवेदन ↗' : 'Apply Officially ↗'}
        </a>
      </div>
    </div>
  `;
}

function calculateLoanEligibilityResults() {
  const container = document.getElementById('loanEligibilityResultsList');
  if (!container || typeof LOANS_DATA === 'undefined') return;

  const isHi = getLoanLang() === 'hi';
  const topMatches = scoreLoansForProfile(loanWizardAnswers, isHi ? 'hi' : 'en');

  container.innerHTML = `
    <div class="match-summary-badge">
      <div>
        <h4 style="color: var(--color-primary); font-size: 1.1rem; margin-bottom: 4px;">
          ${isHi ? 'कृषि ऋण पात्रता विश्लेषण पूर्ण!' : 'Agricultural Credit Analysis Complete!'}
        </h4>
        <p style="font-size: 0.875rem; color: var(--color-ink-muted);">
          ${isHi ? `आपकी प्रोफ़ाइल के आधार पर शीर्ष ${topMatches.length} उपयुक्त ऋण विकल्प मिले हैं।` : `Based on your profile, these ${topMatches.length} agricultural loans best fit your credit needs.`}
        </p>
      </div>
      <button class="btn-primary btn-accent" onclick="saveAllMatchedLoans()">
        ${isHi ? 'सभी मिलान सहेजें' : 'Save All Matches'}
      </button>
    </div>

    ${topMatches.map(m => renderMatchedLoanCardHtml(m, isHi ? 'hi' : 'en')).join('')}
  `;
}

function saveAllMatchedLoans() {
  const ids = window._lastMatchedLoanIds || [];
  ids.forEach(id => {
    if (!LoanAppState.savedLoanIds.includes(id)) {
      LoanAppState.savedLoanIds.push(id);
      if (!LoanAppState.loanTracker[id]) LoanAppState.loanTracker[id] = 'not_started';
    }
  });
  localStorage.setItem('krishi_saved_loans', JSON.stringify(LoanAppState.savedLoanIds));
  localStorage.setItem('krishi_loan_tracker', JSON.stringify(LoanAppState.loanTracker));
  showLoanToast(getLoanLang() === 'hi' ? 'सभी उपयुक्त ऋण डैशबोर्ड में सहेजे गए!' : 'All matched loans saved to your Dashboard!');
  if (document.getElementById('loanEligibilityResultsList')) {
    calculateLoanEligibilityResults();
  }
  if (typeof window.calculateEligibilityResults === 'function' && document.getElementById('eligibilityResultsList')) {
    window.calculateEligibilityResults();
  }
  renderDashboardSavedLoans();
}

// =========================================================================
// 6. Dashboard Saved Loans Section (dashboard.html)
// =========================================================================

function renderDashboardSavedLoans() {
  const grid = document.getElementById('savedLoansGrid');
  if (!grid || typeof LOANS_DATA === 'undefined') return;

  const isHi = getLoanLang() === 'hi';
  const savedLoans = LoanAppState.savedLoanIds.map(id => LOANS_DATA.find(l => l.id === id)).filter(Boolean);

  if (savedLoans.length === 0) {
    grid.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 36px; background: #FAF8F2; border-radius: 12px; border: 1px dashed var(--color-surface-border);">
        <p style="font-weight: 600; color: var(--color-primary); margin-bottom: 6px;">
          ${isHi ? 'अभी तक कोई कृषि ऋण सहेजा नहीं गया है।' : 'No saved agricultural loans yet.'}
        </p>
        <p style="font-size: 0.875rem; color: var(--color-ink-muted); margin-bottom: 14px;">
          ${isHi ? 'ऋण निर्देशिका से किसी भी ऋण पर ❤️ दबाकर यहां ट्रैक करें।' : 'Browse the Loans catalog and click ❤️ on any loan to track it here.'}
        </p>
        <a href="loans.html" class="btn-primary" style="display: inline-block;">
          ${isHi ? 'कृषि ऋण देखें →' : 'Explore Agri Loans →'}
        </a>
      </div>
    `;
    return;
  }

  grid.innerHTML = savedLoans.map(loan => {
    const status = LoanAppState.loanTracker[loan.id] || 'not_started';
    return `
      <div class="kanban-item-card" style="padding: 16px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
          <span class="scheme-code-badge">${loan.code}</span>
          <button onclick="toggleSaveLoan('${loan.id}')" title="Remove" style="background: none; border: none; color: #E63946; cursor: pointer; font-size: 0.9rem;">✕</button>
        </div>
        <div class="kanban-item-title" onclick="window.location.href='loans.html?loan=${encodeURIComponent(loan.id)}'" style="cursor: pointer; margin-bottom: 6px;">
          ${isHi ? loan.nameHi : loan.name}
        </div>
        <div style="font-size: 0.78rem; color: var(--color-primary); font-weight: 600; margin-bottom: 10px;">
          ${isHi ? (loan.subsidyHighlightHi || loan.subsidyHighlight) : loan.subsidyHighlight}
        </div>
        <div class="kanban-item-actions" style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
          <select onchange="updateLoanTrackerStatus('${loan.id}', this.value)" style="font-size: 0.75rem; padding: 4px 6px; border-radius: 4px; border: 1px solid var(--color-surface-border); flex: 1;">
            <option value="not_started" ${status === 'not_started' ? 'selected' : ''}>${isHi ? 'शुरू नहीं हुआ' : 'Not Started'}</option>
            <option value="docs_pending" ${status === 'docs_pending' ? 'selected' : ''}>${isHi ? 'दस्तावेज़ लंबित' : 'Docs Pending'}</option>
            <option value="applied" ${status === 'applied' ? 'selected' : ''}>${isHi ? 'आवेदन किया' : 'Applied at Bank/Portal'}</option>
            <option value="approved" ${status === 'approved' ? 'selected' : ''}>${isHi ? 'स्वीकृत' : 'Sanctioned / Active'}</option>
          </select>
          <a href="${loan.applyUrl || loan.officialUrl}" target="_blank" rel="noopener noreferrer" class="card-apply-btn" style="font-size: 0.72rem; padding: 4px 8px;">
            ${isHi ? 'पोर्टल ↗' : 'Portal ↗'}
          </a>
        </div>
      </div>
    `;
  }).join('');
}

function updateLoanTrackerStatus(loanId, newStatus) {
  LoanAppState.loanTracker[loanId] = newStatus;
  localStorage.setItem('krishi_loan_tracker', JSON.stringify(LoanAppState.loanTracker));
  if (typeof KrishiApi !== 'undefined' && KrishiApi.updateLoanProgress) {
    KrishiApi.updateLoanProgress(loanId, newStatus).catch(() => null);
  }
  showLoanToast(`Loan status updated: ${newStatus.replace('_', ' ')}`);
}

// =========================================================================
// 7. Initialization & Language Hook
// =========================================================================

function initLoanEventListeners() {
  const searchInput = document.getElementById('loanSearchInput');
  if (searchInput) {
    searchInput.addEventListener('input', e => {
      LoanAppState.searchQuery = e.target.value;
      renderLoansCatalog();
    });
  }

  const authFilter = document.getElementById('loanAuthorityFilter');
  if (authFilter) {
    authFilter.addEventListener('change', e => {
      LoanAppState.authorityFilter = e.target.value;
      renderLoansCatalog();
    });
  }

  const sortSelect = document.getElementById('loanSortBy');
  if (sortSelect) {
    sortSelect.addEventListener('change', e => {
      LoanAppState.sortBy = e.target.value;
      renderLoansCatalog();
    });
  }

  // Close modal on backdrop click or Esc
  const modal = document.getElementById('loanDetailModal');
  if (modal) {
    modal.addEventListener('click', e => {
      if (e.target === modal) closeLoanModal();
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && modal.classList.contains('active')) {
        closeLoanModal();
      }
    });
  }
}

function applyAdminLoanOverrides() {
  if (typeof LOANS_DATA === 'undefined' || !Array.isArray(LOANS_DATA)) return;
  try {
    const key = (typeof KrishiConfig !== 'undefined' && KrishiConfig.adminLoanOverridesKey) || 'krishi_admin_loan_overrides';
    const raw = localStorage.getItem(key);
    if (!raw) return;
    const ov = JSON.parse(raw);
    if (!ov) return;
    const deleted = new Set(ov.deletedIds || []);
    const updatedMap = ov.updated || {};
    const createdList = Array.isArray(ov.created) ? ov.created : [];

    const next = [];
    createdList.forEach(item => {
      if (item && !deleted.has(item.id) && item.isActive !== false) {
        next.push(item);
      }
    });
    LOANS_DATA.forEach(l => {
      if (deleted.has(l.id)) return;
      const merged = updatedMap[l.id] ? { ...l, ...updatedMap[l.id] } : l;
      if (merged.isActive !== false) {
        next.push(merged);
      }
    });
    LOANS_DATA.length = 0;
    next.forEach(item => LOANS_DATA.push(item));
  } catch (e) {}
}

document.addEventListener('DOMContentLoaded', async () => {
  applyAdminLoanOverrides();
  if (typeof KrishiApi !== 'undefined' && KrishiApi.getSavedLoans) {
    try {
      const apiSaved = await KrishiApi.getSavedLoans();
      if (Array.isArray(apiSaved) && apiSaved.length > 0) {
        LoanAppState.savedLoanIds = apiSaved;
        localStorage.setItem('krishi_saved_loans', JSON.stringify(apiSaved));
      }
    } catch (e) {}
  }

  applyLoanTranslations();
  renderLoanCategoryChips();
  renderLoansCatalog();
  updateLoanCompareStickyBar();
  initLoanComparePage();
  renderDashboardSavedLoans();
  initLoanEventListeners();
  handleLoanUrlParam();

  // Wrap toggleLanguage so switching language updates Loans pages seamlessly
  if (typeof window.toggleLanguage === 'function' && !window._loanLangWrapped) {
    window._loanLangWrapped = true;
    const origToggle = window.toggleLanguage;
    window.toggleLanguage = function () {
      origToggle();
      applyLoanTranslations();
      renderLoanCategoryChips();
      renderLoansCatalog();
      renderLoanCompareMatrixPage();
      renderDashboardSavedLoans();
      if (loanWizardCurrentStep === 4) {
        calculateLoanEligibilityResults();
      }
    };
  }
});

// Expose functions globally
window.setLoanCategory = setLoanCategory;
window.resetLoanFilters = resetLoanFilters;
window.toggleSaveLoan = toggleSaveLoan;
window.openLoanDetail = openLoanDetail;
window.closeLoanModal = closeLoanModal;
window.toggleCompareLoan = toggleCompareLoan;
window.updateLoanCompareSlot = updateLoanCompareSlot;
window.setLoanWizardStep = setLoanWizardStep;
window.nextLoanWizardStep = nextLoanWizardStep;
window.prevLoanWizardStep = prevLoanWizardStep;
window.saveAllMatchedLoans = saveAllMatchedLoans;
window.scoreLoansForProfile = scoreLoansForProfile;
window.renderMatchedLoanCardHtml = renderMatchedLoanCardHtml;
window.updateLoanTrackerStatus = updateLoanTrackerStatus;
