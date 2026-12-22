const SHEETS = {
  CONFIG: 'Config',
  ADMINS: 'Admins',
  STUDENTS: 'Students',
  TEACHERS: 'Teachers',
  CHROMEBOOKS: 'Chromebooks',
  TRANSACTIONS: 'Transactions',
  BORROW_REQUESTS: 'BorrowRequests',
};

const STATUS = {
  AVAILABLE: 'ว่าง',
  BORROWED_DEVICE: 'ถูกยืม',
  BORROWING: 'กำลังยืม',
  RETURNED: 'คืนแล้ว',
  REPAIR: 'ส่งซ่อม',
  REQUEST_PENDING: 'รอตรวจสอบ',
  REQUEST_APPROVED: 'อนุมัติแล้ว',
  REQUEST_REJECTED: 'ปฏิเสธ',
  REQUEST_CANCELLED: 'ยกเลิก',
};

const HEADERS = {
  TermAudits: ['audit_id', 'audit_key', 'academic_year', 'term', 'student_id', 'full_name', 'grade_level', 'transaction_id', 'device_key', 'asset_no', 'checked_on', 'inspector', 'device_result', 'pen', 'pen_charger', 'charger', 'note', 'admin_id', 'created_at'],
  AccessoryHistory: ['inspection_id', 'device_key', 'transaction_id', 'borrower_id', 'inspection_date', 'pen', 'pen_charger', 'charger', 'note', 'created_at', 'admin_id', 'received_items', 'received_at', 'receipt_note', 'source', 'academic_year', 'term', 'device_result', 'inspector'],
  RepairHistory: ['repair_id', 'device_key', 'event', 'note', 'admin_id', 'created_at'],
  Config: ['key', 'value', 'updated_at'],
  Admins: ['admin_id', 'username', 'password', 'full_name', 'role', 'is_active', 'created_at'],
  Students: [
    'student_id',
    'citizen_id',
    'grade_level',
    'student_no',
    'prefix',
    'first_name',
    'last_name',
    'full_name',
    'birth_date',
    'house_no',
    'village_no',
    'subdistrict',
    'district',
    'province',
    'phone',
    'address',
    'created_at',
    'updated_at',
  ],
  Teachers: ['teacher_id', 'prefix', 'full_name', 'phone', 'created_at', 'updated_at'],
  Chromebooks: ['device_key', 'asset_no', 'device_status', 'current_student_id', 'updated_at', 'accessory_check'],
  Transactions: ['transaction_id', 'borrower_type', 'borrower_id', 'student_id', 'teacher_id', 'borrower_name', 'device_key', 'borrow_date', 'return_date', 'status', 'note', 'created_at', 'updated_at'],
  BorrowRequests: ['request_id', 'citizen_id', 'student_id', 'full_name', 'parent_name', 'grade_level', 'phone', 'house_no', 'village_no', 'subdistrict', 'district', 'province', 'address', 'request_status', 'note', 'created_at', 'updated_at'],
};

function doGet(e) {
  return jsonResponse({ success: true, data: {ok:true} });
}

function doPost(e) {
  return handleRequest(e);
}

function handleRequest(e) {
  try {
    const payload = parsePayload(e);
    const action = String(payload.action || '').trim();
    const data = payload.data || {};

    const routes = {
      ping: () => ({ ok: true, message: 'Chromebook API is ready' }),
      deviceRepair: () => deviceRepair(data),
      repairHistory: () => repairHistory(data),
      updateReturnedAccessories: () => updateReturnedAccessories(data),
      listAccessoryDebts: () => listAccessoryDebts(data),
      receiveAccessories: () => receiveAccessories(data),
      accessoryHistory: () => { requireRepairAdmin(data); return getAccessoryEvents().filter((row) => String(row.device_key) === String(data.device_key)).reverse(); },
      logout: () => CacheService.getScriptCache().remove('repair_auth:' + data.repair_token),
      login: () => login(data),
      lookupLoan: () => lookupLoan_(data),
      publicInventory: () => publicInventory_(),
      borrowerCode: () => withWriteLock_(() => borrowerCode_(data)),
      dashboardSummary: () => getDashboardSummary(),
      dashboard: () => getDashboard(),
      dashboardTables: () => getDashboardTables(),
      assignDevice: () => assignDevice(data),
      bulkAssignDevices: () => bulkAssignDevices(data),
      validateBulkLoans: () => validateBulkLoans(data),
      importBulkLoans: () => importBulkLoans(data),
      getStudentsByClass: () => getStudentsByClass(data),
      getBorrowersByClass: () => getBorrowersByClass(data),
      bulkReturn: () => bulkReturn(data),
      importStudentMaster: () => importStudentMaster(data),
      importBorrowHistory: () => importBorrowHistory(data),
      importData: () => importBorrowHistory(data),
      listClasses: () => listClasses(),
      listGradeGroups: () => listGradeGroups(),
      listUnborrowedStudentsByGrade: () => listUnborrowedStudentsByGrade(data),
      listAnnualStudentDeviceAudit: () => listAnnualStudentDeviceAudit(data),
      validateTermAudit: () => processTermAudit(data, false),
      listTermAuditProgress: () => listTermAuditProgress(data),
      importTermAudit: () => importTermAudit(data),
      listAvailableDevices: () => listAvailableDevices(),
      listAvailableDeviceReport: () => listAvailableDeviceReport(),
      listDeviceTrackingReport: () => listDeviceTrackingReport(),
      listBorrowRequests: () => listBorrowRequests(data),
      updateBorrowRequestStatus: () => updateBorrowRequestStatus(data),
    };

    if (!Object.prototype.hasOwnProperty.call(routes, action)) {
      return jsonResponse({ success: false, message: 'Invalid action: ' + action });
    }

    if (!['ping','login','lookupLoan','publicInventory'].includes(action)) requireRepairAdmin(data);
    const serialized = ['login','assignDevice','bulkAssignDevices','validateBulkLoans','importStudentMaster','importBorrowHistory','importData','createBorrowRequest','updateBorrowRequestStatus'];
    const result = serialized.includes(action) ? withWriteLock_(routes[action]) : routes[action]();
    if (['assignDevice','bulkAssignDevices','bulkReturn','importBulkLoans','importStudentMaster','importBorrowHistory','importData','deviceRepair'].includes(action)) {
      CacheService.getScriptCache().put('lookupRevision', Utilities.getUuid(), 21600);
    }
    if (action === 'dashboardSummary') delete result.available_devices;
    return jsonResponse({ success: true, data: result });
  } catch (err) {
    return jsonResponse({ success: false, message: err.message, code: err.code || '' });
  }
}

function parsePayload(e) {
  if (e && e.postData && e.postData.contents) {
    return JSON.parse(e.postData.contents);
  }

  const params = (e && e.parameter) || {};
  if (params.payload) return JSON.parse(params.payload);
  return params;
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function setupDatabase() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('ไม่พบ Google Sheet ที่ผูกกับ Apps Script กรุณาเปิดจาก Google Sheets > Extensions > Apps Script');
  }

  if (Object.keys(HEADERS).some(name => ss.getSheetByName(name))) throw new Error('พบฐานข้อมูลเดิม ใช้ upgradeDatabase เท่านั้น');
  const initialPassword = Utilities.getUuid();
  var sheetNames = Object.keys(HEADERS);
  for (var i = 0; i < sheetNames.length; i++) {
    var sheetName = sheetNames[i];
    var headers = HEADERS[sheetName];
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) sheet = ss.insertSheet(sheetName);


    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#dbeafe');
    sheet.autoResizeColumns(1, headers.length);
  }

  var now = nowText();
  var configSheet = ss.getSheetByName(SHEETS.CONFIG);
  configSheet.getRange(2, 1, 1, 3).setValues([[
    'school_name',
    'โรงเรียนของคุณ',
    now,
  ]]);

  var adminSheet = ss.getSheetByName(SHEETS.ADMINS);
  adminSheet.getRange(2, 1, 1, 7).setValues([[
    Utilities.getUuid(),
    'admin',
    hashPassword_(initialPassword),
    'ผู้ดูแลระบบ',
    'admin',
    'TRUE',
    now,
  ]]);

  SpreadsheetApp.flush();
  SpreadsheetApp.getUi().alert('admin / ' + initialPassword);
}

function upgradeDatabase() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('ไม่พบ Google Sheet ที่ผูกกับ Apps Script กรุณาเปิดจาก Google Sheets > Extensions > Apps Script');
  }

  Object.keys(HEADERS).forEach(function(sheetName) {
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      sheet.getRange(1, 1, 1, HEADERS[sheetName].length).setValues([HEADERS[sheetName]]);
      sheet.setFrozenRows(1);
    } else {
      ensureHeaders(sheet, sheetName);
    }
    sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .setFontWeight('bold')
      .setBackground('#dbeafe');
    sheet.autoResizeColumns(1, Math.max(sheet.getLastColumn(), HEADERS[sheetName].length));
  });

  SpreadsheetApp.flush();
  return 'Database upgraded safely. Existing data was not cleared.';
}

function borrowerCode_(data) {
  const type = data.type;
  const id = required(data.id, 'รหัสผู้ยืม');
  if (!['teacher','student'].includes(type) || id === '0') throw Error('ตรวจสอบประเภทและรหัส');
  const people = getRows(type === 'teacher' ? SHEETS.TEACHERS : SHEETS.STUDENTS)
    .filter(p => String(p[type + '_id']) === id);
  if (people.length !== 1) throw Error('ไม่พบรหัสหรือมีรหัสซ้ำ');
  const name = people[0].full_name;
  const key = 'loanCode:' + type + ':' + id;
  const props = PropertiesService.getScriptProperties();
  if (data.mode === 'check') return {name, exists: !!props.getProperty(key)};
  if (data.name !== name) throw Error('กรุณาตรวจสอบชื่ออีกครั้ง');
  if (data.mode === 'revoke') {
    props.deleteProperty(key);
    return {name};
  }
  if (data.mode !== 'issue') throw Error('คำสั่งไม่ถูกต้อง');
  const code = Utilities.getUuid().replace(/-/g,'').slice(0,12).toUpperCase();
  props.setProperty(key, passwordInput_(key + ':' + code));
  return {name, code:code.match(/.{4}/g).join('-')};
}

function inventoryColumns_(sheetName, width, fields) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet) return getRows(sheetName);
  const [headers, ...rows] = sheet.getRange(1, 1, Math.max(1, sheet.getLastRow()), width).getValues();
  const indices = fields.map(field => headers.indexOf(field));
  if (indices.includes(-1)) return getRows(sheetName);
  return rows.filter(row => row.some(value => value !== '')).map(row => {
    const item = {};
    fields.forEach((field,i) => { item[field] = row[indices[i]]; });
    return item;
  });
}

// Server only. Never return this snapshot from a route.
function lookupSnapshot_() {
  const cache = CacheService.getScriptCache();
  // A read started before a write must not repopulate the new revision.
  let revision = cache.get('lookupRevision');
  if (!revision) {
    revision = Utilities.getUuid();
    cache.put('lookupRevision', revision, 21600);
  }
  const cacheKey = 'lookupSnapshot:' + revision;
  const cached = cache.get(cacheKey);
  if (cached) return JSON.parse(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(cached), 'application/x-gzip')).getDataAsString());
  const students = inventoryColumns_(SHEETS.STUDENTS, 8, ['student_id','grade_level','full_name']);
  const teachers = inventoryColumns_(SHEETS.TEACHERS, 3, ['teacher_id','full_name']);
  const transactions = inventoryColumns_(SHEETS.TRANSACTIONS, 10, ['borrower_type','borrower_id','student_id','teacher_id','device_key','status','borrower_name','borrow_date','return_date']);
  const devices = inventoryColumns_(SHEETS.CHROMEBOOKS, 3, ['device_key','asset_no','device_status']);
  const people = new Map();
  students.forEach(p => people.set('student:' + String(p.student_id).trim(), p));
  teachers.forEach(p => people.set('teacher:' + String(p.teacher_id).trim(), p));
  const grouped = new Map();
  for (const t of transactions) {
    const key = String(t.device_key).trim();
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(t);
  }
  const snapshot = devices.map(d => {
    const key = String(d.device_key || '').trim();
    const history = grouped.get(key) || [];
    const active = history.filter(t => isBorrowingStatus(t.status));
    const tx = active[active.length - 1];
    const teacher = tx && getTransactionBorrowerType(tx) === 'teacher';
    const id = tx && (teacher ? tx.teacher_id || tx.borrower_id : tx.student_id || tx.borrower_id);
    const person = id && people.get((teacher ? 'teacher:' : 'student:') + String(id).trim());
    const last = !tx && history.reverse().find(t => t.status === STATUS.RETURNED);
    const date = v => v instanceof Date ? formatDate(v) : v || '';
    return {device_key:key, asset_no:d.asset_no, device_status:d.device_status,
      duplicate:active.length > 1, active:!!tx, room:teacher ? 'ครู' : person?.grade_level || '',
      name:tx ? person?.full_name || tx.borrower_name || '' : '',
      start:date(tx ? tx.borrow_date : last?.borrow_date), end:date(last?.return_date)};
  });
  const packed = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(snapshot))).getBytes());
  if (packed.length < 100000) cache.put(cacheKey, packed, 120);
  return snapshot;
}

function publicInventory_() {
  const rows = lookupSnapshot_().map(d => {
    const tx = d.active;
    const grade = d.room === 'ครู' ? d.room : getGradePrefix(d.room);
    const asset = normalizeAssetNo(d.asset_no);
    const number = asset.match(/(\d+)-?\/\d{4}$/);
    const status = normalizeDeviceStatus(d.device_status);
    return {
      no: number ? number[1] : /^\d+$/.test(asset) ? asset : '',
      grade: grade && /^(ม\.?[1-6]|ครู)$/.test(grade) ? grade.replace(/^ม\.?/, 'ม.') : '',
      status: status === STATUS.REPAIR ? 'repair' : tx || [STATUS.BORROWED_DEVICE, STATUS.BORROWING].includes(status)
        ? 'loan' : status === STATUS.AVAILABLE ? 'free' : 'unknown'
    };
  });
  return {rows, time:nowText()};
}

function singleDeviceDetails_(device) {
  const key = String(device.device_key || '').trim();
  if (!key) throw Error('ไม่พบรหัสเครื่อง');
  if (device.duplicate) throw Error('มีรายการยืมซ้ำ กรุณาติดต่อผู้ดูแล');
  const tx = device.active;
  const status = normalizeDeviceStatus(device.device_status);
  const asset = String(device.asset_no || '');
  const short = normalizeAssetNo(asset).match(/(\d+)-?\/\d{4}$/);
  const result = {
    key, asset, no: short ? short[1] : asset,
    status: status === STATUS.REPAIR ? 'repair' : tx ? 'loan' : status === STATUS.AVAILABLE ? 'free' : 'unknown',
    active: tx, start: device.start, end: device.end
  };
  if (tx) {
    result.name = device.name;
    result.room = device.room;
  }
  return result;
}

// Anonymous requests share a short, script-wide quota.
function limitDeviceLookup_() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1500)) throw Error('ระบบไม่ว่าง กรุณาลองใหม่');
  try {
    const cache = CacheService.getScriptCache();
    const bucket = 'deviceLookup:' + Math.floor(Date.now() / 60000);
    const count = Number(cache.get(bucket) || 0);
    if (count >= 30) throw Error('ค้นหาหลายครั้งเกินไป กรุณาลองใหม่ในอีกหนึ่งนาที');
    cache.put(bucket, String(count + 1), 65);
  } finally {
    lock.releaseLock();
  }
}

