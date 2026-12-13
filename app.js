const API_URL = "https://script.google.com/macros/s/AKfycbzZgri1saLnzCrQ2WPyCIeqWMA_r9L0h9Faodi8WTczJjqp4BwTVK9-AKnM0yMFvhrJ/exec";
const IMPORT_CHUNK_SIZE = 400;
const DASHBOARD_CACHE_KEY = 'chromebook_dashboard_snapshot_v2';
localStorage.removeItem('chromebook_dashboard_snapshot_v1');
localStorage.removeItem('chromebook_admin');

const state = {
  admin: JSON.parse(sessionStorage.getItem('chromebook_admin') || 'null'),
  studentRows: [],
  borrowRows: [],
  bulkLoanRows: [],
  bulkLoanValidation: [],
  availableDevices: [],
  availableDeviceReport: [],
  borrowRequests: [],
  assignClassStudents: [],
  assignStudentSearch: '',
  dashboardTables: { students: [], teachers: [], returned: [], available: [], devices: [] },
  dashboardTablesLoading: false,
  dashboardTablesError: '',
  dashboardLoadToken: 0,
  dashboardHasVisibleData: false,
  dashboardCacheTime: '',
  activeDashboardTable: 'students',
  dashboardSearch: '',
  dashboardClassFilter: '',
  dashboardPage: 1,
  dashboardPageSize: 50,
};

const STUDENT_ID_KEYS = ['เลขประจำตัวนักเรียน', 'รหัสนักเรียน', 'student_id', 'เลขประจำตัว'];
const CITIZEN_ID_KEYS = ['เลขบัตรประชาชนนักเรียน', 'เลขบัตรประชาชน', 'citizen_id', 'national_id', 'เลขประจำตัวประชาชน'];
const PHONE_KEYS = ['เบอร์โทรศัพท์', 'เบอร์โทรศัพท์มือถือ', 'phone', 'โทรศัพท์', 'เบอร์โทร', 'หมายเลขโทรศัพท์', 'โทรศัพท์มือถือ'];
const DEVICE_KEY_KEYS = ['เลขเครื่องนิยม', 'เลขเครื่อง', 'หมายเลขเครื่อง', 'device_key', 'Key', 'key'];
const ASSET_NO_KEYS = ['เลขที่ทรัพย์สิน', 'เลขทรัพย์สิน', 'เลขครุภัณฑ์', 'asset_no'];
const BORROW_DATE_KEYS = ['วันที่ยืม', 'borrow_date'];
const NOTE_KEYS = ['หมายเหตุ', 'note'];

document.addEventListener('DOMContentLoaded', () => {
  bindEvents();
  setTodayDefaults();
  localStorage.removeItem(DASHBOARD_CACHE_KEY);
  if (!state.admin?.repair_token) {
    state.admin = null;
    initPortal();
    return;
  }
  renderAuthState();
  showBorrowerRegister();
});

function bindEvents() {
  document.getElementById('showRegister').onclick = showBorrowerRegister;
  bindLoanLookup();
  const picker = document.getElementById('taskPicker');
  picker.onchange = () => showAdminPage(picker.value);
  document.getElementById('publicRefreshBtn').onclick = () => showAdminPage(picker.value,true);
  document.getElementById('assignClassSelect').onchange = changeAssignRoom;
  document.getElementById('classSelect').onchange = changeReturnRoom;
  document.getElementById('dashboardSearchInput').addEventListener('input', (event) => {
    state.dashboardSearch = event.target.value;
    state.dashboardPage = 1;
    renderActiveDashboardTable();
  });
  document.getElementById('dashboardClassFilter').addEventListener('change', (event) => {
    state.dashboardClassFilter = event.target.value;
    state.dashboardPage = 1;
    renderActiveDashboardTable();
  });
  document.getElementById('dashboardPageSize').addEventListener('change', (event) => {
    state.dashboardPageSize = Number(event.target.value || 50);
    state.dashboardPage = 1;
    renderActiveDashboardTable();
  });
  document.getElementById('dashboardPrevPage').addEventListener('click', () => {
    if (state.dashboardPage > 1) {
      state.dashboardPage--;
      renderActiveDashboardTable();
    }
  });
  document.getElementById('dashboardNextPage').addEventListener('click', () => {
    state.dashboardPage++;
    renderActiveDashboardTable();
  });
  document.querySelectorAll('.table-tab').forEach((button) => {
    button.addEventListener('click', () => {
      state.activeDashboardTable = button.dataset.table;
      state.dashboardPage = 1;
      document.querySelectorAll('.table-tab').forEach((tab) => tab.classList.toggle('active', tab === button));
      renderActiveDashboardTable();
    });
  });
  document.getElementById('loginForm').addEventListener('submit', onLogin);
  document.getElementById('logoutBtn').addEventListener('click', logout);
  document.getElementById('assignBorrowerType').addEventListener('change', updateAssignBorrowerFields);
  document.getElementById('assignForm').addEventListener('submit', onAssignDevice);
  document.getElementById('assignStudentSearchInput').addEventListener('input', (event) => {
    state.assignStudentSearch = event.target.value;
    renderAssignClassTable();
  });
  document.getElementById('loadClassStudentsBtn').addEventListener('click', loadAssignClassStudents);
  document.getElementById('bulkAssignBtn').addEventListener('click', onBulkAssignDevices);
  document.getElementById('loadBorrowersBtn').addEventListener('click', changeReturnRoom);
  document.getElementById('bulkReturnBtn').addEventListener('click', onBulkReturn);
  document.getElementById('selectAllReturn').addEventListener('change', toggleAllReturns);
  document.getElementById('studentMasterFile').addEventListener('change', (event) => onExcelSelected(event, 'students'));
  document.getElementById('borrowHistoryFile').addEventListener('change', (event) => onExcelSelected(event, 'borrow'));
  document.getElementById('bulkLoanFile').addEventListener('change', onBulkLoanFileSelected);
  document.getElementById('downloadBulkLoanTemplateBtn').addEventListener('click', downloadBulkLoanTemplate);
  document.getElementById('unborrowedGradeSelect').addEventListener('change', (event) => {
    document.getElementById('downloadUnborrowedStudentsBtn').disabled = !event.target.value;
    document.getElementById('downloadAnnualAuditBtn').disabled = !event.target.value;
  });
  document.getElementById('downloadAnnualAuditBtn').addEventListener('click', downloadAnnualStudentDeviceAudit);
  document.getElementById('downloadUnborrowedStudentsBtn').addEventListener('click', downloadUnborrowedStudentsWorkbook);
  document.getElementById('importBulkLoansBtn').addEventListener('click', onImportBulkLoans);
  document.getElementById('importStudentsBtn').addEventListener('click', onImportStudents);
  document.getElementById('importBorrowBtn').addEventListener('click', onImportBorrowHistory);
  document.getElementById('loadBorrowRequestsBtn').addEventListener('click', loadBorrowRequests);
  document.getElementById('borrowRequestStatusFilter').addEventListener('change', loadBorrowRequests);
  document.getElementById('borrowRequestSearch').addEventListener('input', debounce(loadBorrowRequests, 350));
  document.getElementById('loadDeviceReportBtn').addEventListener('click', loadDeviceReport);
  document.getElementById('printDeviceReportBtn').addEventListener('click', printDeviceReport);
  document.getElementById('downloadDeviceReportBtn').addEventListener('click', downloadDeviceReportExcel);
  document.querySelectorAll('button[data-page]').forEach((button) => {
    button.addEventListener('click', () => showAdminPage(button.dataset.page));
  });
  document.querySelectorAll('.assign-mode-btn').forEach((button) => {
    button.addEventListener('click', () => showAssignMode(button.dataset.assignMode));
  });
}

function setTodayDefaults() {
  const today = new Date().toISOString().slice(0, 10);
  document.getElementById('assignBorrowDate').value = today;
  document.getElementById('returnDate').value = today;
  updateAssignBorrowerFields();
}

function renderAuthState() {
  renderActiveDashboardTable();
  const loggedIn = Boolean(state.admin);
  document.body.classList.toggle('locked', !loggedIn);
  document.getElementById('adminPanel').classList.toggle('hidden', !loggedIn);
  document.getElementById('tableSection').classList.toggle('hidden', !loggedIn);
  document.getElementById('logoutBtn').classList.toggle('hidden', !loggedIn);

  if (loggedIn) {
    document.getElementById('adminName').textContent = state.admin.full_name || state.admin.username || 'ผู้ดูแลระบบ';
  }
}

function openLoginModal() {
  document.getElementById('loginError').textContent = '';
  document.getElementById('loginModal').showModal();
}

function bindLoanLookup() {
  const el = id => document.getElementById(id);
  const form = el('privateForm');
  const {query, code} = form.elements;
  const output = el('lookupResult');
  let timer, request = 0;
  function clear() {
    request++;
    output.replaceChildren();
    code.value = '';
    clearTimeout(timer);
  }
  query.oninput = clear;
  el('personalDialog').onclose = () => { clear(); form.reset(); };
  window.addEventListener('pagehide', clear);
  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    if (button.disabled) return;
    const token = ++request;
    clearTimeout(timer);
    output.replaceChildren();
    setButtonBusy(button,true,'กำลังค้นหา...');
    try {
      const result = await api('lookupLoan',{query:query.value, personal:true, code:code.value});
      if (token !== request) return;
      if (result.status) {
        const title = document.createElement('strong');
        title.textContent = 'เครื่อง ' + query.value.trim();
        const badge = document.createElement('b');
        badge.textContent = result.status;
        output.append(title, 'สถานะเครื่อง: ', badge);
      }
      else if (!result.rows.length) output.textContent = 'ไม่พบประวัติยืมคืน';
      else for (const row of result.rows) {
        const p = document.createElement('p');
        p.className = 'border-t mt-3 pt-3 text-sm';
        p.textContent = [row.status + (row.repair ? ' · ส่งซ่อม' : ''), row.asset, row.device,
          'ยืม ' + row.start + (row.end ? ' · คืน ' + row.end : ''),
          'ผลตรวจเทอมล่าสุด: ' + (row.term || 'ยังไม่มีผล'),
          ...row.items.map((item,i) => ['ปากกา','ที่ชาร์จปากกา','สายชาร์จเครื่อง'][i] + ': ' + item)].join('\n');
        output.append(p);
      }
      output.scrollTop = 0;
      timer = setTimeout(() => { clear(); query.value = ''; }, 120000);
    } catch (error) {
      if (token === request) output.textContent = error.message;
    } finally {
      code.value = '';
      setButtonBusy(button,false);
    }
  };

  const admin = el('codeForm'), actions = el('codeActions'), result = el('codeResult');
  let checked, generation = 0;
  function reset() {
    generation++;
    checked = null;
    actions.hidden = true;
    result.textContent = '';
  }
  admin.oninput = reset;
  document.getElementById('codesPage').addEventListener('leave', reset);
  admin.onsubmit = event => { event.preventDefault(); manage('check'); };
  el('issueCode').onclick = () => manage('issue');
  el('revokeCode').onclick = () => manage('revoke');
  async function manage(mode) {
    if (mode !== 'check' && (!checked || (checked.exists && !confirm('รหัสเดิมจะใช้ไม่ได้ ยืนยันดำเนินการ?')))) return;
    const token = ++generation;
    actions.hidden = true;
    const button = admin.querySelector('button');
    button.disabled = true;
    result.textContent = 'กำลังดำเนินการ...';
    try {
      const res = await api('borrowerCode',{mode,type:admin.elements.type.value,id:admin.elements.borrower.value,name:checked?.name});
      if (token !== generation) return;
      checked = res;
      result.textContent = res.name + ' · ' + (res.code ? 'รหัสส่วนตัว ' + res.code + ' (แสดงครั้งเดียว)' :
        mode === 'revoke' ? 'ยกเลิกรหัสแล้ว' : res.exists ? 'มีรหัสแล้ว' : 'ยังไม่มีรหัส');
      actions.hidden = mode !== 'check';
      el('revokeCode').hidden = !res.exists;
      el('issueCode').textContent = res.exists ? 'ออกรหัสใหม่' : 'ออกรหัสส่วนตัว';
      if (res.code) setTimeout(() => { if (generation === token) reset(); }, 120000);
    } catch (error) {
      if (token === generation) result.textContent = error.message;
    } finally { button.disabled = false; }
  }
}

function closeLoginModal() {
  document.getElementById('loginModal').close();
}

async function onLogin(event) {
  event.preventDefault();
  const button = event.submitter || document.querySelector('#loginForm button[type="submit"]');
  setButtonBusy(button, true, 'กำลังเข้าสู่ระบบ...');
  try {
    const res = await api('login', {
      username: document.getElementById('username').value,
      password: document.getElementById('password').value,
    });
    state.admin = res;
    sessionStorage.setItem('chromebook_admin', JSON.stringify(res));
    document.getElementById('password').value = '';
    closeLoginModal();
    renderAuthState();
    showBorrowerRegister();
    window.scrollTo(0, 0);
    toast('เข้าสู่ระบบสำเร็จ');
  } catch (error) {
    document.getElementById('loginError').textContent = error.message;
    toast(error.message, true);
  } finally {
    setButtonBusy(button, false);
  }
}

function logout() {
  api('logout').catch(() => {});
  clearSession();
}

function clearSession() {
  state.admin = null;
  sessionStorage.removeItem('chromebook_admin');
  sessionStorage.removeItem(DASHBOARD_CACHE_KEY);
  location.reload();
}

