/**
 * KrishiSetu — Official Admin Login & Privileges Verification Test
 * Verifies in offline/fallback mode:
 * 1. Farmer account is blocked from adminLogin()
 * 2. Wrong password is rejected on adminLogin()
 * 3. Default official admin@krishisetu.in signs in and sets isAdmin() === true
 * 4. Scheme & Loan CRUD overrides persist cleanly
 * 5. User role promotion/suspension works and self-demotion is blocked
 * 6. Site settings save and resetLocalOverrides() clears overrides
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.resolve(__dirname, '..', '..');
const configCode = fs.readFileSync(path.join(root, 'js', 'config.js'), 'utf8');
const apiCode = fs.readFileSync(path.join(root, 'js', 'api.js'), 'utf8');
const schemesCode = fs.readFileSync(path.join(root, 'js', 'schemes-data.js'), 'utf8');
const loansCode = fs.readFileSync(path.join(root, 'js', 'loans-data.js'), 'utf8');

function createMockStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear()
  };
}

async function run() {
  const localStorage = createMockStorage();
  const mockFetch = async () => ({
    ok: false,
    status: 404,
    json: async () => ({ error: { message: 'Not found' } })
  });

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    URLSearchParams,
    TextEncoder,
    localStorage,
    fetch: mockFetch,
    window: {
      location: { origin: 'https://krishisetu-demo.vercel.app', pathname: '/admin-login.html' },
      localStorage
    }
  };
  sandbox.window.window = sandbox.window;

  vm.runInNewContext(
    schemesCode + '\n' + loansCode + '\n' + configCode + '\n' + apiCode +
    '\nthis.KrishiApi = KrishiApi;\nthis.KrishiConfig = KrishiConfig;\nthis.SCHEMES_DATA = SCHEMES_DATA;\nthis.LOANS_DATA = LOANS_DATA;',
    sandbox
  );

  const { KrishiApi } = sandbox;

  // 1. Register a regular farmer & confirm farmer cannot use adminLogin
  const regFarmer = await KrishiApi.register({
    fullName: 'Suresh Farmer',
    mobile: '9111122222',
    email: 'suresh@example.com',
    password: 'FarmerPass@123'
  });
  assert.strictEqual(regFarmer.success, true);
  await KrishiApi.logout();

  const farmerAdminAttempt = await KrishiApi.adminLogin('suresh@example.com', 'FarmerPass@123');
  assert.strictEqual(farmerAdminAttempt.success, false, 'FARMER account must be denied adminLogin');
  assert.ok(/access denied/i.test(farmerAdminAttempt.error.message));

  // 2. Wrong password on admin account
  const badAdmin = await KrishiApi.adminLogin('admin@krishisetu.in', 'WrongPassword');
  assert.strictEqual(badAdmin.success, false, 'Wrong admin password must be rejected');

  // 3. Valid official login
  const okAdmin = await KrishiApi.adminLogin('admin@krishisetu.in', 'Admin@KrishiSetu2026!');
  assert.strictEqual(okAdmin.success, true, 'Default official admin login should succeed');
  assert.strictEqual(KrishiApi.isAdmin(), true, 'isAdmin() must return true');
  const adminUser = KrishiApi.getCurrentUser();

  // 4. Scheme & Loan CRUD
  const addSchemeRes = await KrishiApi.admin.saveScheme({
    id: 'test-official-scheme',
    code: 'TST-001',
    name: 'Test Official Scheme',
    category: 'Income Support & Pension',
    issuingBody: 'MoA&FW',
    subsidyHighlight: '₹10,000',
    summary: 'Test scheme created by official',
    officialUrl: 'https://agriwelfare.gov.in',
    isActive: true
  }, false);
  assert.strictEqual(addSchemeRes.success, true);
  const schemesAfterAdd = await KrishiApi.admin.getSchemes();
  assert.ok(schemesAfterAdd.some(s => s.id === 'test-official-scheme'), 'Created scheme must appear in getSchemes()');

  const addLoanRes = await KrishiApi.admin.saveLoan({
    id: 'test-official-loan',
    code: 'LN-TST-01',
    name: 'Test Agri Loan',
    category: 'Crop & Working Capital',
    issuingBody: 'NABARD',
    interestRate: '4% p.a.',
    maxLoanAmount: '₹5 Lakh',
    subsidyHighlight: '3% subvention',
    tagline: 'Test loan',
    officialUrl: 'https://www.jansamarth.in',
    isActive: true
  }, false);
  assert.strictEqual(addLoanRes.success, true);
  const loansAfterAdd = await KrishiApi.admin.getLoans();
  assert.ok(loansAfterAdd.some(l => l.id === 'test-official-loan'), 'Created loan must appear in getLoans()');

  // 5. User role management & self-demotion guard
  const selfDemote = await KrishiApi.admin.updateUser(adminUser.id, { role: 'FARMER' });
  assert.strictEqual(selfDemote.success, false, 'Admin must not be able to demote self');

  const usersRes = await KrishiApi.admin.getUsers();
  const suresh = usersRes.data.find(u => u.email === 'suresh@example.com');
  assert.ok(suresh, 'Suresh should be listed in admin getUsers()');
  const promoteRes = await KrishiApi.admin.updateUser(suresh.id, { role: 'ADMIN', isActive: false });
  assert.strictEqual(promoteRes.success, true);
  assert.strictEqual(promoteRes.data.role, 'ADMIN');
  assert.strictEqual(promoteRes.data.isActive, false);

  // 6. Site settings & reset
  const setRes = await KrishiApi.admin.saveSettings({
    announcementText: 'Kharif 2026 enrolment open!',
    announcementType: 'warning'
  });
  assert.strictEqual(setRes.success, true);
  assert.strictEqual(KrishiApi.admin.getLocalSiteSettings().announcementText, 'Kharif 2026 enrolment open!');

  KrishiApi.admin.resetLocalOverrides();
  const schemesAfterReset = await KrishiApi.admin.getSchemes();
  assert.ok(!schemesAfterReset.some(s => s.id === 'test-official-scheme'), 'Overrides must clear on reset');

  console.log('ALL ADMIN PORTAL VERIFICATION CHECKS PASSED:', {
    adminEmail: adminUser.email,
    schemesCount: schemesAfterReset.length,
    loansCount: loansAfterAdd.length
  });
}

run().catch(err => {
  console.error('ADMIN VERIFICATION FAILED:', err);
  process.exit(1);
});