function lookupLoan_(data) {
  const q = normalizeAssetNo(data.query);
  if (!q || q.length > 120) throw Error('กรุณาตรวจสอบคำค้น');
  if (!data.personal && data.details === true) limitDeviceLookup_();
  const devices = data.personal ? getRows(SHEETS.CHROMEBOOKS) : lookupSnapshot_();
  if (!data.personal) {
    const matches = devices.filter(d => {
      const asset = normalizeAssetNo(d.asset_no);
      const short = asset.match(/(\d+)-?\/\d{4}$/);
      return normalizeAssetNo(d.device_key) === q || asset === q || (short && short[1] === q);
    });
    if (matches.length !== 1) throw Error('ไม่พบเครื่องหรือเลขซ้ำ ลองใช้รหัสเครื่องเต็ม');
    if (data.details === true) return singleDeviceDetails_(matches[0]);
    if (data.resolveAsset === true) {
      const match = normalizeAssetNo(matches[0].asset_no).match(/(\d+)-?\/\d{4}$/);
      if (match) return {no:match[1]};
    }
    const status = normalizeDeviceStatus(matches[0].device_status);
    return {status:[STATUS.AVAILABLE,STATUS.REPAIR,STATUS.BORROWED_DEVICE,STATUS.BORROWING].includes(status) ? status : 'ไม่ระบุ'};
  }
  const fail = 'ตรวจสอบชื่อหรือรหัสผู้ยืมและรหัสส่วนตัวอีกครั้ง';
  const code = String(data.code || '').toUpperCase().replace(/[-\s]/g,'');
  if (!/^[A-F0-9]{12}$/.test(code)) throw Error(fail);
  const props = PropertiesService.getScriptProperties().getProperties();
  const owners = [];
  for (const type of ['student','teacher']) {
    for (const person of getRows(type === 'student' ? SHEETS.STUDENTS : SHEETS.TEACHERS)) {
      const id = String(person[type + '_id'] || '');
      const key = type + ':' + id;
      const prop = 'loanCode:' + key;
      if (props[prop] && (normalizeAssetNo(id) === q || (q.length >= 2 && normalizeAssetNo(person.full_name).includes(q))) &&
          props[prop] === passwordInput_(prop + ':' + code)) owners.push(key);
    }
  }
  if (owners.length !== 1) throw Error(fail);
  const all = getRows(SHEETS.TRANSACTIONS);
  const events = getAccessoryEvents();
  const rows = all.filter(t => getTransactionBorrowerKey(t) === owners[0] &&
    (isBorrowingStatus(t.status) || t.status === STATUS.RETURNED)).reverse().map(t => {
    const device = devices.find(d => String(d.device_key) === String(t.device_key)) || {};
    const checks = t.transaction_id && all.filter(x => x.transaction_id === t.transaction_id).length === 1
      ? events.filter(e => e.transaction_id === t.transaction_id && String(e.device_key) === String(t.device_key) &&
        (!e.borrower_id || owners[0].endsWith(':' + e.borrower_id))) : [];
    const latest = checks[checks.length - 1] || {};
    const audit = checks.reverse().find(e => e.term && e.academic_year);
    return {asset:device.asset_no || '-', device:t.device_key, status:t.status, start:t.borrow_date, end:t.return_date,
      repair:isBorrowingStatus(t.status) && normalizeDeviceStatus(device.device_status) === STATUS.REPAIR,
      term:audit ? audit.term + '/' + audit.academic_year : '', items:['pen','pen_charger','charger'].map(k =>
        ['ครบ','ขาด','ชำรุด','คืนแล้ว'].includes(latest[k]) ? latest[k] : 'ยังไม่ได้ตรวจ')};
  });
  return {rows};
}

function login(data) {
  const username = String(data.username || '').trim();
  const password = String(data.password || '').trim();
  if (!username || !password) throw new Error('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน');

  const admins = getRows(SHEETS.ADMINS);
  const admin = admins.find((row) =>
    String(row.username) === username &&
    String(row.is_active).toUpperCase() !== 'FALSE'
  );

  const cache = CacheService.getScriptCache();
  const bucket = 'attempts:' + username.slice(0,100);
  const attempts = Number(cache.get(bucket) || 0);
  if (attempts >= 6) throw new Error('กรุณารอ 10 นาทีแล้วลองใหม่');
  if (!admin || !String(admin.password).startsWith('bcrypt:') || !passwordTools_().compareSync(passwordInput_(password), admin.password.slice(7))) {
    cache.put(bucket, String(attempts + 1), 600);
    throw new Error('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');

  }
  cache.remove(bucket);
  const repairToken = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put('repair_auth:' + repairToken, String(admin.admin_id), 21600);

  return {
    admin_id: admin.admin_id,
    repair_token: repairToken,
    username: admin.username,
    full_name: admin.full_name,
    role: admin.role,
  };
}

function getDashboard() {
  const inventory = getSynchronizedInventory(10000);
  const chromebooks = inventory.chromebooks;
  const transactions = inventory.transactions;
  const students = getRows(SHEETS.STUDENTS);
  const teachers = getRows(SHEETS.TEACHERS);
  const active = transactions.filter((row) => isBorrowingStatus(row.status));

  const statusCounts = chromebooks.reduce((acc, row) => {
    const status = normalizeDeviceStatus(row.device_status) || 'ไม่ระบุ';
    acc[status] = (acc[status] || 0) + 1;
    return acc;
  }, {});

  return {
    total_students: students.length,
    total_devices: chromebooks.length,
    available: statusCounts[STATUS.AVAILABLE] || 0,
    borrowed: (statusCounts[STATUS.BORROWED_DEVICE] || 0) + (statusCounts[STATUS.BORROWING] || 0),
    repairing: statusCounts[STATUS.REPAIR] || 0,
    active_transactions: active.length,
    teacher_count: active.filter(row => getTransactionBorrowerType(row) === 'teacher').length,
    status_counts: statusCounts,
    synced_devices: inventory.synced_devices,
    available_devices: chromebooks
      .filter((row) => normalizeDeviceStatus(row.device_status) === STATUS.AVAILABLE)
      .map((row) => ({ device_key: row.device_key, asset_no: row.asset_no })),
    device_tracking: buildDeviceTrackingRows(chromebooks, transactions, students, teachers),
    recent_transactions: transactions.slice(-10).reverse(),
  };
}

function getDashboardSummary() {
  const inventory = {chromebooks:getRows(SHEETS.CHROMEBOOKS), transactions:getRows(SHEETS.TRANSACTIONS)};
  inventory.synced_devices = reconcileDeviceRows(inventory.chromebooks, inventory.transactions);
  const chromebooks = inventory.chromebooks;
  const transactions = inventory.transactions;
  const students = getRows(SHEETS.STUDENTS);
  const active = transactions.filter((row) => isBorrowingStatus(row.status));

  const statusCounts = chromebooks.reduce((acc, row) => {
    const status = normalizeDeviceStatus(row.device_status) || 'ไม่ระบุ';
    acc[status] = (acc[status] || 0) + 1;
    return acc;
  }, {});

  return {
    total_students: students.length,
    total_devices: chromebooks.length,
    available: statusCounts[STATUS.AVAILABLE] || 0,
    borrowed: (statusCounts[STATUS.BORROWED_DEVICE] || 0) + (statusCounts[STATUS.BORROWING] || 0),
    repairing: statusCounts[STATUS.REPAIR] || 0,
    repair_loans: countRepairLoans_(chromebooks, active),
    active_transactions: active.length,
    teacher_count: active.filter(row => getTransactionBorrowerType(row) === 'teacher').length,
    status_counts: statusCounts,
    synced_devices: inventory.synced_devices,
    available_devices: chromebooks
      .filter((row) => normalizeDeviceStatus(row.device_status) === STATUS.AVAILABLE)
      .map((row) => ({ device_key: row.device_key, asset_no: row.asset_no })),
  };
}

function buildDeviceTrackingRows(chromebooks, transactions, students, teachers) {
  const checksByTransaction = indexBy(getAccessoryEvents(), 'transaction_id');
  const lastTransactionByDevice = indexBy(transactions.filter(t => t.status !== 'ยกเลิกรายการซ้ำ'), 'device_key');
  const studentsById = indexBy(students, 'student_id');
  const teachersById = indexBy(teachers, 'teacher_id');
  const activeByDevice = {};

  transactions.forEach((row) => {
    const deviceKey = String(row.device_key || '').trim();
    if (deviceKey && isBorrowingStatus(row.status)) activeByDevice[deviceKey] = row;
  });

  return chromebooks.map((device) => {
    const deviceKey = String(device.device_key || '').trim();
    const active = activeByDevice[deviceKey] || null;
    const checkTransaction = active || lastTransactionByDevice[deviceKey];
    const accessoryCheck = checkTransaction ? checksByTransaction[checkTransaction.transaction_id] : null;
    const status = normalizeDeviceStatus(device.device_status) || 'ไม่ระบุ';
    const borrowerType = active ? getTransactionBorrowerType(active) : '';
    const borrowerId = String(active
      ? (borrowerType === 'teacher'
        ? active.teacher_id || active.borrower_id || active.student_id || ''
        : active.student_id || active.borrower_id || '')
      : device.current_student_id || '').trim();
    const borrower = borrowerType === 'teacher'
      ? teachersById[borrowerId] || {}
      : studentsById[borrowerId] || teachersById[borrowerId] || {};

    return {
      device_key: deviceKey,
      asset_no: device.asset_no || '',
      accessory_check: accessoryCheck ? JSON.stringify(accessoryCheck) : '',
      device_status: status,
      borrower_type: borrowerType || (teachersById[borrowerId] ? 'teacher' : borrowerId ? 'student' : ''),
      borrower_id: status === STATUS.AVAILABLE ? '' : borrowerId,
      full_name: status === STATUS.AVAILABLE
        ? ''
        : active && active.borrower_name || borrower.full_name || (borrowerId ? 'ไม่พบชื่อในฐานข้อมูล' : ''),
      grade_level: status === STATUS.AVAILABLE
        ? ''
        : (borrowerType === 'teacher' || teachersById[borrowerId] ? 'ครู' : borrower.grade_level || ''),
      borrow_date: active ? active.borrow_date || '' : '',
    };
  }).sort((a, b) => String(a.asset_no || a.device_key).localeCompare(
    String(b.asset_no || b.device_key),
    'th',
    { numeric: true, sensitivity: 'base' }
  ));
}

function getSynchronizedInventory(waitMs) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(waitMs || 10000)) {
    throw new Error('ระบบกำลังอัปเดตสถานะเครื่อง กรุณาลองใหม่อีกครั้ง');
  }

  try {
    const chromebooks = getRows(SHEETS.CHROMEBOOKS);
    const transactions = getRows(SHEETS.TRANSACTIONS);
    const syncedDevices = reconcileDeviceRows(chromebooks, transactions);
    if (syncedDevices > 0) {
      rewriteObjects(SHEETS.CHROMEBOOKS, chromebooks);
      SpreadsheetApp.flush();
    }

    return {
      chromebooks,
      transactions,
      synced_devices: syncedDevices,
    };
  } finally {
    lock.releaseLock();
  }
}

function reconcileDeviceRows(chromebooks, transactions) {
  const activeByDevice = {};
  transactions.forEach((row) => {
    const deviceKey = String(row.device_key || '').trim();
    if (deviceKey && isBorrowingStatus(row.status)) activeByDevice[deviceKey] = row;
  });

  let changed = 0;
  chromebooks.forEach((device) => {
    const deviceKey = String(device.device_key || '').trim();
    const active = activeByDevice[deviceKey];
    const rawStatus = String(device.device_status || '').trim();
    const currentStatus = normalizeDeviceStatus(rawStatus);
    let nextStatus = currentStatus;
    let nextBorrowerId = device.current_student_id || '';

    if (active && currentStatus !== STATUS.REPAIR) {
      nextStatus = STATUS.BORROWED_DEVICE;
      nextBorrowerId = getTransactionBorrowerType(active) === 'teacher'
        ? active.teacher_id || active.borrower_id || active.student_id || ''
        : active.student_id || active.borrower_id || '';
    } else if (!active && (currentStatus === STATUS.BORROWED_DEVICE || currentStatus === STATUS.BORROWING)) {
      nextStatus = STATUS.AVAILABLE;
      nextBorrowerId = '';
    } else if (!active && currentStatus === STATUS.AVAILABLE) {
      nextBorrowerId = '';
    }

    if (nextStatus !== rawStatus || String(nextBorrowerId) !== String(device.current_student_id || '')) {
      device.device_status = nextStatus;
      device.current_student_id = nextBorrowerId;
      device.updated_at = nowText();
      changed++;
    }
  });

  return changed;
}

function countRepairLoans_(devices, active) {
  const keys = new Set(active.map(t => String(t.device_key || '').trim()).filter(Boolean));
  return devices.filter(d => normalizeDeviceStatus(d.device_status) === STATUS.REPAIR && keys.has(String(d.device_key).trim())).length;
}

function inventoryIssues_(devices, transactions) {
  const issues = [];
  const groups = new Map();
  const key = v => String(v ?? '').trim();
  function add(type, id, label) {
    if (!id) return;
    const name = type + ' · ' + id;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(label);
  }
  const active = transactions.filter(t => isBorrowingStatus(t.status));
  const known = new Set(devices.map(d => key(d.device_key)));
  const loans = new Map();
  active.forEach(t => {
    const k = key(t.device_key);
    const borrower = getTransactionBorrowerKey(t);
    const label = [t.borrower_name, borrower, k, 'Transactions แถว ' + t.__sheetRow].join(' · ');
    add('เครื่องถูกยืมซ้ำ', k, label);
    if (borrower.endsWith(':')) issues.push('ไม่มีรหัสผู้ยืม · ' + label);
    else add('ผู้ยืมมีหลายรายการ', borrower, label);
    if (!k || !known.has(k)) issues.push('ไม่พบเครื่องในทะเบียน · ' + label);
    loans.set(k, t);
  });
  devices.forEach(d => {
    const k = key(d.device_key);
    const label = [d.asset_no, k, 'Chromebooks แถว ' + d.__sheetRow].join(' · ');
    if (!k) issues.push('ไม่มีรหัสเครื่อง · ' + label);
    add('รหัสเครื่องซ้ำ', k, label);
    add('เลขทรัพย์สินซ้ำ', key(d.asset_no), label);
    const t = loans.get(k);
    const status = normalizeDeviceStatus(d.device_status);
    const holder = t ? getTransactionBorrowerKey(t).split(':').slice(1).join(':') : '';
    const expected = t ? [STATUS.BORROWED_DEVICE, STATUS.BORROWING, STATUS.REPAIR] : [STATUS.AVAILABLE, STATUS.REPAIR];
    if (!expected.includes(status) || key(d.current_student_id) !== holder) {
      issues.push('สถานะหรือผู้ถือไม่ตรง · ' + label + ' · ทะเบียน: ' + status + ' / ' + (d.current_student_id || '-') + ' · ผู้ยืมตามรายการ: ' + (holder || '-'));
    }
  });
  groups.forEach((rows, name) => {
    if (rows.length > 1) issues.push(name + ' : ' + rows.join(' / '));
  });
  return issues;
}

function getDashboardTables() {
  const students = getRows(SHEETS.STUDENTS);
  const teachers = getRows(SHEETS.TEACHERS);
  const transactions = getRows(SHEETS.TRANSACTIONS);
  const studentsById = indexBy(students, 'student_id');
  const teachersById = indexBy(teachers, 'teacher_id');
  const rows = transactions
    .slice()
    .reverse()
    .map((tx) => formatDashboardTransaction(tx, studentsById, teachersById));

  return {
    ...inventoryReport_(transactions, students, teachers),
    history_order: rows.filter(row => isBorrowingStatus(row.status) || row.status === STATUS.RETURNED).map(row => row.transaction_id),
    students: rows.filter((row) => row.borrower_type === 'student' && isBorrowingStatus(row.status)),
    teachers: rows.filter((row) => row.borrower_type === 'teacher' && isBorrowingStatus(row.status)),
    returned: rows.filter((row) => row.status === STATUS.RETURNED),
  };
}

function inventoryReport_(transactions, students, teachers) {
  const devices = getRows(SHEETS.CHROMEBOOKS);
  return { issues: inventoryIssues_(devices, transactions),
    devices: buildDeviceTrackingRows(devices, transactions, students, teachers) };
}

function formatDashboardTransaction(tx, studentsById, teachersById) {
  const borrowerType = getTransactionBorrowerType(tx);
  if (borrowerType === 'teacher') {
    const teacherId = tx.teacher_id || tx.borrower_id || tx.student_id || '';
    const teacher = teachersById[teacherId] || {};
    return {
      transaction_id: tx.transaction_id,
      borrower_type: 'teacher',
      borrower_id: teacherId || '0',
      full_name: tx.borrower_name || teacher.full_name || 'ครู',
      grade_level: 'ครู',
      borrow_date: tx.borrow_date || '',
      return_date: tx.return_date || '',
      status: tx.status || '',
      device_key: tx.device_key || '',
    };
  }

  const studentId = tx.student_id || tx.borrower_id || '';
  const student = studentsById[studentId] || {};
  return {
    transaction_id: tx.transaction_id,
    borrower_type: 'student',
    borrower_id: studentId,
    full_name: student.full_name || tx.borrower_name || '',
    grade_level: student.grade_level || '',
    borrow_date: tx.borrow_date || '',
    return_date: tx.return_date || '',
    status: tx.status || '',
    device_key: tx.device_key || '',
  };
}