function showAdminPage(page, refresh = false) {
  const picker = document.getElementById('taskPicker');
  picker.value = page;
  const ledger = ['ledger','repair'].includes(page);
  const active = document.getElementById(page + 'Page');
  document.querySelectorAll('.admin-page').forEach(el => el.classList.toggle('hidden', el !== active));
  document.getElementById('tableSection').classList.toggle('hidden', !ledger);
  document.getElementById('taskPanel').classList.toggle('hidden',ledger || ['overview','codes'].includes(page));
  document.getElementById('inventoryCheck').classList.toggle('hidden',page !== 'overview');
  document.getElementById('taskTitle').textContent = picker.selectedOptions[0].textContent;
  document.getElementById('publicRefreshBtn').hidden = ['codes','import'].includes(page);
  document.querySelectorAll('button[data-page]').forEach(b => b.setAttribute('aria-current', b.dataset.page === page ? 'page' : 'false'));
  if (page !== 'codes') document.getElementById('codesPage').dispatchEvent(new Event('leave'));
  if (ledger && !refresh) {
    document.getElementById('dashboardSearchInput').value = state.dashboardSearch = '';
    document.getElementById('dashboardClassFilter').value = state.dashboardClassFilter = '';
    document.querySelector(page === 'repair' ? '[data-table="devices"]' : '[data-table="history"]').click();
  }
  if (ledger || page === 'overview') loadPublicDashboard();
  window.scrollTo({top:0,behavior:'instant'});
  if (page === 'return') {
    loadClasses();
    if (refresh && document.getElementById('classSelect').value) changeReturnRoom();
  }
  if (page === 'accessoryDebts') loadAccessoryDebts();
  if (page === 'termAudit') { loadTermAuditGrades(); loadTermAuditProgress(); }
  if (page === 'assign') {
    loadClasses();
    if (refresh && document.getElementById('assignClassSelect').value) loadAssignClassStudents();
    else loadAvailableDeviceOptions();
  }
  if (page === 'requests') loadBorrowRequests();
  if (page === 'deviceReport') loadDeviceReport();
  if (page === 'import') loadBulkLoanGradeOptions();
}

async function loadPublicDashboard() {
  const check = document.getElementById('inventoryStatus');
  check.textContent = 'กำลังตรวจทะเบียนเครื่อง...';
  document.getElementById('inventoryIssues').replaceChildren();
  const loadToken = ++state.dashboardLoadToken;
  if (!state.dashboardHasVisibleData) {
    renderDashboardLoading();
  } else {
    renderDashboardRefreshing();
  }
  state.dashboardTablesLoading = true;
  state.dashboardTablesError = '';
  try {
    const dashboard = await fetchDashboardSummary();
    if (loadToken !== state.dashboardLoadToken) return;
    const availableDevices = dashboard.available_devices || [];
    const deviceTracking = Array.isArray(dashboard.device_tracking) ? dashboard.device_tracking : [];
    const previousTables = state.dashboardTables || {};

    state.dashboardTables = {
      students: previousTables.students || [],
      teachers: previousTables.teachers || [],
      returned: previousTables.returned || [],
      available: availableDevices || [],
      devices: deviceTracking.length ? deviceTracking : previousTables.devices || [],
    };
    renderDashboardSummary(dashboard);
    cacheDashboardSnapshot(dashboard, state.dashboardTables);
    if (state.admin) loadDashboardTablesInBackground(loadToken, dashboard, availableDevices);
    else state.dashboardTablesLoading = false;
  } catch (error) {
    state.dashboardTablesLoading = false;
    check.textContent = 'ตรวจทะเบียนไม่ได้ กรุณารีเฟรชข้อมูล';
    state.dashboardTablesError = error.message || 'โหลดข้อมูลไม่สำเร็จ';
    document.body.classList.remove('dashboard-loading', 'dashboard-refreshing');
    const meta = document.getElementById('dashboardTableMeta');
    const tbody = document.getElementById('dashboardTableRows');
    if (meta) meta.textContent = state.dashboardHasVisibleData ? 'แสดงข้อมูลล่าสุดที่เคยโหลดไว้' : 'โหลดข้อมูลไม่สำเร็จ';
    if (tbody && !state.dashboardHasVisibleData) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center text-slate-500">${escapeHtml(error.message || 'กรุณาลองรีเฟรชอีกครั้ง')}</td></tr>`;
    }
    toast(error.message, true);
  }
}

async function fetchDashboardSummary() {
  try {
    return await api('dashboardSummary');
  } catch (error) {
    if (String(error.message || '').includes('Invalid action: dashboardSummary')) {
      return api('dashboard');
    }
    throw error;
  }
}

function renderDashboardSummary(dashboard) {
  document.body.classList.remove('dashboard-loading', 'dashboard-refreshing');
  document.getElementById('totalDevices').textContent = dashboard.total_devices || 0;
  document.getElementById('availableDevices').textContent = dashboard.available || 0;
  document.getElementById('borrowedDevices').textContent = dashboard.borrowed || 0;
  document.getElementById('repairDevices').textContent = dashboard.repairing || 0;
  document.getElementById('repairLoans').textContent = dashboard.repair_loans == null ? '' : 'ในจำนวนนี้ยังมีผู้ยืม ' + dashboard.repair_loans + ' เครื่อง';
  document.getElementById('totalStudents').textContent = dashboard.total_students || 0;

  state.dashboardHasVisibleData = true;
  renderCharts(dashboard);
  renderDashboardClassFilter();
  renderActiveDashboardTable();
}

function hydrateDashboardFromCache() {
  const snapshot = readDashboardCache();
  if (!snapshot || !snapshot.dashboard) return false;

  state.dashboardTables = Object.assign(
    { students: [], teachers: [], returned: [], available: [], devices: [] },
    snapshot.dashboardTables || {}
  );
  state.dashboardCacheTime = snapshot.saved_at || '';
  renderDashboardSummary(snapshot.dashboard);
  return true;
}