function assignDevice(data) {
  const borrowerType = String(data.borrower_type || 'student').trim();
  const studentId = String(data.student_id || '').trim();
  const teacherName = String(data.teacher_name || '').trim();
  const deviceKey = required(data.device_key, 'เลขเครื่องนิยม');
  const borrowDate = data.borrow_date || todayText();
  const note = data.note || '';
  let borrower;

  if (borrowerType === 'teacher') {
    if (!teacherName) throw new Error('กรุณาระบุชื่อครู');
    borrower = getOrCreateTeacher(teacherName, data.phone || '');
  } else {
    const requiredStudentId = required(studentId, 'รหัสนักเรียน');
    const student = findRowByValue(SHEETS.STUDENTS, 'student_id', requiredStudentId);
    if (!student) throw new Error('ไม่พบนักเรียนรหัส ' + requiredStudentId);
    borrower = {
      borrower_type: 'student',
      borrower_id: requiredStudentId,
      student_id: requiredStudentId,
      teacher_id: '',
      borrower_name: student.row.full_name,
    };
  }

  const device = findRowByValue(SHEETS.CHROMEBOOKS, 'device_key', deviceKey);
  if (!device) throw new Error('ไม่พบ Chromebook เลขเครื่อง ' + deviceKey);
  const deviceStatus = normalizeDeviceStatus(device.row.device_status);
  if (deviceStatus === STATUS.REPAIR) throw new Error('เครื่องนี้อยู่ระหว่างส่งซ่อม');
  if (deviceStatus === STATUS.BORROWED_DEVICE || deviceStatus === STATUS.BORROWING) {
    throw new Error('เครื่องนี้ถูกยืมอยู่แล้ว');
  }

  const activeLoans = getRows(SHEETS.TRANSACTIONS).filter(row => isBorrowingStatus(row.status));
  if (deviceStatus !== STATUS.AVAILABLE || activeLoans.some(row => String(row.device_key).trim() === deviceKey)) throw new Error('เครื่องไม่ว่าง');
  if (activeLoans.some(row => getTransactionBorrowerKey(row) === borrower.borrower_type + ':' + borrower.borrower_id)) throw new Error('ผู้ยืมคนนี้ยังมีรายการยืมค้างอยู่');

  const now = nowText();
  appendObjects(SHEETS.TRANSACTIONS, [{
    transaction_id: Utilities.getUuid(),
    borrower_type: borrower.borrower_type,
    borrower_id: borrower.borrower_id,
    student_id: borrower.student_id,
    teacher_id: borrower.teacher_id,
    borrower_name: borrower.borrower_name,
    device_key: deviceKey,
    borrow_date: borrowDate,
    return_date: '',
    status: STATUS.BORROWING,
    note,
    created_at: now,
    updated_at: now,
  }]);

  updateRowByIndex(SHEETS.CHROMEBOOKS, device.index, {
    device_status: STATUS.BORROWED_DEVICE,
    current_student_id: borrower.borrower_id,
    updated_at: now,
  });

  return { message: 'บันทึกการยืมสำเร็จ', borrower_id: borrower.borrower_id, device_key: deviceKey };
}

function getStudentsByClass(data) {
  const gradeLevel = required(data.grade_level, 'ห้องเรียน');
  const devicesByKey = indexBy(getRows(SHEETS.CHROMEBOOKS), 'device_key');
  const activeBorrowerKeys = new Set(getRows(SHEETS.TRANSACTIONS)
    .filter((row) => isBorrowingStatus(row.status))
    .map((row) => getTransactionBorrowerKey(row)));

  return getRows(SHEETS.STUDENTS)
    .filter((row) => row.grade_level === gradeLevel)
    .sort(compareStudentsById)
    .map((row, index) => ({
      student_id: row.student_id,
      full_name: row.full_name,
      grade_level: row.grade_level,
      student_no: index + 1,
      original_student_no: row.student_no || '',
      phone: row.phone,
      already_borrowing: activeBorrowerKeys.has('student:' + row.student_id),
    }));
}

function bulkAssignDevices(data) {
  const assignments = data.assignments || [];
  const borrowDate = data.borrow_date || todayText();
  const note = data.note || '';
  if (!Array.isArray(assignments) || assignments.length === 0) {
    throw new Error('กรุณาเลือกรายการยืมอย่างน้อย 1 รายการ');
  }

  const now = nowText();
  const studentsById = indexBy(getRows(SHEETS.STUDENTS), 'student_id');
  const deviceRows = getRows(SHEETS.CHROMEBOOKS);
  const devicesByKey = indexBy(deviceRows, 'device_key');
  const txRows = getRows(SHEETS.TRANSACTIONS);
  reconcileDeviceRows(deviceRows, txRows);
  const activeBorrowerKeys = new Set(txRows
    .filter((row) => isBorrowingStatus(row.status))
    .map((row) => getTransactionBorrowerKey(row)));
  const usedDevices = new Set();
  let assigned = 0;
  let skipped = 0;
  const errors = [];

  assignments.forEach((item) => {
    const studentId = String(item.student_id || '').trim();
    const deviceKey = String(item.device_key || '').trim();
    if (!studentId || !deviceKey) {
      skipped++;
      return;
    }
    const student = studentsById[studentId];
    const device = devicesByKey[deviceKey];
    if (!student) {
      skipped++;
      errors.push(studentId + ': ไม่พบนักเรียน');
      return;
    }
    if (!device) {
      skipped++;
      errors.push(deviceKey + ': ไม่พบเครื่อง');
      return;
    }
    if (normalizeDeviceStatus(device.device_status) !== STATUS.AVAILABLE || usedDevices.has(deviceKey)) {
      skipped++;
      errors.push(deviceKey + ': เครื่องไม่ว่าง');
      return;
    }
    if (activeBorrowerKeys.has('student:' + studentId)) {
      skipped++;
      errors.push(studentId + ': มีรายการยืมค้างอยู่');
      return;
    }

    txRows.push({
      transaction_id: Utilities.getUuid(),
      borrower_type: 'student',
      borrower_id: studentId,
      student_id: studentId,
      teacher_id: '',
      borrower_name: student.full_name,
      device_key: deviceKey,
      borrow_date: borrowDate,
      return_date: '',
      status: STATUS.BORROWING,
      note,
      created_at: now,
      updated_at: now,
    });
    device.device_status = STATUS.BORROWED_DEVICE;
    device.current_student_id = studentId;
    device.updated_at = now;
    usedDevices.add(deviceKey);
    activeBorrowerKeys.add('student:' + studentId);
    assigned++;
  });

  rewriteObjects(SHEETS.CHROMEBOOKS, deviceRows);
  rewriteObjects(SHEETS.TRANSACTIONS, txRows);

  return {
    message: 'บันทึกยืมรายห้องสำเร็จ',
    assigned_count: assigned,
    skipped_count: skipped,
    errors: errors.slice(0, 20),
  };
}

function validateBulkLoans(data) {
  return processBulkLoans(data, false);
}

function importBulkLoans(data) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error('ระบบกำลังบันทึกรายการอื่นอยู่ กรุณาลองใหม่อีกครั้ง');
  }

  try {
    return processBulkLoans(data, true);
  } finally {
    lock.releaseLock();
  }
}

function processBulkLoans(data, shouldWrite) {
  const rows = data.rows || [];
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('ไม่พบรายการยืมสำหรับนำเข้า');
  }
  if (rows.length > 500) {
    throw new Error('นำเข้าได้ไม่เกิน 500 แถวต่อครั้ง');
  }

  const now = nowText();
  const studentRows = getRows(SHEETS.STUDENTS);
  const deviceRows = getRows(SHEETS.CHROMEBOOKS);
  const txRows = getRows(SHEETS.TRANSACTIONS);
  const studentsById = indexBy(studentRows, 'student_id');
  const devicesByKey = indexBy(deviceRows, 'device_key');
  const devicesByAssetNo = {};
  deviceRows.forEach((device) => {
    const assetKey = normalizeAssetNo(device.asset_no);
    if (!assetKey) return;
    if (!devicesByAssetNo[assetKey]) devicesByAssetNo[assetKey] = [];
    devicesByAssetNo[assetKey].push(device);
  });
  reconcileDeviceRows(deviceRows, txRows);
  const activeBorrowerKeys = new Set(txRows
    .filter((row) => isBorrowingStatus(row.status))
    .map((row) => getTransactionBorrowerKey(row)));
  const usedStudentIds = new Set();
  const usedDeviceKeys = new Set();
  const results = [];
  let assigned = 0;
  let skipped = 0;

  rows.forEach((raw, index) => {
    const mapped = mapBulkLoanRow(raw, index);
    const student = studentsById[mapped.student_id];
    const assetMatches = mapped.asset_no
      ? devicesByAssetNo[normalizeAssetNo(mapped.asset_no)] || []
      : [];
    const device = mapped.asset_no
      ? (assetMatches.length === 1 ? assetMatches[0] : null)
      : devicesByKey[mapped.device_key];
    const resolvedDeviceKey = device ? String(device.device_key || '').trim() : String(mapped.device_key || '').trim();
    let error = '';

    if (!mapped.student_id) error = 'ไม่พบรหัสนักเรียน';
    else if (!mapped.asset_no && !mapped.device_key) error = 'ไม่พบเลขที่ทรัพย์สิน';
    else if (!mapped.borrow_date) error = 'วันที่ยืมต้องเป็นรูปแบบ YYYY-MM-DD';
    else if (usedStudentIds.has(mapped.student_id)) error = 'รหัสนักเรียนซ้ำในไฟล์';
    else if (mapped.asset_no && assetMatches.length === 0) error = 'ไม่พบเลขที่ทรัพย์สินในทะเบียนเครื่อง';
    else if (mapped.asset_no && assetMatches.length > 1) error = 'เลขที่ทรัพย์สินซ้ำในทะเบียนเครื่อง';
    else if (!student) error = 'ไม่พบนักเรียนในฐานข้อมูล';
    else if (!device) error = 'ไม่พบเครื่องในฐานข้อมูล';
    else if (usedDeviceKeys.has(resolvedDeviceKey)) error = 'เลขที่ทรัพย์สินหรือเลขเครื่องซ้ำในไฟล์';
    else if (normalizeDeviceStatus(device.device_status) !== STATUS.AVAILABLE) error = 'เครื่องไม่ว่าง';
    else if (activeBorrowerKeys.has('student:' + mapped.student_id)) error = 'นักเรียนมีรายการยืมค้างอยู่';

    usedStudentIds.add(mapped.student_id);
    if (resolvedDeviceKey) usedDeviceKeys.add(resolvedDeviceKey);
    if (device) {
      mapped.device_key = resolvedDeviceKey;
      mapped.asset_no = String(device.asset_no || mapped.asset_no || '').trim();
    }

    if (error) {
      skipped++;
      results.push({
        source_sheet: mapped.source_sheet,
        source_row: mapped.source_row,
        student_id: mapped.student_id,
        asset_no: mapped.asset_no,
        device_key: mapped.device_key,
        borrow_date: mapped.borrow_date,
        success: false,
        message: error,
      });
      return;
    }

    activeBorrowerKeys.add('student:' + mapped.student_id);
    device.device_status = STATUS.BORROWED_DEVICE;
    device.current_student_id = mapped.student_id;
    device.updated_at = now;

    if (shouldWrite) {
      txRows.push({
        transaction_id: Utilities.getUuid(),
        borrower_type: 'student',
        borrower_id: mapped.student_id,
        student_id: mapped.student_id,
        teacher_id: '',
        borrower_name: student.full_name,
        device_key: mapped.device_key,
        borrow_date: mapped.borrow_date,
        return_date: '',
        status: STATUS.BORROWING,
        note: mapped.note || 'นำเข้ารายการยืมจาก Excel',
        created_at: now,
        updated_at: now,
      });
      assigned++;
    }

    results.push({
      source_sheet: mapped.source_sheet,
      source_row: mapped.source_row,
      student_id: mapped.student_id,
      full_name: student.full_name || '',
      grade_level: student.grade_level || '',
      asset_no: mapped.asset_no,
      device_key: mapped.device_key,
      borrow_date: mapped.borrow_date,
      success: true,
      message: shouldWrite ? 'บันทึกแล้ว' : 'พร้อมบันทึก',
    });
  });

  if (shouldWrite && assigned > 0) {
    rewriteObjects(SHEETS.CHROMEBOOKS, deviceRows);
    rewriteObjects(SHEETS.TRANSACTIONS, txRows);
    SpreadsheetApp.flush();
  }

  return {
    message: shouldWrite ? 'นำเข้ารายการยืมสำเร็จ' : 'ตรวจสอบไฟล์เรียบร้อย',
    total_count: rows.length,
    valid_count: results.filter((row) => row.success).length,
    assigned_count: assigned,
    skipped_count: skipped,
    results,
  };
}

function mapBulkLoanRow(row, index) {
  const get = makeGetter(row || {});
  const sourceRow = Number(row.source_row || row.__source_row || index + 2);
  return {
    source_sheet: String(row.source_sheet || row.__source_sheet || '').trim(),
    source_row: sourceRow,
    student_id: get('student_id', 'รหัสนักเรียน', 'เลขนักเรียน', 'เลขประจำตัวนักเรียน'),
    asset_no: get('asset_no', 'เลขที่ทรัพย์สิน', 'เลขทรัพย์สิน', 'เลขครุภัณฑ์'),
    device_key: get('device_key', 'เลขเครื่องนิยม', 'เลขเครื่อง', 'หมายเลขเครื่อง', 'Key', 'key'),
    borrow_date: normalizeBulkLoanDate(getRawValue(row, 'borrow_date', 'วันที่ยืม')),
    note: get('note', 'หมายเหตุ'),
  };
}

function normalizeAssetNo(value) {
  return String(value || '')
    .normalize('NFC')
    .replace(/\s+/g, '')
    .trim()
    .toLowerCase();
}

function normalizeBulkLoanDate(value) {
  const text = String(normalizeExcelDate(value) || '').trim() || todayText();
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return '';
  return text;
}

function getBorrowersByClass(data) {
  const gradeLevel = required(data.grade_level, 'ห้องเรียน');
  if (gradeLevel === 'ครู' || gradeLevel === '__TEACHERS__') {
    return getTeacherBorrowers();
  }

  const studentsById = indexBy(getRows(SHEETS.STUDENTS), 'student_id');
  const active = getRows(SHEETS.TRANSACTIONS)
    .filter((row) => isBorrowingStatus(row.status))
    .map((row) => ({ transaction: row, student: studentsById[row.student_id] }))
    .filter((item) => item.student && item.student.grade_level === gradeLevel)
    .map((item) => ({
      transaction_id: item.transaction.transaction_id,
      student_id: item.student.student_id,
      borrower_type: 'student',
      full_name: item.student.full_name,
      grade_level: item.student.grade_level,
      student_no: item.student.student_no,
      phone: item.student.phone,
      device_key: item.transaction.device_key,
      borrow_date: item.transaction.borrow_date,
    }));

  return active;
}

function getTeacherBorrowers() {
  const teachersById = indexBy(getRows(SHEETS.TEACHERS), 'teacher_id');
  return getRows(SHEETS.TRANSACTIONS)
    .filter((row) => isBorrowingStatus(row.status) && getTransactionBorrowerType(row) === 'teacher')
    .map((row) => {
      const teacher = teachersById[row.teacher_id || row.borrower_id] || {};
      return {
        transaction_id: row.transaction_id,
        student_id: row.teacher_id || row.borrower_id || '0',
        borrower_type: 'teacher',
        full_name: row.borrower_name || teacher.full_name || 'ครู',
        grade_level: 'ครู',
        student_no: '',
        phone: teacher.phone || '',
        device_key: row.device_key,
        borrow_date: row.borrow_date,
      };
    });
}

function bulkReturn(data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return bulkReturnLocked(data); }
  finally { lock.releaseLock(); }
}

function bulkReturnLocked(data) {
  const transactionIds = data.transaction_ids || [];
  const returnDate = data.return_date || todayText();
  if (!Array.isArray(transactionIds) || transactionIds.length === 0) {
    throw new Error('กรุณาเลือกรายการที่ต้องการคืน');
  }

  const txSheet = getSheet(SHEETS.TRANSACTIONS);
  const txValues = txSheet.getDataRange().getValues();
  const txHeaders = txValues[0];
  const txIdCol = txHeaders.indexOf('transaction_id');
  const statusCol = txHeaders.indexOf('status');
  const returnCol = txHeaders.indexOf('return_date');
  const updatedCol = txHeaders.indexOf('updated_at');
  const deviceCol = txHeaders.indexOf('device_key');
  const idSet = new Set(transactionIds.map(String));

  const returnedDevices = [];
  const now = nowText();

  const inspections = data.inspections || {};
  const checks = [];
  txValues.slice(1).forEach((values) => {
    const tx = rowToObject(txHeaders, values);
    if (!idSet.has(String(tx.transaction_id)) || !isBorrowingStatus(tx.status)) return;
    const input = inspections[tx.transaction_id] || {};
    const check = { inspection_id: Utilities.getUuid(), device_key: String(tx.device_key), transaction_id: tx.transaction_id,
      borrower_id: tx.borrower_id || tx.student_id || tx.teacher_id || '', inspection_date: returnDate, created_at: now };
    ['pen', 'pen_charger', 'charger'].forEach((key) => {
      const value = input[key] || 'ยังไม่ได้ตรวจ';
      if (['ครบ', 'ขาด', 'ชำรุด', 'ยังไม่ได้ตรวจ'].indexOf(value) < 0) throw new Error('สถานะอุปกรณ์ไม่ถูกต้อง');
      check[key] = value;
    });
    check.note = String(input.note || '').trim();
    if (check.note.length > 2000) throw new Error('หมายเหตุยาวเกิน 2000 ตัวอักษร');
    checks.push(check);
  });

  for (let i = 1; i < txValues.length; i++) {
    const row = txValues[i];
    if (idSet.has(String(row[txIdCol])) && isBorrowingStatus(row[statusCol])) {
      row[statusCol] = STATUS.RETURNED;
      row[returnCol] = returnDate;
      row[updatedCol] = now;
      returnedDevices.push(row[deviceCol]);
    }
  }

  if (checks.length !== idSet.size || idSet.has('')) throw new Error('รายการคืนเปลี่ยนแล้ว กรุณาโหลดใหม่');
  if (txValues.some(row => returnedDevices.includes(row[deviceCol]) && isBorrowingStatus(row[statusCol]))) throw new Error('พบรายการยืมซ้ำบนเครื่องเดียวกัน กรุณาตรวจทะเบียน');
  if (txValues.length > 1) {
    txSheet.getRange(2, 1, txValues.length - 1, txHeaders.length).setValues(txValues.slice(1));
  }

  const deviceRows = getRows(SHEETS.CHROMEBOOKS);
  const returnedSet = new Set(returnedDevices.map(String));
  deviceRows.forEach((row) => {
    if (returnedSet.has(String(row.device_key))) {
      const check = checks.filter((item) => item.device_key === String(row.device_key)).pop();
      if (check) row.accessory_check = JSON.stringify(check);
      if (normalizeDeviceStatus(row.device_status) !== STATUS.REPAIR) row.device_status = STATUS.AVAILABLE;
      row.current_student_id = '';
      row.updated_at = now;
    }
  });
  rewriteObjects(SHEETS.CHROMEBOOKS, deviceRows);

  appendObjects('AccessoryHistory', checks);
  SpreadsheetApp.flush();

  return { message: 'คืนเครื่องสำเร็จ', returned_count: returnedDevices.length };
}

function importStudentMaster(data) {
  const rows = data.rows || [];
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('ไม่พบข้อมูลนักเรียนสำหรับนำเข้า');

  const now = nowText();
  const existingRows = getRows(SHEETS.STUDENTS);
  const studentMap = indexBy(existingRows, 'student_id');
  let inserted = 0;
  let updated = 0;
  let skipped = 0;

  rows.forEach((raw) => {
    const mapped = mapStudentRow(raw);
    if (!mapped.student_id || !mapped.full_name) {
      skipped++;
      return;
    }

    if (studentMap[mapped.student_id]) {
      Object.assign(studentMap[mapped.student_id], {
        citizen_id: mapped.citizen_id,
        full_name: mapped.full_name,
        grade_level: mapped.grade_level,
        student_no: mapped.student_no,
        prefix: mapped.prefix,
        first_name: mapped.first_name,
        last_name: mapped.last_name,
        birth_date: mapped.birth_date,
        house_no: mapped.house_no,
        village_no: mapped.village_no,
        subdistrict: mapped.subdistrict,
        district: mapped.district,
        province: mapped.province,
        phone: mapped.phone,
        address: mapped.address,
        updated_at: now,
      });
      updated++;
    } else {
      const row = {
        student_id: mapped.student_id,
        citizen_id: mapped.citizen_id,
        full_name: mapped.full_name,
        grade_level: mapped.grade_level,
        student_no: mapped.student_no,
        prefix: mapped.prefix,
        first_name: mapped.first_name,
        last_name: mapped.last_name,
        birth_date: mapped.birth_date,
        house_no: mapped.house_no,
        village_no: mapped.village_no,
        subdistrict: mapped.subdistrict,
        district: mapped.district,
        province: mapped.province,
        phone: mapped.phone,
        address: mapped.address,
        created_at: now,
        updated_at: now,
      };
      existingRows.push(row);
      studentMap[mapped.student_id] = row;
      inserted++;
    }
  });

  rewriteObjects(SHEETS.STUDENTS, existingRows);
  return {
    message: 'นำเข้าฐานข้อมูลนักเรียนสำเร็จ',
    imported_students: inserted,
    updated_students: updated,
    skipped_rows: skipped,
  };
}

function importBorrowHistory(data) {
  const rows = data.rows || [];
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('ไม่พบข้อมูลยอดยืมสำหรับนำเข้า');

  const now = nowText();
  const studentRows = getRows(SHEETS.STUDENTS);
  const teacherRows = getRows(SHEETS.TEACHERS);
  const deviceRows = getRows(SHEETS.CHROMEBOOKS);
  const txRows = getRows(SHEETS.TRANSACTIONS);
  const studentMap = indexBy(studentRows, 'student_id');
  const teacherMap = indexBy(teacherRows, 'teacher_id');
  const deviceMap = indexBy(deviceRows, 'device_key');
  const existingActive = new Set(txRows
    .filter((row) => isBorrowingStatus(row.status))
    .map((row) => getTransactionBorrowerKey(row) + '|' + String(row.device_key)));
  const activeTxByDevice = {};
  const activeTxListByDevice = {};
  txRows.forEach((row) => {
    if (isBorrowingStatus(row.status) && row.device_key) {
      const deviceKey = String(row.device_key);
      if (!activeTxByDevice[deviceKey]) activeTxByDevice[deviceKey] = row;
      if (!activeTxListByDevice[deviceKey]) activeTxListByDevice[deviceKey] = [];
      activeTxListByDevice[deviceKey].push(row);
    }
  });

  let deviceInserted = 0;
  let deviceUpdated = 0;
  let transactionInserted = 0;
  let transactionUpdated = 0;
  let duplicateTransactionsClosed = 0;
  let missingStudents = 0;
  let importedTeachers = 0;
  let skipped = 0;

  rows.forEach((raw) => {
    const mapped = mapBorrowRow(raw);
    if (!getMappedBorrowerId(mapped) || !mapped.device_key) {
      skipped++;
      return;
    }

    const borrower = resolveBorrowerFromImport(mapped, studentMap, teacherRows, teacherMap, now);
    if (borrower.borrower_type === 'student' && !studentMap[borrower.student_id]) {
      missingStudents++;
    }
    if (borrower.created_teacher) importedTeachers++;

    if (deviceMap[mapped.device_key]) {
      Object.assign(deviceMap[mapped.device_key], {
        asset_no: mapped.asset_no || deviceMap[mapped.device_key].asset_no,
        device_status: STATUS.BORROWED_DEVICE,
        current_student_id: borrower.borrower_id,
        updated_at: now,
      });
      deviceUpdated++;
    } else {
      const device = {
        device_key: mapped.device_key,
        asset_no: mapped.asset_no,
        device_status: STATUS.BORROWED_DEVICE,
        current_student_id: borrower.borrower_id,
        updated_at: now,
      };
      deviceRows.push(device);
      deviceMap[mapped.device_key] = device;
      deviceInserted++;
    }

    const txKey = borrower.borrower_type + ':' + borrower.borrower_id + '|' + String(mapped.device_key);
    const deviceTxKey = String(mapped.device_key);
    const activeTx = activeTxByDevice[deviceTxKey];
    if (activeTx) {
      activeTx.borrower_type = borrower.borrower_type;
      activeTx.borrower_id = borrower.borrower_id;
      activeTx.student_id = borrower.student_id;
      activeTx.teacher_id = borrower.teacher_id;
      activeTx.borrower_name = borrower.borrower_name;
      activeTx.borrow_date = mapped.borrow_date || activeTx.borrow_date || todayText();
      activeTx.return_date = '';
      activeTx.status = STATUS.BORROWING;
      activeTx.note = 'Updated from Excel import';
      activeTx.updated_at = now;
      existingActive.add(txKey);
      transactionUpdated++;

      const duplicateTxRows = (activeTxListByDevice[deviceTxKey] || []).filter((row) => row !== activeTx);
      duplicateTxRows.forEach((row) => {
        row.status = STATUS.RETURNED;
        row.return_date = row.return_date || todayText();
        row.note = row.note || 'Closed duplicate active transaction during Excel import';
        row.updated_at = now;
        duplicateTransactionsClosed++;
      });
    } else if (!existingActive.has(txKey)) {
      txRows.push({
        transaction_id: Utilities.getUuid(),
        borrower_type: borrower.borrower_type,
        borrower_id: borrower.borrower_id,
        student_id: borrower.student_id,
        teacher_id: borrower.teacher_id,
        borrower_name: borrower.borrower_name,
        device_key: mapped.device_key,
        borrow_date: mapped.borrow_date || todayText(),
        return_date: '',
        status: STATUS.BORROWING,
        note: 'ยอดยกมาจาก Excel',
        created_at: now,
        updated_at: now,
      });
      existingActive.add(txKey);
      activeTxByDevice[deviceTxKey] = txRows[txRows.length - 1];
      activeTxListByDevice[deviceTxKey] = [txRows[txRows.length - 1]];
      transactionInserted++;
    }
  });

  rewriteObjects(SHEETS.TEACHERS, teacherRows);
  rewriteObjects(SHEETS.CHROMEBOOKS, deviceRows);
  rewriteObjects(SHEETS.TRANSACTIONS, txRows);

  return {
    message: 'นำเข้ายอดยืมเก่าสำเร็จ',
    imported_devices: deviceInserted,
    updated_devices: deviceUpdated,
    imported_transactions: transactionInserted,
    updated_transactions: transactionUpdated,
    closed_duplicate_transactions: duplicateTransactionsClosed,
    imported_teachers: importedTeachers,
    missing_students: missingStudents,
    skipped_rows: skipped,
  };
}

function mapStudentRow(row) {
  const get = makeGetter(row);
  const prefix = get('คำนำหน้า', 'prefix', 'คำนำหน้าชื่อ');
  const firstName = get('ชื่อ', 'first_name');
  const lastName = get('สกุล', 'นามสกุล', 'last_name');
  const fullName = get('คำนำหน้า+ชื่อ+สกุล', 'ชื่อสกุล', 'ชื่อ-นามสกุล', 'full_name', 'ชื่อ - นามสกุล', 'ชื่อ นามสกุล') ||
    [prefix + firstName, lastName].filter(Boolean).join(' ');
  const houseNo = get('บ้านเลขที่', 'house_no', 'เลขที่บ้าน');
  const villageNo = get('หมู่', 'หมู่บ้าน', 'village_no', 'village');
  const subdistrict = get('ตำบล', 'subdistrict');
  const district = get('อำเภอ', 'district');
  const province = get('จังหวัด', 'province');
  const addressParts = [
    houseNo ? 'บ้านเลขที่ ' + houseNo : '',
    villageNo ? 'หมู่ ' + villageNo : '',
    subdistrict,
    district,
    province,
  ].filter(Boolean);

  return {
    student_id: get('รหัสนักเรียน', 'student_id', 'เลขประจำตัว', 'เลขประจำตัวนักเรียน'),
    citizen_id: get('เลขบัตรประชาชนนักเรียน', 'เลขบัตรประชาชน', 'citizen_id', 'national_id', 'เลขประจำตัวประชาชน'),
    grade_level: get('ชั้น+ห้อง', 'ระดับชั้น+ห้อง', 'grade_level', 'ห้อง', 'ชั้น', 'ระดับชั้น', 'ชั้น/ห้อง'),
    student_no: get('เลขที่', 'student_no'),
    prefix,
    first_name: firstName,
    last_name: lastName,
    full_name: fullName,
    birth_date: normalizeExcelDate(getRawValue(row, 'วันเกิด', 'birth_date', 'วัน/เดือน/ปีเกิด')),
    house_no: houseNo,
    village_no: villageNo,
    subdistrict,
    district,
    province,
    phone: get('เบอร์โทรศัพท์', 'เบอร์โทรศัพท์มือถือ', 'เบอร์โทร', 'phone', 'โทรศัพท์', 'โทรศัพท์มือถือ'),
    address: get('address', 'ที่อยู่') || addressParts.join(' '),
  };
}

function mapBorrowRow(row) {
  const student = mapStudentRow(row);
  const get = makeGetter(row);
  const borrowerType = normalizeBorrowerType(get('borrower_type', 'ประเภทผู้ยืม', 'ประเภท'));
  const borrowerId = get('borrower_id', 'รหัสผู้ยืม', 'รหัส', 'รหัสครู', 'teacher_id', 'เลขประจำตัวครู', 'เลขครู');
  const teacherId = get('teacher_id', 'รหัสครู', 'เลขประจำตัวครู', 'เลขครู');
  return Object.assign(student, {
    borrower_type: borrowerType,
    borrower_id: borrowerId,
    teacher_id: teacherId || (looksLikeTeacherId(borrowerId) ? borrowerId : ''),
    device_key: get('เลขเครื่องนิยม', 'Key', 'key', 'device_key', 'เลขเครื่อง', 'หมายเลขเครื่อง'),
    asset_no: get('เลขที่ทรัพย์สิน', 'asset_no', 'เลขครุภัณฑ์'),
    borrow_date: normalizeExcelDate(getRawValue(row, 'วันที่ตรวจสอบ', 'borrow_date', 'วันที่ยืม')),
  });
}

function resolveBorrowerFromImport(mapped, studentMap, teacherRows, teacherMap, now) {
  if (isTeacherBorrower(mapped)) {
    const teacher = getOrCreateTeacherInRows(
      mapped.full_name || 'ครู',
      mapped.phone || '',
      teacherRows,
      teacherMap,
      now,
      mapped.teacher_id || mapped.borrower_id
    );
    return {
      borrower_type: 'teacher',
      borrower_id: teacher.teacher_id,
      student_id: '0',
      teacher_id: teacher.teacher_id,
      borrower_name: teacher.full_name,
      created_teacher: teacher.created_teacher,
    };
  }

  const studentId = mapped.student_id || mapped.borrower_id;
  const student = studentMap[studentId] || {};
  return {
    borrower_type: 'student',
    borrower_id: studentId,
    student_id: studentId,
    teacher_id: '',
    borrower_name: student.full_name || mapped.full_name || '',
    created_teacher: false,
  };
}

function isTeacherBorrower(mapped) {
  const id = String(mapped.student_id || '').trim();
  const borrowerId = String(mapped.borrower_id || '').trim();
  const teacherId = String(mapped.teacher_id || '').trim();
  const type = String(mapped.borrower_type || '').trim().toLowerCase();
  const name = String(mapped.full_name || '').trim();
  const prefix = String(mapped.prefix || '').trim();
  return type === 'teacher' ||
    type === 'ครู' ||
    looksLikeTeacherId(teacherId) ||
    looksLikeTeacherId(borrowerId) ||
    id === '0' ||
    prefix === 'ครู' ||
    name.indexOf('ครู') === 0;
}

function getOrCreateTeacher(fullName, phone) {
  const rows = getRows(SHEETS.TEACHERS);
  const map = indexBy(rows, 'teacher_id');
  const teacher = getOrCreateTeacherInRows(fullName, phone, rows, map, nowText());
  if (teacher.created_teacher) rewriteObjects(SHEETS.TEACHERS, rows);
  return {
    borrower_type: 'teacher',
    borrower_id: teacher.teacher_id,
    student_id: '0',
    teacher_id: teacher.teacher_id,
    borrower_name: teacher.full_name,
  };
}

function getOrCreateTeacherInRows(fullName, phone, rows, map, now, preferredTeacherId) {
  const cleanName = normalizeTeacherName(fullName);
  const cleanNameKey = teacherNameKey(cleanName);
  const existingByName = rows.find((row) => teacherNameKey(row.full_name) === cleanNameKey);
  const teacherId = normalizeTeacherId(preferredTeacherId) || (existingByName && existingByName.teacher_id) || makeTeacherId(cleanName);
  if (map[teacherId]) {
    if (phone && !map[teacherId].phone) map[teacherId].phone = phone;
    if (cleanName && (!map[teacherId].full_name || map[teacherId].full_name === 'ครูไม่ระบุชื่อ')) map[teacherId].full_name = cleanName;
    map[teacherId].updated_at = now;
    map[teacherId].created_teacher = false;
    return map[teacherId];
  }
  if (existingByName) {
    if (phone && !existingByName.phone) existingByName.phone = phone;
    existingByName.updated_at = now;
    existingByName.created_teacher = false;
    map[existingByName.teacher_id] = existingByName;
    return existingByName;
  }

  const teacher = {
    teacher_id: teacherId,
    prefix: 'ครู',
    full_name: cleanName,
    phone: phone || '',
    created_at: now,
    updated_at: now,
    created_teacher: true,
  };
  rows.push(teacher);
  map[teacherId] = teacher;
  return teacher;
}

function normalizeTeacherName(fullName) {
  const text = String(fullName || '')
    .replace(/^ครูผู้สอน\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return 'ครูไม่ระบุชื่อ';
  return text.indexOf('ครู') === 0 ? text : 'ครู ' + text;
}

function teacherNameKey(fullName) {
  return String(fullName || '')
    .replace(/^ครูผู้สอน\s*/i, '')
    .replace(/^ครู\s*/i, '')
    .replace(/^(นาย|นาง|นางสาว|เด็กชาย|เด็กหญิง)\s*/i, '')
    .replace(/\s+/g, '')
    .trim()
    .toLowerCase();
}

function makeTeacherId(fullName) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, fullName);
  const hex = digest.map((byte) => {
    const value = (byte + 256) % 256;
    return ('0' + value.toString(16)).slice(-2);
  }).join('').slice(0, 10).toUpperCase();
  return 'T' + hex;
}

function getMappedBorrowerId(mapped) {
  return String(mapped.teacher_id || mapped.borrower_id || mapped.student_id || '').trim();
}

function normalizeBorrowerType(value) {
  const text = String(value || '').trim().toLowerCase();
  if (!text) return '';
  if (text === 'teacher' || text === 'ครู') return 'teacher';
  if (text === 'student' || text === 'นักเรียน') return 'student';
  return text;
}

function normalizeTeacherId(value) {
  const text = String(value || '').trim().toUpperCase();
  if (!text) return '';
  if (text === '0') return '';
  return text;
}