function readDashboardCache() {
  try {
    const raw = sessionStorage.getItem(DASHBOARD_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (error) {
    sessionStorage.removeItem(DASHBOARD_CACHE_KEY);
    return null;
  }
}

function cacheDashboardSnapshot(dashboard, dashboardTables) {
  try {
    const snapshot = {
      saved_at: new Date().toISOString(),
      dashboard: Object.fromEntries(['total_students','total_devices','available','borrowed','repairing','repair_loans','active_transactions','teacher_count'].map(key => [key, Number(dashboard[key]) || 0])),
    };
    sessionStorage.setItem(DASHBOARD_CACHE_KEY, JSON.stringify(snapshot));
    state.dashboardCacheTime = snapshot.saved_at;
  } catch (error) {
    // Cache is only a speed boost; full functionality still works without it.
  }
}

let registerRequest;
function fetchRegisterTables() {
  if (!registerRequest) registerRequest = api('dashboardTables').finally(() => { registerRequest = null; });
  return registerRequest;
}

async function loadDashboardTablesInBackground(loadToken, dashboard, availableDevices) {
  try {
    const tables = await fetchRegisterTables();
    if (loadToken !== state.dashboardLoadToken) return;
    const status = document.getElementById('inventoryStatus');
    const issues = tables.issues;
    status.classList.toggle('theme-danger', !!issues?.length);
    status.textContent = !Array.isArray(issues) ? 'ยังไม่มีผลตรวจทะเบียน' : issues.length
      ? 'ทะเบียนเครื่อง: พบ ' + issues.length + ' ข้อที่ควรตรวจสอบ · ดูรายละเอียด'
      : 'ทะเบียนเครื่อง: ไม่พบข้อมูลซ้ำหรือสถานะผิดปกติ';
    document.getElementById('inventoryIssues').replaceChildren(...(issues || []).map((message, i) => {
      const li = document.createElement('li');
      li.textContent = (i + 1) + '. ' + message;
      return li;
    }));
    const deviceTracking = Array.isArray(tables.devices) ? tables.devices
      : Array.isArray(dashboard.device_tracking) ? dashboard.device_tracking
      : buildDeviceTrackingFallback(availableDevices, tables);

    const assets = new Map(deviceTracking.map(d => [String(d.device_key), d.asset_no]));
    const records = [...(tables.students || []), ...(tables.teachers || []), ...(tables.returned || [])];
    records.forEach(row => { row.asset_no = assets.get(String(row.device_key)) || ''; });
    const order = new Map((tables.history_order || []).map((id, index) => [id, index]));
    state.dashboardTables = {
      history: records.sort((a, b) => (order.get(a.transaction_id) ?? Infinity) - (order.get(b.transaction_id) ?? Infinity)),
      students: tables.students || [],
      teachers: tables.teachers || [],
      returned: tables.returned || [],
      available: deviceTracking.filter(row => row.device_status === 'ว่าง'),
      devices: deviceTracking,
    };
    state.dashboardTablesLoading = false;
    state.dashboardTablesError = '';
    renderDashboardSummary(dashboard);
    cacheDashboardSnapshot(dashboard, state.dashboardTables);
  } catch (error) {
    if (loadToken !== state.dashboardLoadToken) return;
    state.dashboardTablesLoading = false;
    state.dashboardTablesError = error.message || 'โหลดตารางติดตามไม่สำเร็จ';
    document.getElementById('inventoryStatus').textContent = 'ตรวจทะเบียนไม่ได้ กรุณารีเฟรชข้อมูล';
    renderActiveDashboardTable();
    toast(state.dashboardTablesError, true);
  }
}

function buildDeviceTrackingFallback(availableDevices, tables) {
  const rowsByDevice = new Map();
  (availableDevices || []).forEach((device) => {
    const deviceKey = String(device.device_key || '').trim();
    if (!deviceKey) return;
    rowsByDevice.set(deviceKey, {
      device_key: deviceKey,
      asset_no: device.asset_no || '',
      device_status: 'ว่าง',
      borrower_id: '',
      full_name: '',
      grade_level: '',
      borrow_date: '',
    });
  });

  [...(tables.students || []), ...(tables.teachers || [])].forEach((loan) => {
    const deviceKey = String(loan.device_key || '').trim();
    if (!deviceKey) return;
    rowsByDevice.set(deviceKey, {
      device_key: deviceKey,
      asset_no: loan.asset_no || '',
      device_status: loan.status || 'ถูกยืม',
      borrower_id: loan.borrower_id || '',
      full_name: loan.full_name || '',
      grade_level: loan.grade_level || (loan.borrower_type === 'teacher' ? 'ครู' : ''),
      borrow_date: loan.borrow_date || '',
    });
  });

  return Array.from(rowsByDevice.values()).sort((a, b) => String(a.asset_no || a.device_key).localeCompare(
    String(b.asset_no || b.device_key),
    'th',
    { numeric: true, sensitivity: 'base' }
  ));
}

function renderActiveDashboardTable() {
  const type = state.activeDashboardTable;
  const filteredRows = sortDashboardRowsForView(filterDashboardRows(state.dashboardTables[type] || [], type), type);
  const total = filteredRows.length;
  const pageSize = state.dashboardPageSize || 50;
  const totalPages = Math.max(Math.ceil(total / pageSize), 1);
  state.dashboardPage = Math.min(Math.max(state.dashboardPage || 1, 1), totalPages);
  const startIndex = total ? (state.dashboardPage - 1) * pageSize : 0;
  const rows = filteredRows.slice(startIndex, startIndex + pageSize);
  const head = document.getElementById('dashboardTableHead');
  const tbody = document.getElementById('dashboardTableRows');
  const meta = document.getElementById('dashboardTableMeta');
  const pageInfo = document.getElementById('dashboardPageInfo');
  const prevButton = document.getElementById('dashboardPrevPage');
  const nextButton = document.getElementById('dashboardNextPage');
  const classFilter = document.getElementById('dashboardClassFilter');

  head.innerHTML = type === 'available'
    ? '<tr><th>เลขเครื่อง</th><th>เลขที่ทรัพย์สิน</th><th>สถานะ</th></tr>'
    : type === 'devices'
      ? '<tr><th>เลขที่ทรัพย์สิน</th><th>รหัสเครื่อง</th><th>สถานะ</th><th>รหัสผู้ถือ</th><th>ผู้ถือปัจจุบัน</th><th>ชั้น+ห้อง</th><th>วันที่ยืม</th></tr>'
      : '<tr><th>รหัส</th><th>ชื่อ-สกุล</th><th>ชั้น+ห้อง</th><th>วันยืม</th><th>วันคืน</th><th>สถานะ</th><th>เลขเครื่อง</th></tr>';
  tbody.innerHTML = '';
  if (classFilter) {
    classFilter.classList.toggle('hidden', type === 'teachers' || type === 'available' || type === 'devices');
  }
  const colspan = type === 'available' ? 3 : 7;
  const tableNeedsSlowData = true;
  if (state.dashboardTablesLoading && tableNeedsSlowData && !rows.length) {
    meta.textContent = 'โหลดสรุปแล้ว กำลังโหลดตารางติดตาม...';
    if (pageInfo) pageInfo.textContent = '0-0 จาก 0';
    if (prevButton) prevButton.disabled = true;
    if (nextButton) nextButton.disabled = true;
    setTableLoading('dashboardTableRows', colspan, 'กำลังโหลดตารางติดตาม...');
    return;
  }
  if (state.dashboardTablesError && tableNeedsSlowData) {
    meta.textContent = 'โหลดตารางติดตามไม่สำเร็จ';
    if (pageInfo) pageInfo.textContent = '0-0 จาก 0';
    if (prevButton) prevButton.disabled = true;
    if (nextButton) nextButton.disabled = true;
    tbody.innerHTML = `<tr><td colspan="${colspan}" class="text-center text-slate-500">${escapeHtml(state.dashboardTablesError)}</td></tr>`;
    return;
  }

  meta.textContent = state.dashboardTablesLoading && tableNeedsSlowData
    ? `แสดง ${rows.length} จาก ${total} รายการ · กำลังอัปเดตล่าสุด...`
    : `แสดง ${rows.length} จาก ${total} รายการ`;
  if (pageInfo) {
    const from = total ? startIndex + 1 : 0;
    const to = total ? startIndex + rows.length : 0;
    pageInfo.textContent = `${from}-${to} จาก ${total}`;
  }
  if (prevButton) prevButton.disabled = state.dashboardPage <= 1;
  if (nextButton) nextButton.disabled = state.dashboardPage >= totalPages;

  rows.forEach((row) => {
    if (type === 'devices') {
      tbody.insertAdjacentHTML('beforeend', `
        <tr class="${dashboardRowClass(type, row)} dashboard-card-row">
          <td data-label="เลขที่ทรัพย์สิน"><strong>${escapeHtml(row.asset_no || '-')}</strong>${state.admin ? `<button type="button" class="btn-secondary repair-open" data-device="${escapeHtml(row.device_key)}">จัดการซ่อม</button>` : ''}</td>
          <td data-label="รหัสเครื่อง">${escapeHtml(row.device_key || '-')}${accessorySummary(row.accessory_check)}${state.admin ? `<button type="button" class="btn-secondary accessory-history" data-device="${escapeAttr(row.device_key)}">ประวัติอุปกรณ์</button>` : ''}</td>
          <td data-label="สถานะ">${statusBadge(row.device_status)}</td>
          <td data-label="รหัสผู้ถือ">${escapeHtml(row.borrower_id || '-')}</td>
          <td data-label="ผู้ถือปัจจุบัน">${escapeHtml(row.full_name || '-')}</td>
          <td data-label="ชั้น+ห้อง">${escapeHtml(row.grade_level || '-')}</td>
          <td data-label="วันที่ยืม">${escapeHtml(row.borrow_date || '-')}</td>
        </tr>
      `);
      return;
    }

    if (type === 'available') {
      tbody.insertAdjacentHTML('beforeend', `
        <tr class="row-ready dashboard-card-row">
          <td data-label="เลขเครื่อง">${escapeHtml(row.device_key || '-')}</td>
          <td data-label="เลขที่ทรัพย์สิน">${escapeHtml(row.asset_no || '-')}</td>
          <td data-label="สถานะ">${statusBadge('ว่าง')}</td>
        </tr>
      `);
      return;
    }

    tbody.insertAdjacentHTML('beforeend', `
      <tr class="${dashboardRowClass(type, row)} dashboard-card-row">
        <td data-label="รหัส">${escapeHtml(row.borrower_id || '-')}</td>
        <td data-label="ชื่อ-สกุล">${escapeHtml(row.full_name || '-')}</td>
        <td data-label="ชั้น+ห้อง">${escapeHtml(type === 'teachers' ? 'ครู' : row.grade_level || '-')}</td>
        <td data-label="วันยืม">${escapeHtml(row.borrow_date || '-')}</td>
        <td data-label="วันคืน">${escapeHtml(row.return_date || '-')}</td>
        <td data-label="สถานะ">${statusBadge(row.status)}</td>
        <td data-label="เลขเครื่อง">${escapeHtml(row.device_key || '-')}${row.asset_no ? '<br>' + escapeHtml(row.asset_no) : ''}${type === 'returned' && state.admin ? `<button type="button" class="btn-secondary edit-return-accessories" data-transaction="${escapeAttr(row.transaction_id)}">แก้ผลตรวจอุปกรณ์</button>` : ''}</td>
      </tr>
    `);
  });

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="${colspan}" class="text-center text-slate-500">ไม่พบข้อมูล</td></tr>`;
  }
}

function renderDashboardClassFilter() {
  const select = document.getElementById('dashboardClassFilter');
  if (!select) return;
  const current = select.value;
  const classes = [
    ...state.dashboardTables.students.map((row) => row.grade_level),
    ...state.dashboardTables.returned.map((row) => row.borrower_type === 'student' ? row.grade_level : ''),
  ]
    .filter(Boolean)
    .filter((value, index, arr) => arr.indexOf(value) === index)
    .sort((a, b) => String(a).localeCompare(String(b), 'th', { numeric: true, sensitivity: 'base' }));

  select.innerHTML = '<option value="">ทุกห้อง</option>';
  classes.forEach((className) => {
    select.insertAdjacentHTML('beforeend', `<option value="${escapeAttr(className)}">${escapeHtml(className)}</option>`);
  });
  if (current && classes.includes(current)) {
    select.value = current;
  } else {
    select.value = '';
    state.dashboardClassFilter = '';
  }
}

function dashboardRowClass(type, row) {
  const status = type === 'devices' ? row.device_status : row.status;
  if (type === 'returned' || status === 'คืนแล้ว') return 'row-returned';
  if (status === 'ส่งซ่อม') return 'row-repair';
  if (type === 'devices' && status === 'ว่าง') return 'row-ready';
  return 'row-borrowing';
}

function filterDashboardRows(rows, type) {
  const q = normalizeSearch(state.dashboardSearch);
  const classFilter = state.dashboardClassFilter;
  return rows.filter((row) => {
    if (classFilter && type !== 'teachers' && type !== 'available' && type !== 'devices' && row.grade_level !== classFilter) return false;
    if (!q) return true;
    const haystack = type === 'available'
      ? [row.device_key, row.asset_no, 'ว่าง']
      : type === 'devices'
        ? [row.asset_no, row.device_key, row.device_status, row.borrower_id, row.full_name, row.grade_level]
        : [row.borrower_id, row.full_name, row.grade_level, row.device_key, row.asset_no, row.status];
    return normalizeSearch(haystack.join(' ')).includes(q);
  });
}

function sortDashboardRowsForView(rows, type) {
  if (!state.dashboardClassFilter || (type !== 'students' && type !== 'returned')) return rows;
  return rows.slice().sort((a, b) => String(a.borrower_id || '').localeCompare(
    String(b.borrower_id || ''),
    'th',
    { numeric: true, sensitivity: 'base' }
  ));
}

function renderCharts(dashboard) {
  const available = Number(dashboard.available || 0);
  const borrowed = Number(dashboard.borrowed || 0);
  const repair = Number(dashboard.repairing || 0);
  const total = Math.max(available + borrowed + repair, 1);
  const availableDeg = (available / total) * 360;
  const borrowedDeg = availableDeg + (borrowed / total) * 360;
  document.getElementById('statusDonut').style.background = `conic-gradient(#15803d 0deg ${availableDeg}deg, #b45309 ${availableDeg}deg ${borrowedDeg}deg, #b91c1c ${borrowedDeg}deg 360deg)`;
  document.getElementById('legendAvailable').textContent = available;
  document.getElementById('legendBorrowed').textContent = borrowed;
  document.getElementById('legendRepair').textContent = repair;

  const teacherCount = dashboard.teacher_count ?? state.dashboardTables.teachers.length;
  const studentCount = Math.max(0, (dashboard.active_transactions ?? state.dashboardTables.students.length + teacherCount) - teacherCount);
  const activeTotal = Math.max(studentCount + teacherCount, 1);
  document.getElementById('studentBar').style.width = `${(studentCount / activeTotal) * 100}%`;
  document.getElementById('teacherBar').style.width = `${(teacherCount / activeTotal) * 100}%`;
  document.getElementById('studentBarText').textContent = studentCount;
  document.getElementById('teacherBarText').textContent = teacherCount;
}

function normalizeSearch(value) {
  return String(value || '').replace(/\s+/g, '').toLowerCase();
}

async function onAssignDevice(event) {
  event.preventDefault();
  const button = event.target.querySelector('button[type="submit"]');
  if (button.disabled) return;
  setButtonBusy(button, true, 'กำลังบันทึก...');
  try {
    const borrowerType = document.getElementById('assignBorrowerType').value;
    const res = await api('assignDevice', {
      borrower_type: borrowerType,
      student_id: document.getElementById('assignStudentId').value,
      teacher_name: document.getElementById('assignTeacherName').value,
      device_key: document.getElementById('assignDeviceKey').value,
      borrow_date: document.getElementById('assignBorrowDate').value,
      note: document.getElementById('assignNote').value,
    });
    toast(res.message || 'บันทึกสำเร็จ');
    event.target.reset();
    setTodayDefaults();
    loadAvailableDeviceOptions();
    loadPublicDashboard();
    loadClasses();
  } catch (error) {
    toast(error.message, true);
  } finally {
    setButtonBusy(button, false);
  }
}

async function loadAvailableDeviceOptions() {
  renderAvailableDeviceLoading();
  try {
    const devices = await api('listAvailableDevices');
    state.availableDevices = devices;
    const select = document.getElementById('assignDeviceKey');
    const current = select.value;
    select.innerHTML = '<option value="">เลือกเลขเครื่องที่ว่าง</option>';

    devices.forEach((device) => {
      const label = device.asset_no
        ? `${device.asset_no} · ${device.device_key}`
        : device.device_key;
      select.insertAdjacentHTML('beforeend', `<option value="${escapeAttr(device.device_key)}">${escapeHtml(label)}</option>`);
    });

    if (current && devices.some((device) => String(device.device_key) === String(current))) {
      select.value = current;
    }

    if (!devices.length) {
      select.innerHTML = '<option value="">ไม่มีเครื่องว่าง</option>';
    }
    renderAvailableDevicePanel();
  } catch (error) {
    toast(error.message, true);
  }
}

function showAssignMode(mode) {
  document.querySelectorAll('.assign-mode-btn').forEach((button) => {
    button.classList.toggle('active', button.dataset.assignMode === mode);
  });
  document.getElementById('assignClassMode').classList.toggle('hidden', mode !== 'class');
  document.getElementById('assignForm').classList.toggle('hidden', mode !== 'single');
  if (mode === 'class') {
    loadClasses();
    loadAvailableDeviceOptions();
  }
}

function updateAssignBorrowerFields() {
  const type = document.getElementById('assignBorrowerType').value;
  const isTeacher = type === 'teacher';
  const studentInput = document.getElementById('assignStudentId');
  document.getElementById('assignStudentLabel').textContent = isTeacher ? 'รหัสครู (ใส่ 0 ได้)' : 'รหัสนักเรียน';
  studentInput.required = !isTeacher;
  if (isTeacher) studentInput.value = '0';
  document.getElementById('assignTeacherNameWrap').classList.toggle('hidden', !isTeacher);
  document.getElementById('assignTeacherName').required = isTeacher;
}

async function loadClasses() {
  try {
    const classes = await api('listClasses');
    const select = document.getElementById('classSelect');
    const assignSelect = document.getElementById('assignClassSelect');
    const current = select.value;
    const assignCurrent = assignSelect.value;
    select.innerHTML = '<option value="">เลือกห้องเรียน / ครู</option>';
    assignSelect.innerHTML = '<option value="">เลือกห้องเรียน</option>';
    classes.forEach((className) => {
      select.insertAdjacentHTML('beforeend', `<option value="${escapeAttr(className)}">${escapeHtml(className)}</option>`);
      if (className !== 'ครู') {
        assignSelect.insertAdjacentHTML('beforeend', `<option value="${escapeAttr(className)}">${escapeHtml(className)}</option>`);
      }
    });
    if (current) select.value = current;
    if (assignCurrent) assignSelect.value = assignCurrent;
  } catch (error) {
    toast(error.message, true);
  }
}

const assignmentsById = new Map();
function changeAssignRoom() {
  const select = document.getElementById('assignClassSelect');
  if (assignmentsById.size && !confirm('เปลี่ยนห้องและยกเลิกรายการที่เลือกไว้?')) {
    select.value = select.dataset.room;
    return;
  }
  assignmentsById.clear();
  select.dataset.room = select.value;
  state.assignClassStudents = [];
  document.getElementById('assignClassTable').replaceChildren();
  renderAssignClassMeta();
  if (select.value) loadAssignClassStudents();
}

function changeReturnRoom() {
  const select = document.getElementById('classSelect');
  if (document.querySelector('.return-check:checked, #borrowersTable details[open]') && !confirm('โหลดรายชื่อใหม่และยกเลิกการเลือกคืน?')) {
    select.value = select.dataset.room;
    return;
  }
  select.dataset.room = select.value;
  document.getElementById('selectAllReturn').checked = false;
  document.getElementById('borrowersTable').replaceChildren();
  if (select.value) loadBorrowers();
}

async function loadAssignClassStudents() {
  const gradeLevel = document.getElementById('assignClassSelect').value;
  if (!gradeLevel) {
    toast('กรุณาเลือกห้องเรียน', true);
    return;
  }

  const button = document.getElementById('loadClassStudentsBtn');
  setButtonBusy(button, true, 'กำลังดึงรายชื่อ...');
  setTableLoading('assignClassTable', 5, 'กำลังโหลดรายชื่อนักเรียน...');
  document.getElementById('assignClassMeta').textContent = 'กำลังดึงรายชื่อจากฐานข้อมูล กรุณารอสักครู่...';
  try {
    const [students] = await Promise.all([api('getStudentsByClass', { grade_level: gradeLevel }),loadAvailableDeviceOptions()]);
    if (gradeLevel !== document.getElementById('assignClassSelect').value) return;
    for (const [id,key] of assignmentsById) {
      if (!students.some(s => String(s.student_id) === id && !s.already_borrowing) ||
          !state.availableDevices.some(d => String(d.device_key) === key)) assignmentsById.delete(id);
    }
    state.assignClassStudents = students;
    state.assignStudentSearch = '';
    document.getElementById('assignStudentSearchInput').value = '';
    renderAssignClassTable();
  } catch (error) {
    toast(error.message, true);
  } finally {
    setButtonBusy(button, false);
  }
}

function renderAssignClassTable(students = state.assignClassStudents) {
  const tbody = document.getElementById('assignClassTable');
  const meta = document.getElementById('assignClassMeta');
  const selectedByStudent = Object.fromEntries(assignmentsById);
  const rows = filterAssignStudents(students);
  const readyCount = students.filter((student) => !student.already_borrowing).length;
  const selectedCount = Object.keys(selectedByStudent).length;

  tbody.innerHTML = '';
  meta.textContent = students.length
    ? `พบ ${students.length} คน | พร้อมยืม ${readyCount} คน | เลือกเครื่องแล้ว ${selectedCount} คน | แสดง ${rows.length} คน`
    : 'ยังไม่มีรายชื่อนักเรียน';

  rows.forEach((student) => {
    tbody.insertAdjacentHTML('beforeend', `
      <tr class="${student.already_borrowing ? 'row-borrowing' : 'row-ready'}">
        <td>${escapeHtml(student.grade_level || '-')}</td>
        <td>${escapeHtml(student.student_id)}</td>
        <td>${escapeHtml(student.full_name)}</td>
        <td>${student.already_borrowing ? statusBadge('กำลังยืม') : statusBadge('พร้อมยืม')}</td>
        <td>
          <select class="input class-device-select" data-student-id="${escapeAttr(student.student_id)}" ${student.already_borrowing ? 'disabled' : ''}>
            <option value="">เลือกเครื่อง</option>
            ${state.availableDevices.map((device) => {
              const label = device.asset_no ? `${device.asset_no} · ${device.device_key}` : device.device_key;
              const selected = String(selectedByStudent[student.student_id] || '') === String(device.device_key) ? ' selected' : '';
              return `<option value="${escapeAttr(device.device_key)}"${selected}>${escapeHtml(label)}</option>`;
            }).join('')}
          </select>
        </td>
      </tr>
    `);
  });
  document.querySelectorAll('.class-device-select').forEach((select) => {
    select.addEventListener('change', () => {
      if (select.value) assignmentsById.set(select.dataset.studentId,select.value);
      else assignmentsById.delete(select.dataset.studentId);
      renderAssignClassMeta();
    });
  });
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="text-center text-slate-500">ไม่พบนักเรียนตามเงื่อนไขนี้</td></tr>';
  }
}

function renderAssignClassMeta() {
  const meta = document.getElementById('assignClassMeta');
  const students = state.assignClassStudents;
  const rows = filterAssignStudents(students);
  const readyCount = students.filter((student) => !student.already_borrowing).length;
  const selectedCount = assignmentsById.size;
  meta.textContent = students.length
    ? `พบ ${students.length} คน | พร้อมยืม ${readyCount} คน | เลือกเครื่องแล้ว ${selectedCount} คน | แสดง ${rows.length} คน`
    : 'ยังไม่มีรายชื่อนักเรียน';
}

function filterAssignStudents(students) {
  const q = normalizeSearch(state.assignStudentSearch);
  if (!q) return students;
  return students.filter((student) => normalizeSearch([
    student.student_id,
    student.full_name,
    student.grade_level,
  ].join(' ')).includes(q));
}

function renderAvailableDevicePanel() {
  const list = document.getElementById('assignAvailableList');
  if (!list) return;
  const devices = state.availableDevices || [];
  document.getElementById('availableSummary').textContent = 'เครื่องว่าง ' + devices.length + ' เครื่อง';
  if (!devices.length) {
    list.innerHTML = '<p class="empty-state">ยังไม่มีเครื่องว่างในระบบ</p>';
    return;
  }
  list.innerHTML = devices.slice(0, 80).map((device) => `
    <div class="device-chip" title="${escapeAttr([device.device_key, device.asset_no].filter(Boolean).join(' - '))}">
      <strong>${escapeHtml(device.device_key || '-')}</strong>
      <span>${escapeHtml(device.asset_no || 'ไม่มีเลขทรัพย์สิน')}</span>
    </div>
  `).join('');
}

async function onBulkAssignDevices() {
  const assignments = Array.from(assignmentsById, ([student_id,device_key]) => ({student_id,device_key}));
  if (assignments.length && state.assignStudentSearch && !confirm('บันทึกทั้ง ' + assignments.length + ' คน รวมรายการที่ซ่อนจากการค้นหา?')) return;
  const duplicate = findDuplicate(assignments.map((item) => item.device_key));
  if (duplicate) {
    toast(`เลือกเครื่อง ${duplicate} ซ้ำ`, true);
    return;
  }
  if (!assignments.length) {
    toast('กรุณาเลือกเครื่องอย่างน้อย 1 คน', true);
    return;
  }

  const button = document.getElementById('bulkAssignBtn');
  setButtonBusy(button, true, 'กำลังบันทึก...');
  try {
    const res = await api('bulkAssignDevices', {
      assignments,
      borrow_date: document.getElementById('assignBorrowDate').value,
      note: 'ยืมรายห้อง',
    });
    toast(`${res.message}: สำเร็จ ${res.assigned_count}, ข้าม ${res.skipped_count}`);
    assignmentsById.clear();
    loadAssignClassStudents();
    loadPublicDashboard();
  } catch (error) {
    toast(error.message, true);
  } finally {
    setButtonBusy(button, false);
  }
}

function findDuplicate(values) {
  const seen = new Set();
  for (const value of values) {
    if (seen.has(value)) return value;
    seen.add(value);
  }
  return '';
}

async function loadBorrowers() {
  const gradeLevel = document.getElementById('classSelect').value;
  if (!gradeLevel) {
    toast('กรุณาเลือกห้องเรียน / ครู', true);
    return;
  }

  const button = document.getElementById('loadBorrowersBtn');
  setButtonBusy(button, true, 'กำลังดึงรายชื่อ...');
  setTableLoading('borrowersTable', 6, 'กำลังโหลดรายการที่ยืมอยู่...');
  try {
    const rows = await api('getBorrowersByClass', { grade_level: gradeLevel });
    if (gradeLevel !== document.getElementById('classSelect').value) return;
    const tbody = document.getElementById('borrowersTable');
    tbody.innerHTML = '';
    rows.forEach((row) => {
      tbody.insertAdjacentHTML('beforeend', `
        <tr>
          <td><input class="return-check" type="checkbox" value="${escapeAttr(row.transaction_id)}"></td>
          <td>${escapeHtml(row.grade_level || '-')}</td>
          <td>${escapeHtml(row.student_id || '-')}</td>
          <td>${escapeHtml(row.full_name || '-')}</td>
          <td>${escapeHtml(row.device_key || '-')}<details><summary>ตรวจอุปกรณ์คืน</summary>${[['pen', 'ปากกา'], ['pen_charger', 'ที่ชาร์จปากกา'], ['charger', 'สายชาร์จ / ที่ชาร์จเครื่อง']].map(([key, label]) => `<label style="display:block;margin-top:8px">${label}<select class="input" data-accessory="${key}" aria-label="${label}">${['ยังไม่ได้ตรวจ', 'ครบ', 'ขาด', 'ชำรุด'].map((value) => `<option>${value}</option>`).join('')}</select></label>`).join('')}<label style="display:block;margin-top:8px">หมายเหตุ<textarea class="input" data-accessory="note" maxlength="2000" rows="2"></textarea></label></details></td>
          <td>${escapeHtml(row.borrow_date || '-')}</td>
        </tr>
      `);
    });

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center text-slate-500">ไม่พบรายการกำลังยืม</td></tr>';
    }
  } catch (error) {
    toast(error.message, true);
  } finally {
    setButtonBusy(button, false);
  }
}

function renderDashboardLoading() {
  const tbody = document.getElementById('dashboardTableRows');
  const meta = document.getElementById('dashboardTableMeta');
  document.body.classList.add('dashboard-loading');
  document.body.classList.remove('dashboard-refreshing');
  ['totalDevices', 'availableDevices', 'borrowedDevices', 'repairDevices', 'totalStudents'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = '...';
  });
  if (meta) meta.textContent = 'กำลังโหลดข้อมูลล่าสุด...';
  if (tbody) setTableLoading('dashboardTableRows', state.activeDashboardTable === 'available' ? 3 : 7, 'กำลังโหลดตารางติดตาม...');
}