function looksLikeTeacherId(value) {
  return /^T[0-9A-Z_-]+$/i.test(String(value || '').trim());
}

function getTransactionBorrowerType(row) {
  if (row.borrower_type) return String(row.borrower_type);
  return String(row.student_id) === '0' || row.teacher_id ? 'teacher' : 'student';
}

function getTransactionBorrowerKey(row) {
  const type = getTransactionBorrowerType(row);
  if (type === 'teacher') return 'teacher:' + String(row.teacher_id || row.borrower_id || row.student_id || '');
  return 'student:' + String(row.student_id || row.borrower_id || '');
}

function isBorrowingStatus(status) {
  return String(status || '').trim() === STATUS.BORROWING;
}

function normalizeDeviceStatus(status) {
  const text = String(status || '')
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, '')
    .replace(/([\u0E47-\u0E4E])\1+/g, '$1');
  const knownStatuses = [
    STATUS.AVAILABLE,
    STATUS.BORROWED_DEVICE,
    STATUS.BORROWING,
    STATUS.REPAIR,
  ];
  const matched = knownStatuses.find((value) => text === String(value).replace(/\s+/g, ''));
  return matched || text;
}

function isTransactionDeviceStillBorrowed(row, devicesByKey) {
  const device = devicesByKey[row.device_key];
  if (!device) return false;
  const status = normalizeDeviceStatus(device.device_status);
  return status === STATUS.BORROWED_DEVICE || status === STATUS.BORROWING;
}

function rowToObject(headers, row) {
  const obj = {};
  headers.forEach((header, index) => {
    obj[header] = row[index];
  });
  return obj;
}

function makeGetter(row) {
  return (...keys) => {
    for (let i = 0; i < keys.length; i++) {
      const value = getRawValue(row, keys[i]);
      if (value !== undefined && value !== null && String(value).trim() !== '') return String(value).trim();
    }
    return '';
  };
}

function getRawValue(row, ...keys) {
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (Object.prototype.hasOwnProperty.call(row, key)) return row[key];
    const foundKey = Object.keys(row).find((candidate) => normalizeHeader(candidate) === normalizeHeader(key));
    if (foundKey) return row[foundKey];
  }
  return '';
}

function normalizeHeader(value) {
  return String(value || '').replace(/\s+/g, '').toLowerCase();
}

function normalizeSearchText(value) {
  return String(value || '').replace(/\s+/g, '').trim().toLowerCase();
}

function listClasses() {
  const classes = getRows(SHEETS.STUDENTS)
    .map((row) => row.grade_level)
    .filter(Boolean);
  const hasTeachers = getRows(SHEETS.TEACHERS).length > 0 ||
    getRows(SHEETS.TRANSACTIONS).some((row) => getTransactionBorrowerType(row) === 'teacher');
  const result = Array.from(new Set(classes)).sort(naturalClassSort);
  if (hasTeachers) result.push('ครู');
  return result;
}

function listGradeGroups() {
  const groups = {};
  getRows(SHEETS.STUDENTS).forEach((student) => {
    const gradeLevel = String(student.grade_level || '').trim();
    const gradePrefix = getGradePrefix(gradeLevel);
    if (!gradePrefix) return;
    if (!groups[gradePrefix]) {
      groups[gradePrefix] = {
        grade_prefix: gradePrefix,
        student_count: 0,
        rooms: new Set(),
      };
    }
    groups[gradePrefix].student_count++;
    if (gradeLevel) groups[gradePrefix].rooms.add(gradeLevel);
  });

  return Object.keys(groups)
    .sort(naturalClassSort)
    .map((key) => ({
      grade_prefix: groups[key].grade_prefix,
      student_count: groups[key].student_count,
      room_count: groups[key].rooms.size,
    }));
}

function listUnborrowedStudentsByGrade(data) {
  const gradePrefix = required(data.grade_prefix, 'ระดับชั้น');
  const inventory = getSynchronizedInventory(10000);
  const activeStudentIds = new Set(inventory.transactions
    .filter((row) => isBorrowingStatus(row.status) && getTransactionBorrowerType(row) === 'student')
    .map((row) => String(row.student_id || row.borrower_id || '').trim())
    .filter(Boolean));
  const seenStudentIds = new Set();
  const grouped = {};

  getRows(SHEETS.STUDENTS)
    .filter((student) => getGradePrefix(student.grade_level) === gradePrefix)
    .filter((student) => {
      const studentId = String(student.student_id || '').trim();
      if (!studentId || activeStudentIds.has(studentId) || seenStudentIds.has(studentId)) return false;
      seenStudentIds.add(studentId);
      return true;
    })
    .sort((a, b) => {
      const classCompare = naturalClassSort(a.grade_level, b.grade_level);
      if (classCompare !== 0) return classCompare;
      return compareStudentsById(a, b);
    })
    .forEach((student) => {
      const gradeLevel = String(student.grade_level || gradePrefix).trim();
      if (!grouped[gradeLevel]) grouped[gradeLevel] = [];
      grouped[gradeLevel].push({
        student_id: student.student_id,
        full_name: student.full_name,
        grade_level: gradeLevel,
        student_no: grouped[gradeLevel].length + 1,
        original_student_no: student.student_no || '',
      });
    });

  const rooms = Object.keys(grouped)
    .sort(naturalClassSort)
    .map((gradeLevel) => ({
      grade_level: gradeLevel,
      student_count: grouped[gradeLevel].length,
      students: grouped[gradeLevel],
    }));

  return {
    grade_prefix: gradePrefix,
    generated_at: nowText(),
    total_students: rooms.reduce((sum, room) => sum + room.student_count, 0),
    room_count: rooms.length,
    rooms,
  };
}

function getAuditBorrowerId(row) {
  return getTransactionBorrowerType(row) === 'teacher'
    ? 'teacher:' + String(row.teacher_id || row.borrower_id || '')
    : String(row.student_id || row.borrower_id || '').trim();
}

function getAuditPeople(grade) {
  if (grade !== 'ครู') return getRows(SHEETS.STUDENTS);
  return getRows(SHEETS.TEACHERS).map((row) => Object.assign({}, row, {
    student_id: 'teacher:' + String(row.teacher_id), grade_level: 'ครู',
  }));
}

function listAnnualStudentDeviceAudit(data) {
  const gradePrefix = required(data.grade_prefix, 'ระดับชั้น');
  const year = String(data.academic_year || '').trim();
  const term = String(data.term || '').trim();
  let checks = {};
  if (year || term) {
    requireRepairAdmin(data);
    if (!/^25\d{2}$/.test(year) || !['1', '2'].includes(term)) throw new Error('กรุณาเลือกปีการศึกษาและเทอม');
    checks = indexBy(getRows('TermAudits').filter((row) => String(row.academic_year) === year && String(row.term) === term), 'student_id');
  }
  const inventory = getSynchronizedInventory(10000);
  const devicesByKey = indexBy(inventory.chromebooks, 'device_key');
  const activeLoanByStudentId = {};

  inventory.transactions.forEach((row) => {
    if (!isBorrowingStatus(row.status) || getTransactionBorrowerType(row) !== (gradePrefix === 'ครู' ? 'teacher' : 'student')) return;
    const studentId = getAuditBorrowerId(row);
    if (studentId) activeLoanByStudentId[studentId] = row;
  });

  const grouped = {};
  getAuditPeople(gradePrefix)
    .filter((student) => getGradePrefix(student.grade_level) === gradePrefix)
    .sort((a, b) => {
      const classCompare = naturalClassSort(a.grade_level, b.grade_level);
      if (classCompare !== 0) return classCompare;
      return compareStudentsById(a, b);
    })
    .forEach((student) => {
      const gradeLevel = String(student.grade_level || gradePrefix).trim();
      const studentId = String(student.student_id || '').trim();
      const loan = activeLoanByStudentId[studentId] || null;
      const device = loan ? devicesByKey[loan.device_key] || {} : {};
      const check = checks[studentId];
      const current = check && (loan
        ? String(check.transaction_id) === String(loan.transaction_id) && String(check.device_key) === String(loan.device_key)
        : !check.transaction_id && check.device_result === 'ไม่ได้ยืม');
      const savedFields = {};
      ['checked_on', 'inspector', 'device_result', 'pen', 'pen_charger', 'charger', 'note'].forEach((key) => { savedFields[key] = current ? check[key] || '' : ''; });
      if (!grouped[gradeLevel]) grouped[gradeLevel] = [];
      grouped[gradeLevel].push({
        no: grouped[gradeLevel].length + 1,
        student_id: studentId,
        full_name: student.full_name || '',
        grade_level: gradeLevel,
        borrow_status: loan ? 'ยืมแล้ว' : 'ยังไม่ได้ยืม',
        transaction_id: loan ? loan.transaction_id : '',
        asset_no: loan ? device.asset_no || '' : '',
        device_key: loan ? loan.device_key || '' : '',
        borrow_date: loan ? loan.borrow_date || '' : '',
        original_student_no: student.student_no || '',
        audit_status: !check ? 'ยังไม่ได้ตรวจ' : current ? 'ตรวจแล้ว' : 'ต้องตรวจใหม่',
        ...savedFields,
      });
    });

  const rooms = Object.keys(grouped)
    .sort(naturalClassSort)
    .map((gradeLevel) => {
      const students = grouped[gradeLevel];
      const borrowedCount = students.filter((student) => student.borrow_status === 'ยืมแล้ว').length;
      return {
        grade_level: gradeLevel,
        student_count: students.length,
        borrowed_count: borrowedCount,
        unborrowed_count: students.length - borrowedCount,
        students,
      };
    });

  return {
    grade_prefix: gradePrefix,
    generated_at: nowText(),
    total_students: rooms.reduce((sum, room) => sum + room.student_count, 0),
    total_borrowed: rooms.reduce((sum, room) => sum + room.borrowed_count, 0),
    total_unborrowed: rooms.reduce((sum, room) => sum + room.unborrowed_count, 0),
    academic_year: year,
    term,
    room_count: rooms.length,
    rooms,
  };
}

function getGradePrefix(value) {
  const text = String(value || '').replace(/\s+/g, '').trim();
  if (!text) return '';
  const match = text.match(/^(.+?\d+)(?:[/\\-]|ห้อง)/i);
  return match ? match[1] : text;
}

function listTermAuditProgress(data) {
  requireRepairAdmin(data);
  const year = String(data.academic_year || '').trim();
  const term = String(data.term || '').trim();
  if (!/^25\d{2}$/.test(year) || !['1', '2'].includes(term)) throw new Error('กรุณาเลือกปีการศึกษาและเทอม');
  const grade = String(data.grade_prefix || '').trim();
  const latest = indexBy(getRows('TermAudits').filter((row) => String(row.academic_year) === year && String(row.term) === term), 'student_id');
  const active = indexBy(getRows(SHEETS.TRANSACTIONS).filter((row) => isBorrowingStatus(row.status) && getTransactionBorrowerType(row) === (grade === 'ครู' ? 'teacher' : 'student')).map((row) => Object.assign({}, row, { student_id: getAuditBorrowerId(row) })), 'student_id');
  const devices = indexBy(getRows(SHEETS.CHROMEBOOKS), 'device_key');
  const students = Array.from(new Map(getAuditPeople(grade).filter((row) => row.student_id && (!grade || getGradePrefix(row.grade_level) === grade)).map((row) => [String(row.student_id), row])).values());
  const rows = students.sort((a, b) => naturalClassSort(a.grade_level, b.grade_level) || compareStudentsById(a, b)).map((student) => {
    const id = String(student.student_id), check = latest[id], loan = active[id];
    const current = check && (loan ? String(check.transaction_id) === String(loan.transaction_id) && String(check.device_key) === String(loan.device_key) : !check.transaction_id && check.device_result === 'ไม่ได้ยืม');
    return { student_id: id, full_name: student.full_name || '', grade_level: student.grade_level || '',
      audit_status: !check ? 'ยังไม่ได้ตรวจ' : current ? 'ตรวจแล้ว' : 'ต้องตรวจใหม่',
      borrow_status: loan ? 'กำลังยืม' : 'ไม่ได้ยืม', device_key: loan ? loan.device_key : '',
      asset_no: loan ? (devices[loan.device_key] || {}).asset_no || '' : '',
      checked_on: check ? check.checked_on : '', inspector: check ? check.inspector : '',
      device_result: check ? check.device_result : '', pen: check ? check.pen : '',
      pen_charger: check ? check.pen_charger : '', charger: check ? check.charger : '', note: check ? check.note : '' };
  });
  return { academic_year: year, term, generated_at: nowText(), rows,
    total: rows.length, checked: rows.filter((row) => row.audit_status === 'ตรวจแล้ว').length,
    unchecked: rows.filter((row) => row.audit_status === 'ยังไม่ได้ตรวจ').length,
    changed: rows.filter((row) => row.audit_status === 'ต้องตรวจใหม่').length };
}

function importTermAudit(data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return processTermAudit(data, true); }
  finally { lock.releaseLock(); }
}

function processTermAudit(data, write) {
  const adminId = requireRepairAdmin(data);
  if (!Array.isArray(data.rows) || !data.rows.length || data.rows.length > 2000) throw new Error('รองรับไฟล์ 1–2000 แถวต่อครั้ง');
  const students = indexBy(getRows(SHEETS.STUDENTS).concat(getAuditPeople('ครู')), 'student_id');
  const devices = indexBy(getRows(SHEETS.CHROMEBOOKS), 'device_key');
  const transactions = getRows(SHEETS.TRANSACTIONS);
  const txById = indexBy(transactions, 'transaction_id');
  const previous = indexBy(getRows('TermAudits'), 'audit_key');
  const seen = new Set();
  const pending = [];
  const results = [];
  const fields = ['academic_year', 'term', 'student_id', 'transaction_id', 'device_key', 'asset_no', 'checked_on', 'inspector', 'device_result', 'pen', 'pen_charger', 'charger', 'note'];
  data.rows.forEach((raw, index) => {
    const row = {};
    fields.forEach((key) => { row[key] = String(raw[key] == null ? '' : raw[key]).trim(); });
    const result = { source_sheet: String(raw.source_sheet || ''), source_row: Number(raw.source_row || index + 2), student_id: row.student_id };
    if (!['checked_on', 'inspector', 'device_result', 'pen', 'pen_charger', 'charger', 'note'].some((key) => row[key])) {
      results.push(Object.assign(result, { status: 'skipped', message: 'ยังไม่ได้กรอกผลตรวจ' })); return;
    }
    let error = '';
    const student = students[row.student_id];
    const tx = txById[row.transaction_id];
    const device = devices[row.device_key];
    if (!/^25\d{2}$/.test(row.academic_year) || !['1', '2'].includes(row.term)) error = 'ปีการศึกษาต้องเป็น พ.ศ. และเทอม 1 หรือ 2';
    else if (!student) error = 'ไม่พบรหัสนักเรียน';
    else if (!row.checked_on || normalizeBulkLoanDate(row.checked_on) !== row.checked_on) error = 'วันที่ตรวจต้องเป็น YYYY-MM-DD (ค.ศ.)';
    else if (!row.inspector || row.inspector.length > 200) error = 'กรุณาระบุผู้ตรวจ ไม่เกิน 200 ตัวอักษร';
    else if (!['พบเครื่อง-ปกติ', 'พบเครื่อง-ชำรุด', 'ไม่พบเครื่อง', 'ไม่ได้ยืม'].includes(row.device_result)) error = 'ผลตรวจเครื่องไม่ถูกต้อง';
    else if (row.note.length > 2000) error = 'หมายเหตุยาวเกิน 2000 ตัวอักษร';
    else if (row.device_result === 'ไม่ได้ยืม') {
      if (row.device_key || row.transaction_id || row.asset_no || transactions.some((item) => isBorrowingStatus(item.status) && getAuditBorrowerId(item) === row.student_id)) error = 'ผู้ยืมมีรายการยืม กรุณาดาวน์โหลดไฟล์ใหม่';
      else if (['pen', 'pen_charger', 'charger'].some((key) => row[key] && row[key] !== 'ยังไม่ได้ตรวจ')) error = 'ผู้ไม่ได้ยืมไม่ต้องกรอกผลตรวจอุปกรณ์';
    } else if (!tx || !isBorrowingStatus(tx.status) || getAuditBorrowerId(tx) !== row.student_id || String(tx.device_key) !== row.device_key || !device || String(device.asset_no || '') !== row.asset_no) error = 'เครื่องหรือผู้ยืมเปลี่ยนแล้ว กรุณาดาวน์โหลดไฟล์ใหม่';
    else if (['pen', 'pen_charger', 'charger'].some((key) => !['ครบ', 'ขาด', 'ชำรุด', 'ยังไม่ได้ตรวจ'].includes(row[key]))) error = 'กรุณาระบุผลตรวจอุปกรณ์ทั้ง 3 ชิ้น';
    row.audit_key = JSON.stringify([row.academic_year, row.term, row.student_id]);
    if (!error && seen.has(row.audit_key)) error = 'นักเรียนซ้ำในปีและเทอมเดียวกันภายในไฟล์';
    seen.add(row.audit_key);
    if (error) { results.push(Object.assign(result, { status: 'error', message: error })); return; }
    const old = previous[row.audit_key];
    if (old && fields.every((key) => String(old[key] || '') === row[key])) {
      results.push(Object.assign(result, { status: 'skipped', message: 'บันทึกข้อมูลชุดนี้แล้ว' })); return;
    }
    pending.push(Object.assign(row, { audit_id: Utilities.getUuid(), full_name: student.full_name || '', grade_level: student.grade_level || '', admin_id: adminId, created_at: nowText() }));
    results.push(Object.assign(result, { status: 'ready', message: old ? 'พร้อมบันทึกผลฉบับแก้ไข' : 'พร้อมบันทึก' }));
  });
  const errors = results.filter((row) => row.status === 'error').length;
  if (write && !errors && pending.length) { appendObjects('TermAudits', pending); SpreadsheetApp.flush(); }
  return { results, error_count: errors, ready_count: pending.length, saved_count: write && !errors ? pending.length : 0 };
}