function renderDashboardRefreshing() {
  const meta = document.getElementById('dashboardTableMeta');
  document.body.classList.remove('dashboard-loading');
  document.body.classList.add('dashboard-refreshing');
  if (meta) meta.textContent = 'แสดงข้อมูลล่าสุดที่เคยโหลดไว้ · กำลังอัปเดต...';
  renderActiveDashboardTable();
}

function renderAvailableDeviceLoading() {
  const list = document.getElementById('assignAvailableList');
  if (!list) return;
  list.innerHTML = `
    <div class="loading-card"></div>
    <div class="loading-card"></div>
    <div class="loading-card"></div>
  `;
}

function setTableLoading(tbodyId, colspan, message) {
  const tbody = document.getElementById(tbodyId);
  if (!tbody) return;
  tbody.innerHTML = `
    <tr class="loading-row">
      <td colspan="${colspan}">
        <span class="loading-dot" aria-hidden="true"></span>
        ${escapeHtml(message)}
      </td>
    </tr>
  `;
}

function toggleAllReturns(event) {
  document.querySelectorAll('.return-check').forEach((checkbox) => {
    checkbox.checked = event.target.checked;
  });
}

async function onBulkReturn() {
  const transactionIds = Array.from(document.querySelectorAll('.return-check:checked')).map((el) => el.value);
  if (!transactionIds.length) {
    toast('กรุณาเลือกรายการที่ต้องการคืน', true);
    return;
  }

  const button = document.getElementById('bulkReturnBtn');
  setButtonBusy(button, true, 'กำลังคืนเครื่อง...');
  try {
    const res = await api('bulkReturn', {
      transaction_ids: transactionIds,
      inspections: Object.fromEntries(Array.from(document.querySelectorAll('.return-check:checked')).map((checkbox) => [checkbox.value, Object.fromEntries(Array.from(checkbox.closest('tr').querySelectorAll('[data-accessory]')).map((input) => [input.dataset.accessory, input.value]))])),
      return_date: document.getElementById('returnDate').value,
    });
    toast(res.message || 'คืนเครื่องสำเร็จ');
    document.getElementById('selectAllReturn').checked = false;
    loadBorrowers();
    loadAvailableDeviceOptions();
    loadPublicDashboard();
  } catch (error) {
    toast(error.message, true);
  } finally {
    setButtonBusy(button, false);
  }
}


async function loadBorrowRequests() {
  const tbody = document.getElementById('borrowRequestTable');
  const meta = document.getElementById('borrowRequestMeta');
  if (!tbody) return;
  setTableLoading('borrowRequestTable', 8, 'กำลังโหลดรายการคำขอยืม...');
  if (meta) meta.textContent = 'กำลังโหลดคำขอล่าสุด...';
  try {
    const rows = await api('listBorrowRequests', {
      status: document.getElementById('borrowRequestStatusFilter').value,
      query: document.getElementById('borrowRequestSearch').value,
      limit: 200,
    });
    state.borrowRequests = rows || [];
    renderBorrowRequests();
  } catch (error) {
    toast(error.message, true);
    tbody.innerHTML = '<tr><td colspan="9" class="text-center text-slate-500">โหลดรายการคำขอไม่สำเร็จ</td></tr>';
  }
}

function renderBorrowRequests() {
  const tbody = document.getElementById('borrowRequestTable');
  const meta = document.getElementById('borrowRequestMeta');
  const rows = state.borrowRequests || [];
  tbody.innerHTML = '';
  if (meta) meta.textContent = `แสดง ${rows.length} รายการล่าสุด`;

  rows.forEach((row) => {
    tbody.insertAdjacentHTML('beforeend', `
      <tr>
        <td>${requestStatusBadge(row.request_status)}</td>
        <td>${escapeHtml(row.student_id || '-')}</td>
        <td>${escapeHtml(row.full_name || '-')}</td>
        <td>${escapeHtml(row.parent_name || '-')}</td>
        <td>${escapeHtml(row.grade_level || '-')}</td>
        <td>${escapeHtml(row.phone || '-')}</td>
        <td class="request-address">${escapeHtml(row.address || '-')}</td>
        <td>${escapeHtml(row.created_at || '-')}</td>
        <td>
          <select class="input request-status-select" data-request-id="${escapeAttr(row.request_id)}" data-previous-value="${escapeAttr(row.request_status || '')}">
            ${['รอตรวจสอบ', 'อนุมัติแล้ว', 'ปฏิเสธ', 'ยกเลิก'].map((status) => `
              <option value="${escapeAttr(status)}"${String(row.request_status || '') === status ? ' selected' : ''}>${escapeHtml(status)}</option>
            `).join('')}
          </select>
        </td>
      </tr>
    `);
  });

  document.querySelectorAll('.request-status-select').forEach((select) => {
    select.addEventListener('change', () => updateBorrowRequestStatus(select));
  });

  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="9" class="text-center text-slate-500">ยังไม่มีรายการคำขอตามเงื่อนไขนี้</td></tr>';
  }
}

async function updateBorrowRequestStatus(select) {
  const previousText = select.dataset.previousValue || '';
  select.disabled = true;
  try {
    const res = await api('updateBorrowRequestStatus', {
      request_id: select.dataset.requestId,
      request_status: select.value,
    });
    toast(res.message || 'อัปเดตสถานะคำขอสำเร็จ');
    select.dataset.previousValue = select.value;
    loadBorrowRequests();
  } catch (error) {
    if (previousText) select.value = previousText;
    toast(error.message, true);
  } finally {
    select.disabled = false;
  }
}