function compareStudentsById(a, b) {
  return String(a.student_id || '').localeCompare(String(b.student_id || ''), 'th', {
    numeric: true,
    sensitivity: 'base',
  });
}

function listAvailableDevices() {
  return getSynchronizedInventory(10000).chromebooks
    .filter((row) => normalizeDeviceStatus(row.device_status) === STATUS.AVAILABLE)
    .map((row) => ({ device_key: row.device_key, asset_no: row.asset_no }));
}

function listAvailableDeviceReport() {
  const devices = listAvailableDevices()
    .sort((a, b) => String(a.device_key).localeCompare(String(b.device_key), 'th', { numeric: true, sensitivity: 'base' }))
    .map((row, index) => ({
      no: index + 1,
      device_key: row.device_key,
      asset_no: row.asset_no,
      device_status: STATUS.AVAILABLE,
      assign_to: '',
      note: '',
    }));

  return {
    generated_at: nowText(),
    total_available: devices.length,
    devices,
  };
}

function listDeviceTrackingReport() {
  const inventory = getSynchronizedInventory(10000);
  const students = getRows(SHEETS.STUDENTS);
  const teachers = getRows(SHEETS.TEACHERS);
  const devices = buildDeviceTrackingRows(inventory.chromebooks, inventory.transactions, students, teachers)
    .map((row, index) => Object.assign({ no: index + 1 }, row));
  const borrowed = devices.filter((row) => {
    const status = normalizeDeviceStatus(row.device_status);
    return status === STATUS.BORROWED_DEVICE || status === STATUS.BORROWING;
  });
  const available = devices.filter((row) => normalizeDeviceStatus(row.device_status) === STATUS.AVAILABLE);

  return {
    generated_at: nowText(),
    total_devices: devices.length,
    total_borrowed: borrowed.length,
    total_available: available.length,
    synced_devices: inventory.synced_devices,
    devices,
    borrowed,
    available,
  };
}

function createBorrowRequest(data) {
  const mapped = mapBorrowRequest(data);
  if (!mapped.student_id) throw new Error('กรุณาระบุเลขนักเรียน');

  const now = nowText();
  const student = findRowByValue(SHEETS.STUDENTS, 'student_id', mapped.student_id);
  const source = student ? student.row : {};
  if (!mapped.full_name && !source.full_name) throw new Error('กรุณาระบุชื่อนักเรียน');
  const row = {
    request_id: Utilities.getUuid(),
    citizen_id: mapped.citizen_id || source.citizen_id || '',
    student_id: mapped.student_id,
    full_name: mapped.full_name || source.full_name || '',
    parent_name: mapped.parent_name || '',
    grade_level: mapped.grade_level || source.grade_level || '',
    phone: mapped.phone || source.phone || '',
    house_no: mapped.house_no || source.house_no || '',
    village_no: mapped.village_no || source.village_no || '',
    subdistrict: mapped.subdistrict || source.subdistrict || '',
    district: mapped.district || source.district || '',
    province: mapped.province || source.province || '',
    address: mapped.address || source.address || buildAddress(mapped),
    request_status: STATUS.REQUEST_PENDING,
    note: mapped.note || '',
    created_at: now,
    updated_at: now,
  };

  appendObjects(SHEETS.BORROW_REQUESTS, [row]);
  return { message: 'บันทึกคำขอยืมสำเร็จ', request_id: row.request_id };
}

function listBorrowRequests(data) {
  const status = String(data.status || '').trim();
  const q = normalizeSearchText(data.query || '');
  const limit = Math.min(Number(data.limit || 200), 500);
  let rows = getRows(SHEETS.BORROW_REQUESTS)
    .slice()
    .reverse();

  if (status) rows = rows.filter((row) => String(row.request_status || '') === status);
  if (q) {
    rows = rows.filter((row) => normalizeSearchText([
      row.citizen_id,
      row.student_id,
      row.full_name,
      row.parent_name,
      row.grade_level,
      row.phone,
      row.address,
      row.request_status,
      row.note,
    ].join(' ')).indexOf(q) !== -1);
  }

  return rows.slice(0, limit);
}

function updateBorrowRequestStatus(data) {
  const requestId = required(data.request_id, 'รหัสคำขอ');
  const status = required(data.request_status || data.status, 'สถานะคำขอ');
  const allowed = [
    STATUS.REQUEST_PENDING,
    STATUS.REQUEST_APPROVED,
    STATUS.REQUEST_REJECTED,
    STATUS.REQUEST_CANCELLED,
  ];
  if (allowed.indexOf(status) === -1) throw new Error('สถานะคำขอไม่ถูกต้อง');

  const found = findRowByValue(SHEETS.BORROW_REQUESTS, 'request_id', requestId);
  if (!found) throw new Error('ไม่พบคำขอที่เลือก');

  updateRowByIndex(SHEETS.BORROW_REQUESTS, found.index, {
    request_status: status,
    note: data.note !== undefined ? data.note : found.row.note,
    updated_at: nowText(),
  });

  return { message: 'อัปเดตสถานะคำขอสำเร็จ', request_id: requestId, request_status: status };
}

function mapBorrowRequest(data) {
  const get = makeGetter(data || {});
  const houseNo = get('house_no', 'บ้านเลขที่', 'เลขที่บ้าน');
  const villageNo = get('village_no', 'หมู่', 'หมู่บ้าน');
  const subdistrict = get('subdistrict', 'ตำบล');
  const district = get('district', 'อำเภอ');
  const province = get('province', 'จังหวัด');
  const mapped = {
    citizen_id: get('citizen_id', 'เลขบัตรประชาชน', 'เลขบัตรประชาชนนักเรียน'),
    student_id: get('student_id', 'เลขนักเรียน', 'รหัสนักเรียน', 'เลขประจำตัวนักเรียน'),
    full_name: get('full_name', 'ชื่อนักเรียน', 'ชื่อ-สกุล', 'ชื่อสกุล'),
    parent_name: get('parent_name', 'ชื่อผู้ปกครอง', 'ผู้ปกครอง', 'parent'),
    grade_level: get('grade_level', 'ชั้นห้อง', 'ชั้น+ห้อง', 'ระดับชั้น+ห้อง'),
    phone: get('phone', 'เบอร์โทร', 'เบอร์โทรศัพท์'),
    house_no: houseNo,
    village_no: villageNo,
    subdistrict,
    district,
    province,
    address: get('address', 'ที่อยู่'),
    note: get('note', 'หมายเหตุ'),
  };
  if (!mapped.address) mapped.address = buildAddress(mapped);
  return mapped;
}

function buildAddress(row) {
  return [
    row.house_no ? 'บ้านเลขที่ ' + row.house_no : '',
    row.village_no ? 'หมู่ ' + row.village_no : '',
    row.subdistrict,
    row.district,
    row.province,
  ].filter(Boolean).join(' ');
}

function getSheet(sheetName) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet && HEADERS[sheetName]) {
    sheet = ss.insertSheet(sheetName);
    sheet.getRange(1, 1, 1, HEADERS[sheetName].length).setValues([HEADERS[sheetName]]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS[sheetName].length)
      .setFontWeight('bold')
      .setBackground('#dbeafe');
    sheet.autoResizeColumns(1, HEADERS[sheetName].length);
  }
  if (!sheet) throw new Error('ไม่พบชีต ' + sheetName + ' กรุณารัน setupDatabase() ก่อน');
  ensureHeaders(sheet, sheetName);
  return sheet;
}

function ensureHeaders(sheet, sheetName) {
  const expected = HEADERS[sheetName];
  if (!expected || sheet.getLastRow() === 0) return;

  const lastColumn = Math.max(sheet.getLastColumn(), 1);
  const current = sheet.getRange(1, 1, 1, lastColumn).getValues()[0];
  const missing = expected.filter((header) => current.indexOf(header) === -1);
  if (!missing.length) return;

  sheet.getRange(1, current.length + 1, 1, missing.length).setValues([missing]);
  sheet.getRange(1, 1, 1, current.length + missing.length)
    .setFontWeight('bold')
    .setBackground('#dbeafe');
}

function getRows(sheetName) {
  const sheet = getSheet(sheetName);
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  const headers = values[0];
  return values.slice(1).map((row, i) => {
    if (!row.some(cell => cell !== '')) return null;
    const obj = {};
    Object.defineProperty(obj, '__sheetRow', {value:i+2});
    headers.forEach((header, index) => {
      obj[header] = row[index] instanceof Date ? formatDate(row[index]) : row[index];
    });
    return obj;
  }).filter(Boolean);
}

function appendObjects(sheetName, objects) {
  if (!objects.length) return;
  const sheet = getSheet(sheetName);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const values = objects.map((obj) => headers.map((header) => safeCell_(obj[header])));
  sheet.getRange(sheet.getLastRow() + 1, 1, values.length, headers.length).setValues(values);
}

function rewriteObjects(sheetName, objects) {
  const sheet = getSheet(sheetName);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  if (!objects.length) return;
  const previousCount = sheet.getLastRow() - 1;
  const values = objects.map((obj) => headers.map((header) => safeCell_(obj[header])));
  while (values.length < previousCount) values.push(headers.map(() => ''));
  sheet.getRange(2, 1, values.length, headers.length).setValues(values);
}

function findRowByValue(sheetName, key, value) {
  const rows = getRows(sheetName);
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][key]) === String(value)) {
      return { row: rows[i], index: rows[i].__sheetRow };
    }
  }
  return null;
}

function updateRowByIndex(sheetName, rowIndex, patch) {
  const sheet = getSheet(sheetName);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  Object.keys(patch).forEach((key) => {
    const col = headers.indexOf(key);
    if (col >= 0) sheet.getRange(rowIndex, col + 1).setValue(safeCell_(patch[key]));
  });
}

function indexBy(rows, key) {
  return rows.reduce((acc, row) => {
    if (row[key] !== undefined && row[key] !== '') acc[String(row[key])] = row;
    return acc;
  }, {});
}

function compactObject(obj) {
  Object.keys(obj).forEach((key) => {
    if (obj[key] === undefined || obj[key] === null || obj[key] === '') delete obj[key];
  });
  return obj;
}

function required(value, label) {
  const text = String(value || '').trim();
  if (!text) throw new Error('กรุณาระบุ' + label);
  return text;
}

function nowText() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
}

function todayText() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function formatDate(date) {
  return Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function normalizeExcelDate(value) {
  if (!value) return '';
  if (value instanceof Date) return formatDate(value);
  if (typeof value === 'number') {
    const date = new Date(Math.round((value - 25569) * 86400 * 1000));
    return Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(value).trim();
}

function naturalClassSort(a, b) {
  return String(a).localeCompare(String(b), 'th', { numeric: true, sensitivity: 'base' });
}

function requireRepairAdmin(data) {
  const id = CacheService.getScriptCache().get('repair_auth:' + String(data.repair_token || ''));
  if (!id || !getRows(SHEETS.ADMINS).some((row) => String(row.admin_id) === id && String(row.is_active).toUpperCase() !== 'FALSE')) {
    throw Object.assign(new Error('กรุณาเข้าสู่ระบบใหม่'), {code:'AUTH_REQUIRED'});
  }
  return id;
}

function updateReturnedAccessories(data) {
  const adminId = requireRepairAdmin(data);
  const transactionId = required(data.transaction_id, 'รายการคืน');
  const check = {};
  ['pen', 'pen_charger', 'charger'].forEach((key) => {
    if (['ครบ', 'ขาด', 'ชำรุด', 'ยังไม่ได้ตรวจ'].indexOf(data[key]) < 0) throw new Error('กรุณาระบุสถานะอุปกรณ์');
    check[key] = data[key];
  });
  check.note = String(data.note || '').trim();
  if (check.note.length > 2000) throw new Error('หมายเหตุยาวเกิน 2000 ตัวอักษร');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const transactions = getRows(SHEETS.TRANSACTIONS);
    const tx = transactions.find((row) => String(row.transaction_id) === transactionId);
    if (!tx || String(tx.status).trim() !== STATUS.RETURNED) throw new Error('ไม่พบรายการที่คืนแล้ว');
    Object.assign(check, { inspection_id: Utilities.getUuid(), transaction_id: transactionId,
      device_key: String(tx.device_key), borrower_id: getTransactionBorrowerKey(tx).split(':').slice(1).join(':'),
      inspection_date: tx.return_date || '', created_at: nowText(), admin_id: adminId });
    const deviceTransactions = transactions.filter((row) => String(row.device_key) === check.device_key);
    // Only the latest loan cycle may change the current equipment snapshot.
    const updateSnapshot = deviceTransactions[deviceTransactions.length - 1] === tx && !deviceTransactions.some((row) => isBorrowingStatus(row.status));
    if (updateSnapshot) {
      const devices = getRows(SHEETS.CHROMEBOOKS);
      const device = devices.find((row) => String(row.device_key) === check.device_key);
      if (device) {
        device.accessory_check = JSON.stringify(check);
        rewriteObjects(SHEETS.CHROMEBOOKS, devices);
      }
    }
    appendObjects('AccessoryHistory', [check]);
    SpreadsheetApp.flush();
    return { message: updateSnapshot ? 'บันทึกผลตรวจและข้อมูลอุปกรณ์ล่าสุดแล้ว' : 'บันทึกผลตรวจของผู้ยืมเดิมแล้ว ข้อมูลเครื่องปัจจุบันไม่เปลี่ยน' };
  } finally { lock.releaseLock(); }
}

function repairHistory(data) {
  requireRepairAdmin(data);
  const key = required(data.device_key, 'รหัสเครื่อง');
  return getRows('RepairHistory').filter((row) => String(row.device_key) === key).reverse();
}

function getAccessoryEvents() {
  const audits = getRows('TermAudits').filter((row) => row.device_key && row.transaction_id).map((row) => Object.assign({}, row, {
    inspection_id: row.audit_id, borrower_id: row.student_id, inspection_date: row.checked_on, source: 'term',
  }));
  // An older inspection uploaded later must not undo a subsequent equipment receipt.
  const events = audits.concat(getRows('AccessoryHistory')).sort((a, b) => {
    const dateA = String(a.received_at || a.inspection_date || a.created_at || '').slice(0, 10);
    const dateB = String(b.received_at || b.inspection_date || b.created_at || '').slice(0, 10);
    return dateA.localeCompare(dateB) || String(a.created_at || '').localeCompare(String(b.created_at || ''));
  });
  const last = new Map();
  return events.map(event => {
    const previous = last.get(String(event.transaction_id));
    const merged = Object.assign({}, event);
    for (const key of ['pen','pen_charger','charger']) {
      if (previous && (!event[key] || event[key] === 'ยังไม่ได้ตรวจ') && ['ขาด','ชำรุด'].includes(previous[key])) merged[key] = previous[key];
    }
    last.set(String(event.transaction_id), merged);
    return merged;
  });
}

function listAccessoryDebts(data) {
  requireRepairAdmin(data);
  const latest = new Map();
  const affected = new Set();
  const keys = ['pen', 'pen_charger', 'charger'];
  getAccessoryEvents().forEach((row) => {
    const id = String(row.transaction_id || '');
    if (!id) return;
    latest.set(id, row);
    if (keys.some((key) => row[key] === 'ขาด' || row[key] === 'ชำรุด')) affected.add(id);
  });
  const transactions = indexBy(getRows(SHEETS.TRANSACTIONS), 'transaction_id');
  const students = indexBy(getRows(SHEETS.STUDENTS), 'student_id');
  const teachers = indexBy(getRows(SHEETS.TEACHERS), 'teacher_id');
  const devices = indexBy(getRows(SHEETS.CHROMEBOOKS), 'device_key');
  return Array.from(affected).map((id) => {
    const check = latest.get(id);
    const tx = transactions[id] || {};
    const borrower = formatDashboardTransaction(tx, students, teachers);
    return Object.assign({}, check, {
      full_name: borrower.full_name || '', grade_level: borrower.grade_level || '',
      asset_no: (devices[check.device_key] || {}).asset_no || '',
      pending_items: keys.filter((key) => check[key] === 'ขาด' || check[key] === 'ชำรุด'),
      can_receive: String(tx.status).trim() === STATUS.RETURNED || isBorrowingStatus(tx.status),
    });
  }).reverse();
}

function receiveAccessories(data) {
  const adminId = requireRepairAdmin(data);
  const id = required(data.transaction_id, 'รายการคืน');
  const items = data.items;
  if (!Array.isArray(items) || !items.length || new Set(items).size !== items.length || items.some((key) => ['pen', 'pen_charger', 'charger'].indexOf(key) < 0)) throw new Error('กรุณาเลือกอุปกรณ์ที่รับคืน');
  const note = String(data.note || '').trim();
  if (note.length > 2000) throw new Error('หมายเหตุยาวเกิน 2000 ตัวอักษร');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const transactions = getRows(SHEETS.TRANSACTIONS);
    const tx = transactions.find((row) => String(row.transaction_id) === id);
    if (!tx || (!isBorrowingStatus(tx.status) && String(tx.status).trim() !== STATUS.RETURNED)) throw new Error('ไม่พบรายการยืมที่รับคืนอุปกรณ์ได้');
    const previous = getAccessoryEvents().filter((row) => String(row.transaction_id) === id).pop();
    if (!previous || String(previous.inspection_id) !== String(data.inspection_id)) throw new Error('ข้อมูลเปลี่ยนแล้ว กรุณาโหลดรายการใหม่ก่อนรับคืน');
    if (items.some((key) => previous[key] !== 'ขาด' && previous[key] !== 'ชำรุด')) throw new Error('อุปกรณ์นี้ไม่มียอดค้างคืนแล้ว');
    const now = nowText();
    const check = Object.assign({}, previous, { inspection_id: Utilities.getUuid(), created_at: now, admin_id: adminId,
      received_items: items.join(','), received_at: now, receipt_note: note });
    items.forEach((key) => { check[key] = 'ครบ'; });
    const deviceTransactions = transactions.filter((row) => String(row.device_key) === String(tx.device_key));
    if (deviceTransactions[deviceTransactions.length - 1] === tx && !deviceTransactions.some((row) => isBorrowingStatus(row.status))) {
      const devices = getRows(SHEETS.CHROMEBOOKS);
      const device = devices.find((row) => String(row.device_key) === String(tx.device_key));
      if (device) { device.accessory_check = JSON.stringify(check); rewriteObjects(SHEETS.CHROMEBOOKS, devices); }
    }
    appendObjects('AccessoryHistory', [check]);
    SpreadsheetApp.flush();
    return { message: 'บันทึกรับคืนอุปกรณ์แล้ว' };
  } finally { lock.releaseLock(); }
}

function deviceRepair(data) {
  const adminId = requireRepairAdmin(data);
  const key = required(data.device_key, 'รหัสเครื่อง');
  const note = required(data.note, 'อาการเสียหรือผลการซ่อม');
  if (note.length > 2000) throw new Error('รายละเอียดต้องไม่เกิน 2000 ตัวอักษร');
  if (['start', 'complete'].indexOf(data.event) === -1) throw new Error('รายการไม่ถูกต้อง');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sheet = getSheet(SHEETS.CHROMEBOOKS);
    const values = sheet.getDataRange().getValues();
    const headers = values[0];
    const index = values.findIndex((row, i) => i > 0 && String(row[headers.indexOf('device_key')]).trim() === key);
    if (index < 0) throw new Error('ไม่พบเครื่อง');
    const repairing = normalizeDeviceStatus(values[index][headers.indexOf('device_status')]) === STATUS.REPAIR;
    if ((data.event === 'start') === repairing) throw new Error('สถานะเครื่องเปลี่ยนแล้ว กรุณาโหลดข้อมูลใหม่');
    const active = getRows(SHEETS.TRANSACTIONS).filter((row) => String(row.device_key).trim() === key && isBorrowingStatus(row.status)).pop();
    const status = data.event === 'start' ? STATUS.REPAIR : active ? STATUS.BORROWED_DEVICE : STATUS.AVAILABLE;
    updateRowByIndex(SHEETS.CHROMEBOOKS, index + 1, {
      device_status: status,
      current_student_id: active ? (getTransactionBorrowerType(active) === 'teacher' ? active.teacher_id || active.borrower_id : active.student_id || active.borrower_id) : '',
      updated_at: nowText(),
    });
    appendObjects('RepairHistory', [{ repair_id: Utilities.getUuid(), device_key: key, event: data.event === 'start' ? 'ส่งซ่อม' : 'ซ่อมเสร็จ', note, admin_id: adminId, created_at: nowText() }]);
    SpreadsheetApp.flush();
    return { device_status: status };
  } finally {
    lock.releaseLock();
  }
}

function safeCell_(value) {
  if (value == null) return '';
  return typeof value === 'string' && value.startsWith('=') ? "'" + value : value;
}

function withWriteLock_(run) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return run(); }
  finally { try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); } }
}

function passwordInput_(password) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, password, Utilities.Charset.UTF_8));
}

function hashPassword_(password) {
  const bcrypt = passwordTools_();
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid());
  return 'bcrypt:' + bcrypt.hashSync(passwordInput_(password), '$2a$10$' + bcrypt.encodeBase64(bytes,16));
}

function enablePhaseOne() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const props = PropertiesService.getScriptProperties();
  const admins = getRows(SHEETS.ADMINS);
  if (!admins.length || admins.some(a => !String(a.password || '').trim() || String(a.password).trim() === 'admin123')) {
    throw new Error('กรุณาตั้งรหัสผ่านส่วนตัวแทนรหัสเริ่มต้นในชีต Admins ก่อน แล้วรันอีกครั้ง');
  }
  if (!props.getProperty('backupFolder')) {
    const folder = DriveApp.createFolder('Chromebook Backups ' + ss.getName());
    folder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    props.setProperty('backupFolder', folder.getId());
  }
  props.setProperty('backupSheet',ss.getId());
  withWriteLock_(() => {
    getRows(SHEETS.ADMINS).forEach(a => {
      if (!String(a.password).startsWith('bcrypt:')) {
        updateRowByIndex(SHEETS.ADMINS,a.__sheetRow,{password:hashPassword_(String(a.password).trim())});
      }
    });
  });
  backupChromebooks();
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'backupChromebooks')) {
    ScriptApp.newTrigger('backupChromebooks').timeBased().everyDays(1).atHour(2).inTimezone('Asia/Bangkok').create();
  }
  console.log('https://drive.google.com/drive/folders/' + props.getProperty('backupFolder'));
}

function backupChromebooks() {
  return withWriteLock_(() => {
    const props = PropertiesService.getScriptProperties();
    const folder = DriveApp.getFolderById(props.getProperty('backupFolder'));
    if (folder.getSharingAccess() !== DriveApp.Access.PRIVATE) throw new Error('โปรดจำกัดสิทธิ์โฟลเดอร์สำรองก่อน');
    const source = DriveApp.getFileById(props.getProperty('backupSheet'));
    const copy = source.makeCopy('Chromebook ' + Utilities.formatDate(new Date(),'Asia/Bangkok','yyyy-MM-dd HHmmss'),folder);
    copy.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    props.setProperty('lastBackup',copy.getId());
  });
}