async function loadDeviceReport() {
  const button = document.getElementById('loadDeviceReportBtn');
  setButtonBusy(button, true, 'กำลังโหลด...');
  setTableLoading('deviceReportTable', 8, 'กำลังโหลดทะเบียนเครื่องล่าสุด...');
  try {
    await fetchLatestDeviceReport();
  } catch (error) {
    toast(error.message, true);
  } finally {
    setButtonBusy(button, false);
  }
}

async function fetchLatestDeviceReport() {
  const report = await api('listDeviceTrackingReport');
  state.availableDeviceReport = report.devices || [];
  renderDeviceReport(report);
  return report;
}

function renderDeviceReport(report = {}) {
  const rows = report.devices || state.availableDeviceReport || [];
  const tbody = document.getElementById('deviceReportTable');
  const meta = document.getElementById('deviceReportMeta');
  const generated = document.getElementById('deviceReportGeneratedAt');
  tbody.innerHTML = '';
  if (meta) {
    meta.textContent = `เครื่องทั้งหมด ${report.total_devices ?? rows.length} เครื่อง · กำลังยืม ${report.total_borrowed ?? 0} เครื่อง · ว่าง ${report.total_available ?? 0} เครื่อง`;
  }
  if (generated) generated.textContent = `อัปเดต ${report.generated_at || '-'}`;

  rows.forEach((row, index) => {
    tbody.insertAdjacentHTML('beforeend', `
      <tr class="${dashboardRowClass('devices', row)}">
        <td>${index + 1}</td>
        <td>${escapeHtml(row.asset_no || '-')}</td>
        <td>${escapeHtml(row.device_key || '-')}</td>
        <td>${statusBadge(row.device_status || 'ไม่ระบุ')}</td>
        <td>${escapeHtml(row.borrower_id || '-')}</td>
        <td>${escapeHtml(row.full_name || '-')}</td>
        <td>${escapeHtml(row.grade_level || '-')}</td>
        <td>${escapeHtml(row.borrow_date || '-')}</td>
      </tr>
    `);
  });

  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="text-center text-slate-500">ไม่พบข้อมูลเครื่องในระบบ</td></tr>';
  }
}

async function printDeviceReport() {
  const button = document.getElementById('printDeviceReportBtn');
  setButtonBusy(button, true, 'กำลังเตรียม...');
  try {
    const report = await fetchLatestDeviceReport();
    if (!report.devices?.length) {
      toast('ไม่มีข้อมูลเครื่องสำหรับพิมพ์', true);
      return;
    }
    window.print();
  } catch (error) {
    toast(error.message, true);
  } finally {
    setButtonBusy(button, false);
  }
}