// Vendored bcryptjs 2.4.3, isolated for the Apps Script V8 runtime.
function passwordTools_() {
  const module = {exports:{}};
  const require = () => { throw new Error('No Node modules'); };
  const setTimeout = () => {};
/*
 bcrypt.js (c) 2013 Daniel Wirtz <dcode@dcode.io>
 Released under the Apache License, Version 2.0
 see: https://github.com/dcodeIO/bcrypt.js for details
*/
(function(u,r){"function"===typeof define&&define.amd?define([],r):"function"===typeof require&&"object"===typeof module&&module&&module.exports?module.exports=r():(u.dcodeIO=u.dcodeIO||{}).bcrypt=r()})(this,function(){function u(e){if("undefined"!==typeof module&&module&&module.exports)try{return require("crypto").randomBytes(e)}catch(d){}try{var c;(self.crypto||self.msCrypto).getRandomValues(c=new Uint32Array(e));return Array.prototype.slice.call(c)}catch(b){}if(!w)throw Error("Neither WebCryptoAPI nor a crypto module is available. Use bcrypt.setRandomFallback to set an alternative");
return w(e)}function r(e,d){for(var c=0,b=0,a=0,f=e.length;a<f;++a)e.charCodeAt(a)===d.charCodeAt(a)?++c:++b;return 0>c?!1:0===b}function H(e){var d=[],c=0;I.encodeUTF16toUTF8(function(){return c>=e.length?null:e.charCodeAt(c++)},function(b){d.push(b)});return d}function x(e,d){var c=0,b=[],a,f;if(0>=d||d>e.length)throw Error("Illegal len: "+d);for(;c<d;){a=e[c++]&255;b.push(s[a>>2&63]);a=(a&3)<<4;if(c>=d){b.push(s[a&63]);break}f=e[c++]&255;a|=f>>4&15;b.push(s[a&63]);a=(f&15)<<2;if(c>=d){b.push(s[a&
63]);break}f=e[c++]&255;a|=f>>6&3;b.push(s[a&63]);b.push(s[f&63])}return b.join("")}function B(e,d){var c=0,b=e.length,a=0,f=[],g,m,h;if(0>=d)throw Error("Illegal len: "+d);for(;c<b-1&&a<d;){h=e.charCodeAt(c++);g=h<q.length?q[h]:-1;h=e.charCodeAt(c++);m=h<q.length?q[h]:-1;if(-1==g||-1==m)break;h=g<<2>>>0;h|=(m&48)>>4;f.push(z(h));if(++a>=d||c>=b)break;h=e.charCodeAt(c++);g=h<q.length?q[h]:-1;if(-1==g)break;h=(m&15)<<4>>>0;h|=(g&60)>>2;f.push(z(h));if(++a>=d||c>=b)break;h=e.charCodeAt(c++);m=h<q.length?
q[h]:-1;h=(g&3)<<6>>>0;h|=m;f.push(z(h));++a}b=[];for(c=0;c<a;c++)b.push(f[c].charCodeAt(0));return b}function v(e,d,c,b){var a,f=e[d],g=e[d+1],f=f^c[0];a=b[f>>>24];a+=b[256|f>>16&255];a^=b[512|f>>8&255];a+=b[768|f&255];g=g^a^c[1];a=b[g>>>24];a+=b[256|g>>16&255];a^=b[512|g>>8&255];a+=b[768|g&255];f=f^a^c[2];a=b[f>>>24];a+=b[256|f>>16&255];a^=b[512|f>>8&255];a+=b[768|f&255];g=g^a^c[3];a=b[g>>>24];a+=b[256|g>>16&255];a^=b[512|g>>8&255];a+=b[768|g&255];f=f^a^c[4];a=b[f>>>24];a+=b[256|f>>16&255];a^=b[512|
f>>8&255];a+=b[768|f&255];g=g^a^c[5];a=b[g>>>24];a+=b[256|g>>16&255];a^=b[512|g>>8&255];a+=b[768|g&255];f=f^a^c[6];a=b[f>>>24];a+=b[256|f>>16&255];a^=b[512|f>>8&255];a+=b[768|f&255];g=g^a^c[7];a=b[g>>>24];a+=b[256|g>>16&255];a^=b[512|g>>8&255];a+=b[768|g&255];f=f^a^c[8];a=b[f>>>24];a+=b[256|f>>16&255];a^=b[512|f>>8&255];a+=b[768|f&255];g=g^a^c[9];a=b[g>>>24];a+=b[256|g>>16&255];a^=b[512|g>>8&255];a+=b[768|g&255];f=f^a^c[10];a=b[f>>>24];a+=b[256|f>>16&255];a^=b[512|f>>8&255];a+=b[768|f&255];g=g^a^
c[11];a=b[g>>>24];a+=b[256|g>>16&255];a^=b[512|g>>8&255];a+=b[768|g&255];f=f^a^c[12];a=b[f>>>24];a+=b[256|f>>16&255];a^=b[512|f>>8&255];a+=b[768|f&255];g=g^a^c[13];a=b[g>>>24];a+=b[256|g>>16&255];a^=b[512|g>>8&255];a+=b[768|g&255];f=f^a^c[14];a=b[f>>>24];a+=b[256|f>>16&255];a^=b[512|f>>8&255];a+=b[768|f&255];g=g^a^c[15];a=b[g>>>24];a+=b[256|g>>16&255];a^=b[512|g>>8&255];a+=b[768|g&255];f=f^a^c[16];e[d]=g^c[17];e[d+1]=f;return e}function t(e,d){for(var c=0,b=0;4>c;++c)b=b<<8|e[d]&255,d=(d+1)%e.length;
return{key:b,offp:d}}function C(e,d,c){for(var b=0,a=[0,0],f=d.length,g=c.length,m,h=0;h<f;h++)m=t(e,b),b=m.offp,d[h]^=m.key;for(h=0;h<f;h+=2)a=v(a,0,d,c),d[h]=a[0],d[h+1]=a[1];for(h=0;h<g;h+=2)a=v(a,0,d,c),c[h]=a[0],c[h+1]=a[1]}function J(e,d,c,b){for(var a=0,f=[0,0],g=c.length,m=b.length,h,l=0;l<g;l++)h=t(d,a),a=h.offp,c[l]^=h.key;for(l=a=0;l<g;l+=2)h=t(e,a),a=h.offp,f[0]^=h.key,h=t(e,a),a=h.offp,f[1]^=h.key,f=v(f,0,c,b),c[l]=f[0],c[l+1]=f[1];for(l=0;l<m;l+=2)h=t(e,a),a=h.offp,f[0]^=h.key,h=t(e,
a),a=h.offp,f[1]^=h.key,f=v(f,0,c,b),b[l]=f[0],b[l+1]=f[1]}function D(e,d,c,b,a){function f(){a&&a(n/c);if(n<c)for(var h=Date.now();n<c&&!(n+=1,C(e,l,k),C(d,l,k),100<Date.now()-h););else{for(n=0;64>n;n++)for(y=0;y<m>>1;y++)v(g,y<<1,l,k);h=[];for(n=0;n<m;n++)h.push((g[n]>>24&255)>>>0),h.push((g[n]>>16&255)>>>0),h.push((g[n]>>8&255)>>>0),h.push((g[n]&255)>>>0);if(b){b(null,h);return}return h}b&&p(f)}var g=E.slice(),m=g.length,h;if(4>c||31<c){h=Error("Illegal number of rounds (4-31): "+c);if(b){p(b.bind(this,
h));return}throw h;}if(16!==d.length){h=Error("Illegal salt length: "+d.length+" != 16");if(b){p(b.bind(this,h));return}throw h;}c=1<<c>>>0;var l,k,n=0,y;Int32Array?(l=new Int32Array(F),k=new Int32Array(G)):(l=F.slice(),k=G.slice());J(d,e,l,k);if("undefined"!==typeof b)f();else for(;;)if("undefined"!==typeof(h=f()))return h||[]}function A(e,d,c,b){function a(a){var b=[];b.push("$2");"a"<=f&&b.push(f);b.push("$");10>l&&b.push("0");b.push(l.toString());b.push("$");b.push(x(k,k.length));b.push(x(a,4*
E.length-1));return b.join("")}if("string"!==typeof e||"string"!==typeof d){b=Error("Invalid string / salt: Not a string");if(c){p(c.bind(this,b));return}throw b;}var f,g;if("$"!==d.charAt(0)||"2"!==d.charAt(1)){b=Error("Invalid salt version: "+d.substring(0,2));if(c){p(c.bind(this,b));return}throw b;}if("$"===d.charAt(2))f=String.fromCharCode(0),g=3;else{f=d.charAt(2);if("a"!==f&&"b"!==f&&"y"!==f||"$"!==d.charAt(3)){b=Error("Invalid salt revision: "+d.substring(2,4));if(c){p(c.bind(this,b));return}throw b;
}g=4}if("$"<d.charAt(g+2)){b=Error("Missing salt rounds");if(c){p(c.bind(this,b));return}throw b;}var m=10*parseInt(d.substring(g,g+1),10),h=parseInt(d.substring(g+1,g+2),10),l=m+h;d=d.substring(g+3,g+25);e=H(e+("a"<=f?"\x00":""));var k=B(d,16);if("undefined"==typeof c)return a(D(e,k,l));D(e,k,l,function(b,d){b?c(b,null):c(null,a(d))},b)}var k={},w=null;try{u(1)}catch(K){}w=null;k.setRandomFallback=function(e){w=e};k.genSaltSync=function(e,d){e=e||10;if("number"!==typeof e)throw Error("Illegal arguments: "+
typeof e+", "+typeof d);4>e?e=4:31<e&&(e=31);var c=[];c.push("$2a$");10>e&&c.push("0");c.push(e.toString());c.push("$");c.push(x(u(16),16));return c.join("")};k.genSalt=function(e,d,c){function b(a){p(function(){try{a(null,k.genSaltSync(e))}catch(b){a(b)}})}"function"===typeof d&&(c=d,d=void 0);"function"===typeof e&&(c=e,e=void 0);if("undefined"===typeof e)e=10;else if("number"!==typeof e)throw Error("illegal arguments: "+typeof e);if(c){if("function"!==typeof c)throw Error("Illegal callback: "+
typeof c);b(c)}else return new Promise(function(a,c){b(function(b,d){b?c(b):a(d)})})};k.hashSync=function(e,d){"undefined"===typeof d&&(d=10);"number"===typeof d&&(d=k.genSaltSync(d));if("string"!==typeof e||"string"!==typeof d)throw Error("Illegal arguments: "+typeof e+", "+typeof d);return A(e,d)};k.hash=function(e,d,c,b){function a(a){"string"===typeof e&&"number"===typeof d?k.genSalt(d,function(c,d){A(e,d,a,b)}):"string"===typeof e&&"string"===typeof d?A(e,d,a,b):p(a.bind(this,Error("Illegal arguments: "+
typeof e+", "+typeof d)))}if(c){if("function"!==typeof c)throw Error("Illegal callback: "+typeof c);a(c)}else return new Promise(function(b,c){a(function(a,d){a?c(a):b(d)})})};k.compareSync=function(e,d){if("string"!==typeof e||"string"!==typeof d)throw Error("Illegal arguments: "+typeof e+", "+typeof d);return 60!==d.length?!1:r(k.hashSync(e,d.substr(0,d.length-31)),d)};k.compare=function(e,d,c,b){function a(a){"string"!==typeof e||"string"!==typeof d?p(a.bind(this,Error("Illegal arguments: "+typeof e+
", "+typeof d))):60!==d.length?p(a.bind(this,null,!1)):k.hash(e,d.substr(0,29),function(b,c){b?a(b):a(null,r(c,d))},b)}if(c){if("function"!==typeof c)throw Error("Illegal callback: "+typeof c);a(c)}else return new Promise(function(b,c){a(function(a,d){a?c(a):b(d)})})};k.getRounds=function(e){if("string"!==typeof e)throw Error("Illegal arguments: "+typeof e);return parseInt(e.split("$")[2],10)};k.getSalt=function(e){if("string"!==typeof e)throw Error("Illegal arguments: "+typeof e);if(60!==e.length)throw Error("Illegal hash length: "+
e.length+" != 60");return e.substring(0,29)};var p="undefined"!==typeof process&&process&&"function"===typeof process.nextTick?"function"===typeof setImmediate?setImmediate:process.nextTick:setTimeout,s="./ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789".split(""),q=[-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,0,1,54,55,56,57,58,59,60,61,62,63,-1,-1,-1,-1,-1,-1,-1,2,3,4,5,6,7,8,9,10,11,12,
13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,-1,-1,-1,-1,-1,-1,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,-1,-1,-1,-1,-1],z=String.fromCharCode,I=function(){var e={MAX_CODEPOINT:1114111,encodeUTF8:function(d,c){var b=null;"number"===typeof d&&(b=d,d=function(){return null});for(;null!==b||null!==(b=d());)128>b?c(b&127):(2048>b?c(b>>6&31|192):(65536>b?c(b>>12&15|224):(c(b>>18&7|240),c(b>>12&63|128)),c(b>>6&63|128)),c(b&63|128)),b=null},decodeUTF8:function(d,c){for(var b,
a,f,e,k=function(a){a=a.slice(0,a.indexOf(null));var b=Error(a.toString());b.name="TruncatedError";b.bytes=a;throw b;};null!==(b=d());)if(0===(b&128))c(b);else if(192===(b&224))null===(a=d())&&k([b,a]),c((b&31)<<6|a&63);else if(224===(b&240))null!==(a=d())&&null!==(f=d())||k([b,a,f]),c((b&15)<<12|(a&63)<<6|f&63);else if(240===(b&248))null!==(a=d())&&null!==(f=d())&&null!==(e=d())||k([b,a,f,e]),c((b&7)<<18|(a&63)<<12|(f&63)<<6|e&63);else throw RangeError("Illegal starting byte: "+b);},UTF16toUTF8:function(d,
c){for(var b,a=null;null!==(b=null!==a?a:d());)55296<=b&&57343>=b&&null!==(a=d())&&56320<=a&&57343>=a?(c(1024*(b-55296)+a-56320+65536),a=null):c(b);null!==a&&c(a)},UTF8toUTF16:function(d,c){var b=null;"number"===typeof d&&(b=d,d=function(){return null});for(;null!==b||null!==(b=d());)65535>=b?c(b):(b-=65536,c((b>>10)+55296),c(b%1024+56320)),b=null},encodeUTF16toUTF8:function(d,c){e.UTF16toUTF8(d,function(b){e.encodeUTF8(b,c)})},decodeUTF8toUTF16:function(d,c){e.decodeUTF8(d,function(b){e.UTF8toUTF16(b,
c)})},calculateCodePoint:function(d){return 128>d?1:2048>d?2:65536>d?3:4},calculateUTF8:function(d){for(var c,b=0;null!==(c=d());)b+=e.calculateCodePoint(c);return b},calculateUTF16asUTF8:function(d){var c=0,b=0;e.UTF16toUTF8(d,function(a){++c;b+=e.calculateCodePoint(a)});return[c,b]}};return e}();Date.now=Date.now||function(){return+new Date};var F=[608135816,2242054355,320440878,57701188,2752067618,698298832,137296536,3964562569,1160258022,953160567,3193202383,887688300,3232508343,3380367581,1065670069,
3041331479,2450970073,2306472731],G=[3509652390,2564797868,805139163,3491422135,3101798381,1780907670,3128725573,4046225305,614570311,3012652279,134345442,2240740374,1667834072,1901547113,2757295779,4103290238,227898511,1921955416,1904987480,2182433518,2069144605,3260701109,2620446009,720527379,3318853667,677414384,3393288472,3101374703,2390351024,1614419982,1822297739,2954791486,3608508353,3174124327,2024746970,1432378464,3864339955,2857741204,1464375394,1676153920,1439316330,715854006,3033291828,
289532110,2706671279,2087905683,3018724369,1668267050,732546397,1947742710,3462151702,2609353502,2950085171,1814351708,2050118529,680887927,999245976,1800124847,3300911131,1713906067,1641548236,4213287313,1216130144,1575780402,4018429277,3917837745,3693486850,3949271944,596196993,3549867205,258830323,2213823033,772490370,2760122372,1774776394,2652871518,566650946,4142492826,1728879713,2882767088,1783734482,3629395816,2517608232,2874225571,1861159788,326777828,3124490320,2130389656,2716951837,967770486,
1724537150,2185432712,2364442137,1164943284,2105845187,998989502,3765401048,2244026483,1075463327,1455516326,1322494562,910128902,469688178,1117454909,936433444,3490320968,3675253459,1240580251,122909385,2157517691,634681816,4142456567,3825094682,3061402683,2540495037,79693498,3249098678,1084186820,1583128258,426386531,1761308591,1047286709,322548459,995290223,1845252383,2603652396,3431023940,2942221577,3202600964,3727903485,1712269319,422464435,3234572375,1170764815,3523960633,3117677531,1434042557,
442511882,3600875718,1076654713,1738483198,4213154764,2393238008,3677496056,1014306527,4251020053,793779912,2902807211,842905082,4246964064,1395751752,1040244610,2656851899,3396308128,445077038,3742853595,3577915638,679411651,2892444358,2354009459,1767581616,3150600392,3791627101,3102740896,284835224,4246832056,1258075500,768725851,2589189241,3069724005,3532540348,1274779536,3789419226,2764799539,1660621633,3471099624,4011903706,913787905,3497959166,737222580,2514213453,2928710040,3937242737,1804850592,
3499020752,2949064160,2386320175,2390070455,2415321851,4061277028,2290661394,2416832540,1336762016,1754252060,3520065937,3014181293,791618072,3188594551,3933548030,2332172193,3852520463,3043980520,413987798,3465142937,3030929376,4245938359,2093235073,3534596313,375366246,2157278981,2479649556,555357303,3870105701,2008414854,3344188149,4221384143,3956125452,2067696032,3594591187,2921233993,2428461,544322398,577241275,1471733935,610547355,4027169054,1432588573,1507829418,2025931657,3646575487,545086370,
48609733,2200306550,1653985193,298326376,1316178497,3007786442,2064951626,458293330,2589141269,3591329599,3164325604,727753846,2179363840,146436021,1461446943,4069977195,705550613,3059967265,3887724982,4281599278,3313849956,1404054877,2845806497,146425753,1854211946,1266315497,3048417604,3681880366,3289982499,290971E4,1235738493,2632868024,2414719590,3970600049,1771706367,1449415276,3266420449,422970021,1963543593,2690192192,3826793022,1062508698,1531092325,1804592342,2583117782,2714934279,4024971509,
1294809318,4028980673,1289560198,2221992742,1669523910,35572830,157838143,1052438473,1016535060,1802137761,1753167236,1386275462,3080475397,2857371447,1040679964,2145300060,2390574316,1461121720,2956646967,4031777805,4028374788,33600511,2920084762,1018524850,629373528,3691585981,3515945977,2091462646,2486323059,586499841,988145025,935516892,3367335476,2599673255,2839830854,265290510,3972581182,2759138881,3795373465,1005194799,847297441,406762289,1314163512,1332590856,1866599683,4127851711,750260880,
613907577,1450815602,3165620655,3734664991,3650291728,3012275730,3704569646,1427272223,778793252,1343938022,2676280711,2052605720,1946737175,3164576444,3914038668,3967478842,3682934266,1661551462,3294938066,4011595847,840292616,3712170807,616741398,312560963,711312465,1351876610,322626781,1910503582,271666773,2175563734,1594956187,70604529,3617834859,1007753275,1495573769,4069517037,2549218298,2663038764,504708206,2263041392,3941167025,2249088522,1514023603,1998579484,1312622330,694541497,2582060303,
2151582166,1382467621,776784248,2618340202,3323268794,2497899128,2784771155,503983604,4076293799,907881277,423175695,432175456,1378068232,4145222326,3954048622,3938656102,3820766613,2793130115,2977904593,26017576,3274890735,3194772133,1700274565,1756076034,4006520079,3677328699,720338349,1533947780,354530856,688349552,3973924725,1637815568,332179504,3949051286,53804574,2852348879,3044236432,1282449977,3583942155,3416972820,4006381244,1617046695,2628476075,3002303598,1686838959,431878346,2686675385,
1700445008,1080580658,1009431731,832498133,3223435511,2605976345,2271191193,2516031870,1648197032,4164389018,2548247927,300782431,375919233,238389289,3353747414,2531188641,2019080857,1475708069,455242339,2609103871,448939670,3451063019,1395535956,2413381860,1841049896,1491858159,885456874,4264095073,4001119347,1565136089,3898914787,1108368660,540939232,1173283510,2745871338,3681308437,4207628240,3343053890,4016749493,1699691293,1103962373,3625875870,2256883143,3830138730,1031889488,3479347698,1535977030,
4236805024,3251091107,2132092099,1774941330,1199868427,1452454533,157007616,2904115357,342012276,595725824,1480756522,206960106,497939518,591360097,863170706,2375253569,3596610801,1814182875,2094937945,3421402208,1082520231,3463918190,2785509508,435703966,3908032597,1641649973,2842273706,3305899714,1510255612,2148256476,2655287854,3276092548,4258621189,236887753,3681803219,274041037,1734335097,3815195456,3317970021,1899903192,1026095262,4050517792,356393447,2410691914,3873677099,3682840055,3913112168,
2491498743,4132185628,2489919796,1091903735,1979897079,3170134830,3567386728,3557303409,857797738,1136121015,1342202287,507115054,2535736646,337727348,3213592640,1301675037,2528481711,1895095763,1721773893,3216771564,62756741,2142006736,835421444,2531993523,1442658625,3659876326,2882144922,676362277,1392781812,170690266,3921047035,1759253602,3611846912,1745797284,664899054,1329594018,3901205900,3045908486,2062866102,2865634940,3543621612,3464012697,1080764994,553557557,3656615353,3996768171,991055499,
499776247,1265440854,648242737,3940784050,980351604,3713745714,1749149687,3396870395,4211799374,3640570775,1161844396,3125318951,1431517754,545492359,4268468663,3499529547,1437099964,2702547544,3433638243,2581715763,2787789398,1060185593,1593081372,2418618748,4260947970,69676912,2159744348,86519011,2512459080,3838209314,1220612927,3339683548,133810670,1090789135,1078426020,1569222167,845107691,3583754449,4072456591,1091646820,628848692,1613405280,3757631651,526609435,236106946,48312990,2942717905,
3402727701,1797494240,859738849,992217954,4005476642,2243076622,3870952857,3732016268,765654824,3490871365,2511836413,1685915746,3888969200,1414112111,2273134842,3281911079,4080962846,172450625,2569994100,980381355,4109958455,2819808352,2716589560,2568741196,3681446669,3329971472,1835478071,660984891,3704678404,4045999559,3422617507,3040415634,1762651403,1719377915,3470491036,2693910283,3642056355,3138596744,1364962596,2073328063,1983633131,926494387,3423689081,2150032023,4096667949,1749200295,3328846651,
309677260,2016342300,1779581495,3079819751,111262694,1274766160,443224088,298511866,1025883608,3806446537,1145181785,168956806,3641502830,3584813610,1689216846,3666258015,3200248200,1692713982,2646376535,4042768518,1618508792,1610833997,3523052358,4130873264,2001055236,3610705100,2202168115,4028541809,2961195399,1006657119,2006996926,3186142756,1430667929,3210227297,1314452623,4074634658,4101304120,2273951170,1399257539,3367210612,3027628629,1190975929,2062231137,2333990788,2221543033,2438960610,
1181637006,548689776,2362791313,3372408396,3104550113,3145860560,296247880,1970579870,3078560182,3769228297,1714227617,3291629107,3898220290,166772364,1251581989,493813264,448347421,195405023,2709975567,677966185,3703036547,1463355134,2715995803,1338867538,1343315457,2802222074,2684532164,233230375,2599980071,2000651841,3277868038,1638401717,4028070440,3237316320,6314154,819756386,300326615,590932579,1405279636,3267499572,3150704214,2428286686,3959192993,3461946742,1862657033,1266418056,963775037,
2089974820,2263052895,1917689273,448879540,3550394620,3981727096,150775221,3627908307,1303187396,508620638,2975983352,2726630617,1817252668,1876281319,1457606340,908771278,3720792119,3617206836,2455994898,1729034894,1080033504,976866871,3556439503,2881648439,1522871579,1555064734,1336096578,3548522304,2579274686,3574697629,3205460757,3593280638,3338716283,3079412587,564236357,2993598910,1781952180,1464380207,3163844217,3332601554,1699332808,1393555694,1183702653,3581086237,1288719814,691649499,2847557200,
2895455976,3193889540,2717570544,1781354906,1676643554,2592534050,3230253752,1126444790,2770207658,2633158820,2210423226,2615765581,2414155088,3127139286,673620729,2805611233,1269405062,4015350505,3341807571,4149409754,1057255273,2012875353,2162469141,2276492801,2601117357,993977747,3918593370,2654263191,753973209,36408145,2530585658,25011837,3520020182,2088578344,530523599,2918365339,1524020338,1518925132,3760827505,3759777254,1202760957,3985898139,3906192525,674977740,4174734889,2031300136,2019492241,
3983892565,4153806404,3822280332,352677332,2297720250,60907813,90501309,3286998549,1016092578,2535922412,2839152426,457141659,509813237,4120667899,652014361,1966332200,2975202805,55981186,2327461051,676427537,3255491064,2882294119,3433927263,1307055953,942726286,933058658,2468411793,3933900994,4215176142,1361170020,2001714738,2830558078,3274259782,1222529897,1679025792,2729314320,3714953764,1770335741,151462246,3013232138,1682292957,1483529935,471910574,1539241949,458788160,3436315007,1807016891,
3718408830,978976581,1043663428,3165965781,1927990952,4200891579,2372276910,3208408903,3533431907,1412390302,2931980059,4132332400,1947078029,3881505623,4168226417,2941484381,1077988104,1320477388,886195818,18198404,3786409E3,2509781533,112762804,3463356488,1866414978,891333506,18488651,661792760,1628790961,3885187036,3141171499,876946877,2693282273,1372485963,791857591,2686433993,3759982718,3167212022,3472953795,2716379847,445679433,3561995674,3504004811,3574258232,54117162,3331405415,2381918588,
3769707343,4154350007,1140177722,4074052095,668550556,3214352940,367459370,261225585,2610173221,4209349473,3468074219,3265815641,314222801,3066103646,3808782860,282218597,3406013506,3773591054,379116347,1285071038,846784868,2669647154,3771962079,3550491691,2305946142,453669953,1268987020,3317592352,3279303384,3744833421,2610507566,3859509063,266596637,3847019092,517658769,3462560207,3443424879,370717030,4247526661,2224018117,4143653529,4112773975,2788324899,2477274417,1456262402,2901442914,1517677493,
1846949527,2295493580,3734397586,2176403920,1280348187,1908823572,3871786941,846861322,1172426758,3287448474,3383383037,1655181056,3139813346,901632758,1897031941,2986607138,3066810236,3447102507,1393639104,373351379,950779232,625454576,3124240540,4148612726,2007998917,544563296,2244738638,2330496472,2058025392,1291430526,424198748,50039436,29584100,3605783033,2429876329,2791104160,1057563949,3255363231,3075367218,3463963227,1469046755,985887462],E=[1332899944,1700884034,1701343084,1684370003,1668446532,
1869963892];k.encodeBase64=x;k.decodeBase64=B;return k});
  return module.exports;
}