async function downloadDeviceReportExcel() {
  const button = document.getElementById('downloadDeviceReportBtn');
  setButtonBusy(button, true, 'กำลังสร้าง Excel...');
  try {
    const report = await fetchLatestDeviceReport();
    const rows = report.devices || [];
    if (!rows.length) {
      toast('ไม่มีข้อมูลเครื่องสำหรับดาวน์โหลด', true);
      return;
    }

    const workbook = XLSX.utils.book_new();
    appendDeviceTrackingSheet(workbook, 'เครื่องทั้งหมด', rows);
    appendDeviceTrackingSheet(workbook, 'กำลังยืม', report.borrowed || rows.filter(isBorrowedDeviceRow));
    appendDeviceTrackingSheet(workbook, 'เครื่องว่าง', report.available || rows.filter((row) => row.device_status === 'ว่าง'));

    const summarySheet = XLSX.utils.aoa_to_sheet([
      ['สรุปรายงานทะเบียนเครื่อง'],
      [`สร้างเมื่อ: ${report.generated_at || '-'}`],
      [`เครื่องทั้งหมด: ${report.total_devices ?? rows.length}`],
      [`กำลังยืม: ${report.total_borrowed ?? 0}`],
      [`เครื่องว่าง: ${report.total_available ?? 0}`],
      [`ปรับสถานะอัตโนมัติ: ${report.synced_devices || 0} เครื่อง`],
    ]);
    summarySheet['!cols'] = [{ wch: 54 }];
    XLSX.utils.book_append_sheet(workbook, summarySheet, 'สรุป');

    XLSX.writeFile(workbook, `ทะเบียนเครื่อง-Chromebook-${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast(`ดาวน์โหลดทะเบียนเครื่องทั้งหมด ${rows.length} เครื่องแล้ว`);
  } catch (error) {
    toast(error.message, true);
  } finally {
    setButtonBusy(button, false);
  }
}

function appendDeviceTrackingSheet(workbook, sheetName, rows) {
  const worksheetRows = [
    ['ลำดับ', 'เลขที่ทรัพย์สิน', 'รหัสเครื่อง', 'สถานะ', 'รหัสผู้ถือ', 'ผู้ถือปัจจุบัน', 'ชั้น+ห้อง', 'วันที่ยืม'],
    ...(rows || []).map((row, index) => [
      index + 1,
      row.asset_no || '',
      row.device_key || '',
      row.device_status || '',
      row.borrower_id || '',
      row.full_name || '',
      row.grade_level || '',
      row.borrow_date || '',
    ]),
  ];
  const worksheet = XLSX.utils.aoa_to_sheet(worksheetRows);
  worksheet['!cols'] = [
    { wch: 9 },
    { wch: 30 },
    { wch: 28 },
    { wch: 13 },
    { wch: 14 },
    { wch: 32 },
    { wch: 14 },
    { wch: 14 },
  ];
  worksheet['!autofilter'] = { ref: `A1:H${worksheetRows.length}` };
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
}

function isBorrowedDeviceRow(row) {
  const status = String(row.device_status || '').trim();
  return status === 'ถูกยืม' || status === 'กำลังยืม';
}

async function loadBulkLoanGradeOptions() {
  const select = document.getElementById('unborrowedGradeSelect');
  const button = document.getElementById('downloadUnborrowedStudentsBtn');
  const auditButton = document.getElementById('downloadAnnualAuditBtn');
  const current = select.value;
  select.disabled = true;
  button.disabled = true;
  auditButton.disabled = true;
  select.innerHTML = '<option value="">กำลังโหลดระดับชั้น...</option>';
  try {
    const groups = await api('listGradeGroups');
    select.innerHTML = '<option value="">เลือกระดับชั้น</option>' + (groups || []).map((group) => `
      <option value="${escapeAttr(group.grade_prefix)}">
        ${escapeHtml(group.grade_prefix)} · ${group.room_count || 0} ห้อง · ${group.student_count || 0} คน
      </option>
    `).join('');
    if (current && (groups || []).some((group) => group.grade_prefix === current)) select.value = current;
    button.disabled = !select.value;
    auditButton.disabled = !select.value;
  } catch (error) {
    select.innerHTML = '<option value="">โหลดระดับชั้นไม่สำเร็จ</option>';
    toast(error.message, true);
  } finally {
    select.disabled = false;
  }
}

async function downloadAnnualStudentDeviceAudit() {
  const gradePrefix = document.getElementById('unborrowedGradeSelect').value;
  const button = document.getElementById('downloadAnnualAuditBtn');
  const meta = document.getElementById('unborrowedExportMeta');
  if (!gradePrefix) {
    toast('กรุณาเลือกระดับชั้น', true);
    return;
  }

  setButtonBusy(button, true, 'กำลังสร้างไฟล์ตรวจ...');
  meta.textContent = 'กำลังรวมรายชื่อผู้ยืมและผู้ที่ยังไม่ได้ยืมแยกตามห้อง...';
  try {
    const report = await api('listAnnualStudentDeviceAudit', { grade_prefix: gradePrefix });
    if (!report.total_students) {
      meta.textContent = `${gradePrefix} ไม่พบรายชื่อนักเรียน`;
      toast(`ไม่พบรายชื่อนักเรียน ${gradePrefix}`, true);
      return;
    }

    const workbook = XLSX.utils.book_new();
    const usedSheetNames = new Set();
    (report.rooms || []).forEach((room) => {
      const worksheetRows = [
        ['เลขที่', 'รหัสนักเรียน', 'ชื่อ-สกุล', 'ชั้น+ห้อง', 'สถานะยืม', 'เลขที่ทรัพย์สิน', 'รหัสเครื่อง', 'วันที่ยืม', 'หมายเหตุ'],
        ...(room.students || []).map((student) => [
          student.no || '',
          String(student.student_id || ''),
          student.full_name || '',
          student.grade_level || room.grade_level || '',
          student.borrow_status || '',
          student.asset_no || '',
          student.device_key || '',
          student.borrow_date || '',
          '',
        ]),
      ];
      const worksheet = XLSX.utils.aoa_to_sheet(worksheetRows);
      worksheet['!cols'] = [
        { wch: 9 },
        { wch: 18 },
        { wch: 32 },
        { wch: 14 },
        { wch: 14 },
        { wch: 28 },
        { wch: 28 },
        { wch: 16 },
        { wch: 30 },
      ];
      worksheet['!autofilter'] = { ref: `A1:I${worksheetRows.length}` };
      XLSX.utils.book_append_sheet(workbook, worksheet, makeUniqueSheetName(room.grade_level, usedSheetNames));
    });

    const summarySheet = XLSX.utils.aoa_to_sheet([
      ['สรุปไฟล์ตรวจประจำปี'],
      [`ระดับชั้น: ${report.grade_prefix}`],
      [`จำนวนห้อง: ${report.room_count}`],
      [`นักเรียนทั้งหมด: ${report.total_students}`],
      [`ยืมแล้ว: ${report.total_borrowed}`],
      [`ยังไม่ได้ยืม: ${report.total_unborrowed}`],
      [`สร้างเมื่อ: ${report.generated_at}`],
      ['เลขที่ในแต่ละห้องเรียงใหม่จากรหัสนักเรียน เพื่อใช้ตรวจสอบรายปีได้ง่าย'],
    ]);
    summarySheet['!cols'] = [{ wch: 72 }];
    XLSX.utils.book_append_sheet(workbook, summarySheet, makeUniqueSheetName('สรุป', usedSheetNames));

    const filenameGrade = gradePrefix.replace(/[\\/:*?"<>|]/g, '-');
    XLSX.writeFile(workbook, `ตรวจประจำปี-${filenameGrade}-สถานะยืมเครื่อง-${new Date().toISOString().slice(0, 10)}.xlsx`);
    meta.textContent = `ไฟล์ตรวจประจำปี: ${report.total_students} คน · ยืมแล้ว ${report.total_borrowed} · ยังไม่ได้ยืม ${report.total_unborrowed}`;
    toast(`สร้างไฟล์ตรวจประจำปี ${gradePrefix} แยก ${report.room_count} ห้องแล้ว`);
  } catch (error) {
    meta.textContent = error.message;
    toast(error.message, true);
  } finally {
    setButtonBusy(button, false);
  }
}

async function downloadUnborrowedStudentsWorkbook() {
  const gradePrefix = document.getElementById('unborrowedGradeSelect').value;
  const button = document.getElementById('downloadUnborrowedStudentsBtn');
  const meta = document.getElementById('unborrowedExportMeta');
  if (!gradePrefix) {
    toast('กรุณาเลือกระดับชั้น', true);
    return;
  }

  setButtonBusy(button, true, 'กำลังสร้าง Excel...');
  meta.textContent = 'กำลังตรวจรายชื่อนักเรียนที่ยังไม่มีรายการยืม...';
  try {
    const report = await api('listUnborrowedStudentsByGrade', { grade_prefix: gradePrefix });
    if (!report.total_students) {
      meta.textContent = `${gradePrefix} ไม่มีนักเรียนที่รอจัดเครื่อง`;
      toast(`นักเรียน ${gradePrefix} มีรายการยืมครบแล้ว`, true);
      return;
    }

    const workbook = XLSX.utils.book_new();
    const usedSheetNames = new Set();
    (report.rooms || []).forEach((room) => {
      const worksheetRows = [
        ['รหัสนักเรียน', 'เลขที่', 'ชื่อ-สกุล', 'ชั้น+ห้อง', 'เลขที่ทรัพย์สิน', 'วันที่ยืม', 'หมายเหตุ'],
        ...(room.students || []).map((student) => [
          String(student.student_id || ''),
          student.student_no || '',
          student.full_name || '',
          student.grade_level || room.grade_level || '',
          '',
          '',
          '',
        ]),
      ];
      const worksheet = XLSX.utils.aoa_to_sheet(worksheetRows);
      worksheet['!cols'] = [
        { wch: 18 },
        { wch: 9 },
        { wch: 32 },
        { wch: 14 },
        { wch: 28 },
        { wch: 16 },
        { wch: 30 },
      ];
      worksheet['!autofilter'] = { ref: `A1:G${worksheetRows.length}` };
      XLSX.utils.book_append_sheet(workbook, worksheet, makeUniqueSheetName(room.grade_level, usedSheetNames));
    });

    const guideSheet = XLSX.utils.aoa_to_sheet([
      ['วิธีใช้ไฟล์รายชื่อนักเรียนที่ยังไม่ได้ยืม'],
      [`ระดับชั้น: ${report.grade_prefix}`],
      [`จำนวน: ${report.total_students} คน จาก ${report.room_count} ห้อง`],
      [`สร้างเมื่อ: ${report.generated_at}`],
      ['เลขที่ในแต่ละห้องเรียงใหม่จากรหัสนักเรียน เพื่อใช้ตรวจสอบรายปีได้ง่าย'],
      ['1. เปิดชีตของแต่ละห้องแล้วกรอกเฉพาะคอลัมน์ “เลขที่ทรัพย์สิน”'],
      ['2. วันที่ยืมเว้นว่างได้ ระบบจะใช้วันที่อัปโหลดไฟล์'],
      ['3. แถวที่ไม่กรอกเลขที่ทรัพย์สินจะถูกข้ามโดยอัตโนมัติ'],
      ['4. อัปโหลดไฟล์นี้กลับที่เมนู “นำเข้ารายการยืมด้วย Excel”'],
    ]);
    guideSheet['!cols'] = [{ wch: 88 }];
    XLSX.utils.book_append_sheet(workbook, guideSheet, makeUniqueSheetName('คำแนะนำ', usedSheetNames));

    const filenameGrade = gradePrefix.replace(/[\\/:*?"<>|]/g, '-');
    XLSX.writeFile(workbook, `รายชื่อ${filenameGrade}-ยังไม่ได้ยืม-${new Date().toISOString().slice(0, 10)}.xlsx`);
    meta.textContent = `ดาวน์โหลดแล้ว ${report.total_students} คน แยก ${report.room_count} ห้อง`;
    toast(`สร้างรายชื่อ ${gradePrefix} ที่ยังไม่ได้ยืม ${report.total_students} คนแล้ว`);
  } catch (error) {
    meta.textContent = error.message;
    toast(error.message, true);
  } finally {
    setButtonBusy(button, false);
  }
}

function makeUniqueSheetName(value, usedNames) {
  const base = String(value || 'ห้อง')
    .replace(/[\\/?*\[\]:]/g, '_')
    .slice(0, 31) || 'ห้อง';
  let name = base;
  let suffix = 2;
  while (usedNames.has(name)) {
    const tail = `_${suffix++}`;
    name = base.slice(0, 31 - tail.length) + tail;
  }
  usedNames.add(name);
  return name;
}

function downloadBulkLoanTemplate() {
  const today = new Date().toISOString().slice(0, 10);
  const workbook = XLSX.utils.book_new();
  const loanSheet = XLSX.utils.aoa_to_sheet([
    ['รหัสนักเรียน', 'ชื่อ-สกุล', 'ชั้น+ห้อง', 'เลขที่ทรัพย์สิน', 'วันที่ยืม', 'หมายเหตุ'],
    ['9246', 'ตัวอย่าง นักเรียน', 'ม.4/1', '2197/2569', today, 'ยืมด้วยไฟล์ Excel'],
    ['9247', 'ตัวอย่าง นักเรียน', 'ม.4/1', '2198/2569', today, ''],
  ]);
  loanSheet['!cols'] = [
    { wch: 18 },
    { wch: 32 },
    { wch: 14 },
    { wch: 24 },
    { wch: 16 },
    { wch: 34 },
  ];

  const guideSheet = XLSX.utils.aoa_to_sheet([
    ['คำแนะนำการกรอกไฟล์'],
    ['1. แถวที่ 1 ต้องเป็นหัวตาราง และห้ามเปลี่ยนชื่อคอลัมน์'],
    ['2. เริ่มกรอกข้อมูลตั้งแต่แถวที่ 2 โดยหนึ่งคนต่อหนึ่งแถว'],
    ['3. รหัสนักเรียนและเลขที่ทรัพย์สินเป็นข้อมูลจำเป็น'],
    ['4. ตั้งคอลัมน์ “รหัสนักเรียน” และ “เลขที่ทรัพย์สิน” เป็นรูปแบบข้อความ (Text)'],
    ['5. วันที่ยืมใช้รูปแบบ YYYY-MM-DD หากเว้นว่างระบบจะใช้วันที่ปัจจุบัน'],
    ['6. ห้ามใช้เลขนักเรียนหรือเลขที่ทรัพย์สินซ้ำกันในไฟล์เดียวกัน'],
    ['7. ระบบรับไฟล์ได้ไม่เกิน 500 รายการต่อครั้ง'],
  ]);
  guideSheet['!cols'] = [{ wch: 86 }];

  XLSX.utils.book_append_sheet(workbook, loanSheet, 'รายการยืม');
  XLSX.utils.book_append_sheet(workbook, guideSheet, 'คำแนะนำ');
  XLSX.writeFile(workbook, `แม่แบบยืมหลายคน-${today}.xlsx`);
}

async function onBulkLoanFileSelected(event) {
  const file = event.target.files[0];
  const importButton = document.getElementById('importBulkLoansBtn');
  const summary = document.getElementById('bulkLoanSummary');
  importButton.disabled = true;
  state.bulkLoanRows = [];
  state.bulkLoanValidation = [];
  if (!file) {
    summary.textContent = 'ยังไม่ได้เลือกไฟล์';
    renderBulkLoanPreview([]);
    return;
  }

  summary.textContent = 'กำลังอ่านและตรวจสอบไฟล์...';
  try {
    const workbookRows = await readBulkLoanWorkbook(file);
    if (!workbookRows.length) throw new Error('ไม่พบหัวตารางหรือข้อมูลในไฟล์');
    const rawRows = workbookRows.filter((row) =>
      pickValue(row, ASSET_NO_KEYS) || pickValue(row, DEVICE_KEY_KEYS)
    );
    const blankDeviceCount = workbookRows.length - rawRows.length;
    if (!rawRows.length) throw new Error('ยังไม่ได้กรอกเลขที่ทรัพย์สินในไฟล์');
    if (rawRows.length > 500) throw new Error('ไฟล์มีเกิน 500 แถว กรุณาแบ่งเป็นหลายไฟล์');

    state.bulkLoanRows = prepareBulkLoanRows(rawRows);
    const clientInvalid = state.bulkLoanRows.filter((row) => row.client_error);
    const candidates = state.bulkLoanRows.filter((row) => !row.client_error);
    const serverResult = candidates.length
      ? await api('validateBulkLoans', { rows: candidates })
      : { results: [] };
    const validationByRow = new Map((serverResult.results || []).map((row) => [bulkLoanRowKey(row), row]));

    state.bulkLoanValidation = state.bulkLoanRows.map((row) => {
      if (row.client_error) {
        return Object.assign({}, row, { success: false, message: row.client_error });
      }
      return validationByRow.get(bulkLoanRowKey(row)) || Object.assign({}, row, {
        success: false,
        message: 'ตรวจสอบแถวนี้ไม่สำเร็จ',
      });
    });

    renderBulkLoanPreview(state.bulkLoanValidation);
    const validCount = state.bulkLoanValidation.filter((row) => row.success).length;
    const invalidCount = clientInvalid.length + (serverResult.skipped_count || 0);
    summary.textContent = `กรอกเลขที่ทรัพย์สิน ${rawRows.length} แถว · พร้อมบันทึก ${validCount} · ต้องแก้ไข ${invalidCount} · ข้ามช่องว่าง ${blankDeviceCount}`;
    importButton.disabled = validCount === 0;
    toast(`ตรวจไฟล์แล้ว: พร้อมบันทึก ${validCount} แถว, ต้องแก้ไข ${invalidCount} แถว`);
  } catch (error) {
    summary.textContent = error.message;
    renderBulkLoanPreview([]);
    toast(error.message, true);
  }
}

async function readBulkLoanWorkbook(file) {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  return workbook.SheetNames.flatMap((sheetName) => sheetToObjects(workbook.Sheets[sheetName], true)
    .map((row) => Object.assign(row, { __source_sheet: sheetName })));
}

function prepareBulkLoanRows(rawRows) {
  const rows = rawRows.map((row, index) => ({
    source_sheet: String(row.__source_sheet || '').trim(),
    source_row: Number(row.__source_row || index + 2),
    student_id: pickValue(row, STUDENT_ID_KEYS),
    asset_no: pickValue(row, ASSET_NO_KEYS),
    device_key: pickValue(row, DEVICE_KEY_KEYS),
    borrow_date: normalizeBulkLoanDateValue(pickValue(row, BORROW_DATE_KEYS)),
    note: pickValue(row, NOTE_KEYS),
  }));
  const studentCounts = countValues(rows.map((row) => row.student_id));
  const deviceCounts = countValues(rows.map((row) => row.asset_no
    ? `asset:${normalizeAssetNoValue(row.asset_no)}`
    : `device:${row.device_key}`));

  return rows.map((row) => {
    let error = '';
    if (!row.student_id) error = 'ไม่พบรหัสนักเรียน';
    else if (!row.asset_no && !row.device_key) error = 'ไม่พบเลขที่ทรัพย์สิน';
    else if (!row.borrow_date) error = 'วันที่ยืมไม่ถูกต้อง';
    else if (studentCounts.get(row.student_id) > 1) error = 'รหัสนักเรียนซ้ำในไฟล์';
    else if (deviceCounts.get(row.asset_no
      ? `asset:${normalizeAssetNoValue(row.asset_no)}`
      : `device:${row.device_key}`) > 1) error = 'เลขที่ทรัพย์สินหรือเลขเครื่องซ้ำในไฟล์';
    return Object.assign(row, { client_error: error });
  });
}

function normalizeAssetNoValue(value) {
  return String(value || '').normalize('NFC').replace(/\s+/g, '').trim().toLowerCase();
}

function bulkLoanRowKey(row) {
  return `${String(row.source_sheet || row.__source_sheet || '')}::${Number(row.source_row || row.__source_row || 0)}`;
}

function countValues(values) {
  const counts = new Map();
  values.filter(Boolean).forEach((value) => counts.set(value, (counts.get(value) || 0) + 1));
  return counts;
}

function normalizeBulkLoanDateValue(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  const text = String(value || '').trim();
  if (!text) return new Date().toISOString().slice(0, 10);

  let match = text.match(/^(\d{4})[-/]([01]?\d)[-/]([0-3]?\d)$/);
  if (match) return formatValidDateParts(Number(match[1]), Number(match[2]), Number(match[3]));

  match = text.match(/^([0-3]?\d)[-/]([01]?\d)[-/](\d{4})$/);
  if (!match) return '';
  let year = Number(match[3]);
  if (year > 2400) year -= 543;
  return formatValidDateParts(year, Number(match[2]), Number(match[1]));
}

function formatValidDateParts(year, month, day) {
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return '';
  return [year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
}

function renderBulkLoanPreview(rows) {
  const body = document.getElementById('bulkLoanPreviewBody');
  if (!rows.length) {
    body.innerHTML = '<tr><td colspan="7" class="text-center text-slate-500">ดาวน์โหลดไฟล์ตัวอย่างหรือเลือกไฟล์ Excel เพื่อเริ่มตรวจสอบ</td></tr>';
    return;
  }

  body.innerHTML = rows.map((row) => `
    <tr class="${row.success ? 'row-ready' : 'row-invalid'}">
      <td>${escapeHtml([row.source_sheet, row.source_row].filter(Boolean).join(' / ') || '-')}</td>
      <td>${escapeHtml(row.student_id || '-')}</td>
      <td>${escapeHtml(row.full_name || '-')}</td>
      <td>${escapeHtml(row.grade_level || '-')}</td>
      <td>${escapeHtml(row.asset_no || row.device_key || '-')}</td>
      <td>${escapeHtml(row.borrow_date || '-')}</td>
      <td><span class="badge ${row.success ? 'badge-green' : 'badge-red'}">${escapeHtml(row.message || '-')}</span></td>
    </tr>
  `).join('');
}

async function onImportBulkLoans() {
  const validRows = state.bulkLoanValidation.filter((row) => row.success).map((row) => ({
    source_sheet: row.source_sheet,
    source_row: row.source_row,
    student_id: row.student_id,
    asset_no: row.asset_no,
    device_key: row.device_key,
    borrow_date: row.borrow_date,
    note: state.bulkLoanRows.find((source) => bulkLoanRowKey(source) === bulkLoanRowKey(row))?.note || '',
  }));
  if (!validRows.length) {
    toast('ไม่มีรายการที่พร้อมบันทึก', true);
    return;
  }
  if (!window.confirm(`ยืนยันบันทึกรายการยืม ${validRows.length} รายการหรือไม่`)) return;

  const button = document.getElementById('importBulkLoansBtn');
  let completed = false;
  setButtonBusy(button, true, 'กำลังบันทึก...');
  try {
    const result = await api('importBulkLoans', { rows: validRows });
    const importedByRow = new Map((result.results || []).map((row) => [bulkLoanRowKey(row), row]));
    state.bulkLoanValidation = state.bulkLoanValidation.map((row) => importedByRow.get(bulkLoanRowKey(row)) || row);
    renderBulkLoanPreview(state.bulkLoanValidation);
    document.getElementById('bulkLoanSummary').textContent = `บันทึกแล้ว ${result.assigned_count || 0} · ข้าม ${result.skipped_count || 0}`;
    document.getElementById('bulkLoanFile').value = '';
    completed = true;
    toast(`บันทึกรายการยืมสำเร็จ ${result.assigned_count || 0} รายการ, ข้าม ${result.skipped_count || 0} รายการ`);
    loadPublicDashboard();
    loadAvailableDeviceOptions();
  } catch (error) {
    toast(error.message, true);
  } finally {
    setButtonBusy(button, false);
    button.disabled = completed;
  }
}

async function onExcelSelected(event, type) {
  const file = event.target.files[0];
  if (!file) return;

  const rows = type === 'students' ? await readStudentWorkbook(file) : await readFirstSheet(file);
  if (type === 'students') {
    state.studentRows = rows;
    document.getElementById('studentCount').textContent = `${rows.length} แถว`;
    renderPreview(rows.slice(0, 10), 'studentPreviewHead', 'studentPreviewBody');
  } else {
    state.borrowRows = rows;
    document.getElementById('borrowCount').textContent = `${rows.length} แถว`;
    renderPreview(rows.slice(0, 10), 'borrowPreviewHead', 'borrowPreviewBody');
  }

  toast(`อ่านไฟล์ได้ ${rows.length} แถว`);
}

async function readFirstSheet(file) {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  return sheetToObjects(workbook.Sheets[workbook.SheetNames[0]]);
}

async function readStudentWorkbook(file) {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetNames = workbook.SheetNames;
  const mainRows = sheetToStudentRows(workbook.Sheets[sheetNames[0]]);
  const phoneRows = sheetNames.slice(1).flatMap((sheetName) => sheetToObjects(workbook.Sheets[sheetName]));
  return mergePhoneRows(mainRows, phoneRows);
}

function sheetToObjects(sheet, includeSourceRow = false) {
  const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false });
  const headerIndex = detectHeaderRow(matrix);
  if (headerIndex < 0) return [];

  const headers = matrix[headerIndex].map((value) => String(value || '').trim());
  return matrix.slice(headerIndex + 1)
    .filter((row) => row.some((cell) => String(cell || '').trim() !== ''))
    .map((row, rowIndex) => {
      const obj = {};
      headers.forEach((header, index) => {
        if (!header) return;
        const key = obj[header] === undefined ? header : `${header}_${index}`;
        obj[key] = row[index] ?? '';
      });
      if (includeSourceRow) obj.__source_row = headerIndex + rowIndex + 2;
      return obj;
    });
}

function sheetToStudentRows(sheet) {
  const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false });
  const headerIndex = detectStudentHeaderRow(matrix);
  if (headerIndex < 0) return [];

  const headers = matrix[headerIndex].map((value) => String(value || '').trim());
  const normalizedHeaders = headers.map(normalizeHeader);
  const citizenIndex = findCitizenIdIndex(normalizedHeaders);
  const studentIdIndex = findStudentIdIndex(normalizedHeaders);
  const gradeLevelIndex = findHeaderIndex(normalizedHeaders, ['ชั้น+ห้อง', 'ระดับชั้น+ห้อง', 'ชั้น/ห้อง', 'grade_level']);
  const gradeIndex = findHeaderIndex(normalizedHeaders, ['ชั้น', 'ระดับชั้น']);
  const roomIndex = findHeaderIndex(normalizedHeaders, ['ห้อง']);
  const fullNameIndex = findHeaderIndex(normalizedHeaders, ['คำนำหน้า+ชื่อ+สกุล', 'ชื่อสกุล', 'ชื่อ-นามสกุล', 'ชื่อ นามสกุล', 'full_name']);
  const prefixIndex = findHeaderIndex(normalizedHeaders, ['คำนำหน้าชื่อ', 'คำนำหน้า']);
  const firstNameIndex = findHeaderIndex(normalizedHeaders, ['ชื่อ']);
  const lastNameIndex = findHeaderIndex(normalizedHeaders, ['นามสกุล', 'สกุล']);
  const phoneIndex = findHeaderIndex(normalizedHeaders, PHONE_KEYS);

  return matrix.slice(headerIndex + 1)
    .filter((row) => row.some((cell) => String(cell || '').trim() !== ''))
    .map((row) => {
      const grade = getCell(row, gradeIndex);
      const room = getCell(row, roomIndex);
      const prefix = getCell(row, prefixIndex);
      const firstName = getCell(row, firstNameIndex);
      const lastName = getCell(row, lastNameIndex);
      return {
        citizen_id: getCell(row, citizenIndex),
        student_id: getCell(row, studentIdIndex),
        grade_level: getCell(row, gradeLevelIndex) || (grade && room ? `${grade}/${room}` : grade || room),
        prefix,
        first_name: firstName,
        last_name: lastName,
        full_name: getCell(row, fullNameIndex) || [prefix, firstName, lastName].filter(Boolean).join(' '),
        birth_date: getCell(row, findHeaderIndex(normalizedHeaders, ['วันเกิด', 'วัน/เดือน/ปีเกิด'])),
        house_no: getCell(row, findHeaderIndex(normalizedHeaders, ['บ้านเลขที่', 'เลขที่บ้าน'])),
        village_no: getCell(row, findHeaderIndex(normalizedHeaders, ['หมู่', 'หมู่บ้าน'])),
        subdistrict: getCell(row, findHeaderIndex(normalizedHeaders, ['ตำบล'])),
        district: getCell(row, findHeaderIndex(normalizedHeaders, ['อำเภอ'])),
        province: getCell(row, findHeaderIndex(normalizedHeaders, ['จังหวัด'])),
        phone: getCell(row, phoneIndex),
      };
    });
}

function detectHeaderRow(matrix) {
  return matrix.findIndex((row) => {
    const text = row.map(normalizeHeader).join('|');
    return text.includes('เลขประจำตัวนักเรียน') ||
      text.includes('รหัสนักเรียน') ||
      text.includes('เลขเครื่องนิยม') ||
      text.includes('เลขที่ทรัพย์สิน') ||
      text.includes('student_id') ||
      text.includes('device_key') ||
      text.includes('asset_no');
  });
}

function detectStudentHeaderRow(matrix) {
  return matrix.findIndex((row) => {
    const text = row.map(normalizeHeader).join('|');
    const hasStudentId = text.includes('เลขประจำตัวนักเรียน') || text.includes('รหัสนักเรียน');
    const hasName = text.includes('คำนำหน้า+ชื่อ+สกุล') || text.includes('ชื่อสกุล') || text.includes('ชื่อ-นามสกุล') || (text.includes('ชื่อ') && text.includes('นามสกุล'));
    return hasStudentId && hasName;
  });
}

function findCitizenIdIndex(headers) {
  const citizen = findHeaderIndex(headers, ['เลขบัตรประชาชนนักเรียน', 'เลขบัตรประชาชน', 'citizen_id', 'national_id', 'เลขประจำตัวประชาชน']);
  if (citizen >= 0) return citizen;
  const duplicateStudentIds = findAllHeaderIndexes(headers, 'เลขประจำตัวนักเรียน');
  return duplicateStudentIds[0] ?? -1;
}

function findStudentIdIndex(headers) {
  const direct = findHeaderIndex(headers, ['รหัสนักเรียน', 'student_id']);
  if (direct >= 0) return direct;
  const duplicateStudentIds = findAllHeaderIndexes(headers, 'เลขประจำตัวนักเรียน');
  return duplicateStudentIds.length > 1 ? duplicateStudentIds[1] : duplicateStudentIds[0] ?? -1;
}

function findHeaderIndex(headers, candidates) {
  const normalizedCandidates = candidates.map(normalizeHeader);
  return headers.findIndex((header) => normalizedCandidates.includes(header));
}

function findAllHeaderIndexes(headers, candidate) {
  const normalized = normalizeHeader(candidate);
  return headers.reduce((indexes, header, index) => {
    if (header === normalized) indexes.push(index);
    return indexes;
  }, []);
}

function getCell(row, index) {
  return index >= 0 ? String(row[index] ?? '').trim() : '';
}

function mergePhoneRows(mainRows, phoneRows) {
  if (!phoneRows.length) return mainRows;
  const phoneByStudentId = new Map();
  const phoneByCitizenId = new Map();

  phoneRows.forEach((row) => {
    const phone = pickValue(row, PHONE_KEYS);
    if (!phone) return;
    const studentId = normalizeKey(pickValue(row, STUDENT_ID_KEYS));
    const citizenId = normalizeKey(pickValue(row, CITIZEN_ID_KEYS));
    if (studentId) phoneByStudentId.set(studentId, phone);
    if (citizenId) phoneByCitizenId.set(citizenId, phone);
  });

  return mainRows.map((row) => {
    if (row.phone) return row;
    const studentId = normalizeKey(row.student_id);
    const citizenId = normalizeKey(row.citizen_id);
    return Object.assign({}, row, {
      phone: phoneByStudentId.get(studentId) || phoneByCitizenId.get(citizenId) || '',
    });
  });
}

function pickValue(row, keys) {
  for (const key of keys) {
    const direct = row[key];
    if (direct !== undefined && direct !== null && String(direct).trim() !== '') return String(direct).trim();
    const foundKey = Object.keys(row).find((candidate) => normalizeHeader(candidate) === normalizeHeader(key));
    if (foundKey && String(row[foundKey] || '').trim() !== '') return String(row[foundKey]).trim();
  }
  return '';
}

function normalizeHeader(value) {
  return String(value || '').replace(/\s+/g, '').toLowerCase();
}

function normalizeKey(value) {
  return String(value || '').replace(/\D/g, '') || String(value || '').trim();
}

function renderPreview(rows, headId, bodyId) {
  const head = document.getElementById(headId);
  const body = document.getElementById(bodyId);
  head.innerHTML = '';
  body.innerHTML = '';
  if (!rows.length) {
    body.innerHTML = '<tr><td class="text-center text-slate-500">ยังไม่มีข้อมูลตัวอย่าง</td></tr>';
    return;
  }
  const columns = Object.keys(rows[0]).slice(0, 8);
  head.innerHTML = `<tr>${columns.map((key) => `<th>${escapeHtml(key)}</th>`).join('')}</tr>`;
  rows.forEach((row) => {
    body.insertAdjacentHTML('beforeend', `<tr>${columns.map((key) => `<td>${escapeHtml(formatCell(row[key]))}</td>`).join('')}</tr>`);
  });
}

async function onImportStudents() {
  if (!state.studentRows.length) {
    toast('กรุณาเลือกไฟล์ข้อมูลนักเรียนก่อน', true);
    return;
  }
  const button = document.getElementById('importStudentsBtn');
  setButtonBusy(button, true, 'กำลังนำเข้า...');
  try {
    const summary = await importInChunks('importStudentMaster', state.studentRows, 'กำลังนำเข้าฐานนักเรียน');
    toast(`นำเข้านักเรียนสำเร็จ: เพิ่ม ${summary.imported_students || 0}, อัปเดต ${summary.updated_students || 0}, ข้าม ${summary.skipped_rows || 0}`);
    loadPublicDashboard();
    loadClasses();
  } catch (error) {
    toast(error.message, true);
  } finally {
    setButtonBusy(button, false);
  }
}

async function onImportBorrowHistory() {
  if (!state.borrowRows.length) {
    toast('กรุณาเลือกไฟล์ฐานข้อมูลยืมก่อน', true);
    return;
  }
  const button = document.getElementById('importBorrowBtn');
  setButtonBusy(button, true, 'กำลังนำเข้า...');
  try {
    const summary = await importInChunks('importBorrowHistory', state.borrowRows, 'กำลังนำเข้ายอดยืม');
    toast(`นำเข้ายอดยืมสำเร็จ: เครื่องใหม่ ${summary.imported_devices || 0}, ครูใหม่ ${summary.imported_teachers || 0}, รายการ ${summary.imported_transactions || 0}, ไม่พบนักเรียน ${summary.missing_students || 0}, ข้าม ${summary.skipped_rows || 0}`);
    loadPublicDashboard();
    loadClasses();
  } catch (error) {
    toast(error.message, true);
  } finally {
    setButtonBusy(button, false);
  }
}

async function importInChunks(action, rows, label) {
  const total = rows.length;
  const summary = {};
  for (let start = 0; start < total; start += IMPORT_CHUNK_SIZE) {
    const chunk = rows.slice(start, start + IMPORT_CHUNK_SIZE);
    toast(`${label} ${Math.min(start + chunk.length, total)} / ${total}`);
    mergeSummary(summary, await api(action, { rows: chunk }));
  }
  return summary;
}

function mergeSummary(target, source) {
  Object.keys(source || {}).forEach((key) => {
    if (typeof source[key] === 'number') target[key] = (target[key] || 0) + source[key];
    else target[key] = source[key];
  });
}

const pendingWrites = new Set();
async function api(action, data = {}) {
  if (!/^(assignDevice|bulkAssignDevices|bulkReturn|import.*|deviceRepair|update.*|receiveAccessories|createBorrowRequest)$/.test(action)) return sendRequest(action, data);
  if (pendingWrites.has(action)) throw new Error('กำลังบันทึก กรุณารอสักครู่');
  pendingWrites.add(action);
  try { return await sendRequest(action, data); }
  finally { pendingWrites.delete(action); }
}

async function sendRequest(action, data) {
  if (!API_URL || API_URL === 'รอใส่ URL ของ GAS') {
    throw new Error('กรุณาใส่ Web App URL ของ Google Apps Script ในไฟล์ app.js ก่อน');
  }
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    keepalive: action === 'logout',
    body: JSON.stringify({ action, data: {...data, repair_token: state.admin?.repair_token} }),
  });
  const result = await response.json();
  if (result.code === 'AUTH_REQUIRED' && state.admin) clearSession();
  if (!result.success) throw new Error(result.message || 'เกิดข้อผิดพลาด');
  return result.data;
}

function accessorySummary(value) {
  if (!value) return '<p class="text-sm">อุปกรณ์: ยังไม่มีผลตรวจ</p>';
  try {
    const check = typeof value === 'string' ? JSON.parse(value) : value;
    const sourceLabel = check.source === 'term'
      ? `ตรวจประจำเทอม ${check.term || '-'} / ${check.academic_year || '-'}`
      : 'ตรวจอุปกรณ์ตอนรับคืน';
    return `<div class="text-sm" style="white-space:normal;overflow-wrap:anywhere"><p><strong>${escapeHtml(sourceLabel)}</strong></p>${check.device_result ? `<p>${escapeHtml(check.device_result)}</p>` : ''}${[['pen', 'ปากกา'], ['pen_charger', 'ที่ชาร์จปากกา'], ['charger', 'สายชาร์จ / ที่ชาร์จเครื่อง']].map(([key, label]) => `<p>${label}: <strong>${escapeHtml(check[key] || 'ยังไม่ได้ตรวจ')}</strong></p>`).join('')}<p>วันที่ตรวจ ${escapeHtml(check.inspection_date || '-')}</p>${check.note ? `<p>${escapeHtml(check.note)}</p>` : ''}${check.received_at ? `<p>รับคืนเพิ่มเติม ${escapeHtml(check.received_at)}: ${escapeHtml(String(check.received_items || '').split(',').map((key) => ACCESSORY_LABELS[key] || key).join(', '))}</p><p>${escapeHtml(check.receipt_note || '')}</p>` : ''}</div>`;
  } catch (_) { return '<p>ไม่สามารถอ่านผลตรวจอุปกรณ์ได้</p>'; }
}

const ACCESSORY_LABELS = { pen: 'ปากกา', pen_charger: 'ที่ชาร์จปากกา', charger: 'สายชาร์จ / ที่ชาร์จเครื่อง' };
let accessoryDebtRows = [];
let accessoryDebtLoadId = 0;

async function loadAccessoryDebts() {
  const loadId = ++accessoryDebtLoadId;
  const meta = document.getElementById('accessoryDebtMeta');
  accessoryDebtRows = [];
  document.getElementById('accessoryDebtRows').innerHTML = '';
  meta.textContent = 'กำลังโหลดรายการอุปกรณ์...';
  try {
    const rows = await api('listAccessoryDebts', { repair_token: state.admin && state.admin.repair_token });
    if (loadId !== accessoryDebtLoadId || !state.admin) return;
    accessoryDebtRows = rows;
    renderAccessoryDebts();
  } catch (error) { if (loadId === accessoryDebtLoadId) meta.textContent = error.message; }
}

function renderAccessoryDebts() {
  const query = document.getElementById('accessoryDebtQuery').value.trim().toLowerCase();
  const filter = document.getElementById('accessoryDebtFilter').value;
  const rows = accessoryDebtRows.filter((row) => (filter === 'all' || (filter === 'pending' ? row.pending_items.length > 0 : !row.pending_items.length)) && [row.full_name, row.borrower_id, row.grade_level, row.asset_no, row.device_key].join(' ').toLowerCase().includes(query));
  document.getElementById('accessoryDebtMeta').textContent = `แสดง ${rows.length} รายการ · ค้างคืนทั้งหมด ${accessoryDebtRows.filter((row) => row.pending_items.length).length} รายการ`;
  document.getElementById('accessoryDebtRows').innerHTML = rows.length ? rows.map((row) => `<tr>
    <td style="overflow-wrap:anywhere">${escapeHtml(row.asset_no || '-')}<br>${escapeHtml(row.device_key)}</td>
    <td>${escapeHtml(row.full_name || '-')}<br>${escapeHtml(row.borrower_id || '-')}</td>
    <td>${escapeHtml(row.grade_level || '-')}<br>${row.source === 'term' ? `ตรวจเทอม ${escapeHtml(row.term)} / ${escapeHtml(row.academic_year)}` : 'ตรวจตอนรับคืน'}</td>
    <td>${Object.entries(ACCESSORY_LABELS).map(([key, label]) => `<p>${label}: <strong>${escapeHtml(row[key] || 'ยังไม่ได้ตรวจ')}</strong></p>`).join('')}</td>
    <td>${row.pending_items.length ? 'ยังค้างคืน' : row.received_at ? 'คืนอุปกรณ์ครบแล้ว' : 'ไม่มียอดค้างตามผลตรวจ'}${row.received_at ? `<br>รับคืนล่าสุด ${escapeHtml(row.received_at)}` : ''}</td>
    <td>${row.pending_items.length && row.can_receive ? `<button type="button" class="btn-primary receive-accessories" data-inspection="${escapeAttr(row.inspection_id)}">รับคืนอุปกรณ์</button>` : ''}<button type="button" class="btn-secondary accessory-history" data-device="${escapeAttr(row.device_key)}">ประวัติอุปกรณ์</button></td>
  </tr>`).join('') : '<tr><td colspan="6">ไม่พบรายการตามเงื่อนไข</td></tr>';
}

document.getElementById('reloadAccessoryDebts').addEventListener('click', loadAccessoryDebts);
document.getElementById('accessoryDebtQuery').addEventListener('input', renderAccessoryDebts);
document.getElementById('accessoryDebtFilter').addEventListener('change', renderAccessoryDebts);
document.getElementById('receiveAccessoryClose').addEventListener('click', () => document.getElementById('receiveAccessoryDialog').close());
document.addEventListener('click', (event) => {
  const button = event.target.closest('.receive-accessories');
  if (!button || !state.admin) return;
  const row = accessoryDebtRows.find((item) => String(item.inspection_id) === button.dataset.inspection);
  if (!row) return;
  const dialog = document.getElementById('receiveAccessoryDialog');
  dialog.dataset.inspection = row.inspection_id;
  document.getElementById('receiveAccessoryForm').reset();
  document.getElementById('receiveAccessoryContext').textContent = `${row.full_name} (${row.borrower_id}) · ${row.asset_no || row.device_key}`;
  document.getElementById('receiveAccessoryItems').innerHTML = row.pending_items.map((key) => `<label style="display:flex;align-items:center;gap:12px;min-height:44px"><input type="checkbox" name="items" value="${key}">${ACCESSORY_LABELS[key]} (${escapeHtml(row[key])})</label>`).join('');
  document.getElementById('receiveAccessoryStatus').textContent = '';
  dialog.showModal();
});
document.getElementById('receiveAccessoryForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const dialog = document.getElementById('receiveAccessoryDialog');
  const row = accessoryDebtRows.find((item) => String(item.inspection_id) === dialog.dataset.inspection);
  const form = new FormData(event.target);
  const status = document.getElementById('receiveAccessoryStatus');
  if (!row || !form.getAll('items').length) { status.textContent = 'กรุณาเลือกอุปกรณ์ที่ได้รับคืนแล้ว'; return; }
  const save = document.getElementById('receiveAccessorySave');
  setButtonBusy(save, true, 'กำลังบันทึก...');
  try {
    const result = await api('receiveAccessories', { transaction_id: row.transaction_id, inspection_id: row.inspection_id, items: form.getAll('items'), note: form.get('note'), repair_token: state.admin && state.admin.repair_token });
    dialog.close();
    toast(result.message);
    sessionStorage.removeItem(DASHBOARD_CACHE_KEY);
    await loadAccessoryDebts();
    await loadPublicDashboard();
  } catch (error) { status.textContent = error.message; }
  finally { setButtonBusy(save, false); }
});

document.addEventListener('click', async (event) => {
  const button = event.target.closest('.edit-return-accessories');
  if (!button || !state.admin) return;
  const row = state.dashboardTables.returned.find((item) => String(item.transaction_id) === button.dataset.transaction);
  if (!row) return;
  const dialog = document.getElementById('editAccessoryDialog');
  const form = document.getElementById('editAccessoryForm');
  form.reset();
  dialog.dataset.transaction = row.transaction_id;
  document.getElementById('editAccessoryContext').textContent = `${row.full_name} (${row.borrower_id}) · ${row.device_key} · คืน ${row.return_date || '-'}`;
  const status = document.getElementById('editAccessoryStatus');
  const save = document.getElementById('editAccessorySave');
  save.disabled = true;
  status.textContent = 'กำลังโหลดผลตรวจเดิม...';
  dialog.showModal();
  try {
    const history = await api('accessoryHistory', {device_key: row.device_key, repair_token: state.admin.repair_token});
    if (dialog.dataset.transaction !== String(row.transaction_id) || !dialog.open) return;
    const latest = history.find((item) => String(item.transaction_id) === String(row.transaction_id));
    ['pen', 'pen_charger', 'charger', 'note'].forEach((key) => { form.elements.namedItem(key).value = latest ? latest[key] || (key === 'note' ? '' : 'ยังไม่ได้ตรวจ') : key === 'note' ? '' : 'ยังไม่ได้ตรวจ'; });
    status.textContent = latest ? 'โหลดผลตรวจล่าสุดแล้ว' : 'รายการนี้ยังไม่มีผลตรวจอุปกรณ์';
    save.disabled = false;
  } catch (error) { status.textContent = error.message; }
});

document.getElementById('editAccessoryClose').addEventListener('click', () => document.getElementById('editAccessoryDialog').close());
document.getElementById('editAccessoryForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const dialog = document.getElementById('editAccessoryDialog');
  const save = document.getElementById('editAccessorySave');
  setButtonBusy(save, true, 'กำลังบันทึก...');
  try {
    const result = await api('updateReturnedAccessories', { ...Object.fromEntries(new FormData(event.target)), transaction_id: dialog.dataset.transaction, repair_token: state.admin && state.admin.repair_token });
    dialog.close();
    toast(result.message);
    sessionStorage.removeItem(DASHBOARD_CACHE_KEY);
    await loadPublicDashboard();
  } catch (error) { document.getElementById('editAccessoryStatus').textContent = error.message; }
  finally { setButtonBusy(save, false); }
});

document.addEventListener('click', async (event) => {
  const button = event.target.closest('.accessory-history');
  if (!button || !state.admin) return;
  const dialog = document.getElementById('accessoryDialog');
  const content = document.getElementById('accessoryHistoryContent');
  document.getElementById('accessoryDeviceKey').textContent = button.dataset.device;
  content.textContent = 'กำลังโหลด...';
  dialog.showModal();
  try {
    const rows = await api('accessoryHistory', { device_key: button.dataset.device, repair_token: state.admin.repair_token });
    content.innerHTML = rows.length ? rows.map((row) => `<section class="py-3 border-b"><p>รหัสผู้ยืม: ${escapeHtml(row.borrower_id || '-')}</p>${accessorySummary(row)}</section>`).join('') : 'ยังไม่มีประวัติตรวจอุปกรณ์';
  } catch (error) { content.textContent = error.message; }
});

document.addEventListener('click', async (event) => {
  const button = event.target.closest('.repair-open');
  if (!button || !state.admin) return;
  const dialog = document.getElementById('repairDialog');
  const row = state.dashboardTables.devices.find((item) => item.device_key === button.dataset.device);
  if (!row) return;
  dialog.dataset.device = row.device_key;
  document.getElementById('repairDevice').textContent = `${row.asset_no || '-'} · ${row.device_key}`;
  document.getElementById('repairStatus').textContent = `สถานะ: ${row.device_status} · ผู้ยืม: ${row.full_name || '-'}`;
  document.getElementById('repairNote').value = '';
  const select = document.getElementById('repairEvent');
  select.value = row.device_status === 'ส่งซ่อม' ? 'complete' : 'start';
  Array.from(select.options).forEach((option) => { option.disabled = option.value !== select.value; });
  document.getElementById('repairHistory').textContent = 'กำลังโหลด...';
  dialog.showModal();
  try {
    const history = await api('repairHistory', { device_key: row.device_key, repair_token: state.admin.repair_token });
    if (dialog.dataset.device !== row.device_key) return;
    document.getElementById('repairHistory').innerHTML = history.length ? history.map((item) => `<p class="py-2 border-b"><strong>${escapeHtml(item.event)}</strong> · ${escapeHtml(item.created_at)}<br>${escapeHtml(item.note)}</p>`).join('') : 'ยังไม่มีประวัติการซ่อม';
  } catch (error) {
    document.getElementById('repairHistory').textContent = error.message;
  }
});

document.getElementById('repairClose').addEventListener('click', () => document.getElementById('repairDialog').close());
document.getElementById('repairForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = document.getElementById('repairSave');
  const dialog = document.getElementById('repairDialog');
  setButtonBusy(button, true, 'กำลังบันทึก...');
  try {
    await api('deviceRepair', {
      device_key: dialog.dataset.device,
      event: document.getElementById('repairEvent').value,
      note: document.getElementById('repairNote').value,
      repair_token: state.admin && state.admin.repair_token,
    });
    dialog.close();
    sessionStorage.removeItem(DASHBOARD_CACHE_KEY);
    toast('บันทึกสถานะซ่อมเรียบร้อย');
    await loadPublicDashboard();
    if (state.admin) await loadAvailableDeviceOptions();
  } catch (error) {
    document.getElementById('repairStatus').textContent = error.message;
  } finally {
    setButtonBusy(button, false);
  }
});

function statusBadge(status) {
  const text = status || '-';
  const className = text === 'คืนแล้ว' || text === 'ว่าง'
    ? 'badge-green'
    : text === 'ส่งซ่อม'
      ? 'badge-red'
      : text === 'กำลังยืม'
        ? 'badge-orange'
        : 'badge-blue';
  return `<span class="badge ${className}">${escapeHtml(text)}</span>`;
}

function requestStatusBadge(status) {
  const text = status || 'รอตรวจสอบ';
  const className = text === 'อนุมัติแล้ว'
    ? 'badge-green'
    : text === 'ปฏิเสธ' || text === 'ยกเลิก'
      ? 'badge-red'
      : 'badge-orange';
  return `<span class="badge ${className}">${escapeHtml(text)}</span>`;
}

function debounce(fn, wait = 250) {
  let timer = 0;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

function toast(message, isError = false) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.style.background = isError ? '#b91c1c' : '#0f172a';
  el.classList.remove('hidden');
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => el.classList.add('hidden'), 3600);
}

function setButtonBusy(button, isBusy, busyText = 'กำลังทำงาน...') {
  if (!button) return;
  if (isBusy) {
    button.dataset.originalText = button.textContent;
    button.textContent = busyText;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    return;
  }
  button.textContent = button.dataset.originalText || button.textContent;
  button.disabled = false;
  button.removeAttribute('aria-busy');
  delete button.dataset.originalText;
}

function formatCell(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return value ?? '';
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll('`', '&#096;');
}
