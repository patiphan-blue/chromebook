let registerView;
function showBorrowerRegister() {
  if (!state.admin) return;
  if (!registerView) initPortal();
  document.body.classList.add('show-register');
  registerView.load();
  window.scrollTo(0,0);
}

function initPortal() {
  const $ = id => document.getElementById(id);
  const icon = name => '<svg class="pc-icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  const labels = {all:'เครื่องทั้งหมด',loan:'ถูกยืม',free:'ว่าง',repair:'ส่งซ่อม',unknown:'ไม่ระบุ'};
  const grades = ['ม.1','ม.2','ม.3','ม.4','ม.5','ม.6','ครู'];
  const form = $('lookupForm'), input = form.elements.query;
  if (matchMedia('(max-width:570px)').matches) input.placeholder = 'เลขทรัพย์สิน / รหัสเครื่อง';
  const size = 8;
  let rows = [], shown = [], grade = '', status = 'all', page = 0, selected, loaded = false, serial = 0, generation = 0;
  const badge = s => '<span class="pc-badge '+s+'">'+labels[s]+'</span>';
  $('signIn').onclick = openLoginModal;
  $('registerLogout').onclick = logout;
  let toolsInitialized = false;
  $('manageLoans').onclick = () => {
    document.body.classList.remove('show-register');
    if (!toolsInitialized) {
      toolsInitialized = true;
      showAdminPage('assign');
      hydrateDashboardFromCache();
    }
    window.scrollTo(0,0);
  };
  $('myLoans').onclick = () => $('personalDialog').showModal();
  $('loginModal').onclose = () => $('password').value = '';
  document.querySelectorAll('#portal [data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());

  function loanDetails(row) {
    if (!row.key) return '';
    const fields = [
      ['ซีเรียลนัมเบอร์ / รหัสเครื่อง',row.key],
      ...(row.asset ? [['เลขทรัพย์สินเต็ม',row.asset]] : []),
      [row.active ? 'วันที่ยืม' : 'วันที่ยืมล่าสุด',row.start || '–'],
      ['วันที่คืน',row.active ? 'ยังไม่คืน' : row.end || '–']
    ];
    if (row.active && row.end) fields.push(['คืนครั้งก่อน',row.end]);
    return '<dl class="pc-dates">'+fields.map(([label,value]) =>
      '<div><dt>'+label+'</dt><dd>'+escapeHtml(String(value))+'</dd></div>').join('')+'</dl>';
  }
  function detail(row, message) {
    $('pcDetail').innerHTML = '<div class="pc-bar">'+icon('monitor')+'<h2>รายละเอียดเครื่อง</h2></div>' +
      (row ? '<div class="pc-number"><div><small>เลขทรัพย์สิน</small><strong>'+escapeHtml(row.no || 'ไม่ระบุ')+'</strong></div>'+badge(row.status)+'</div>' +
      '<div class="pc-bar pc-info"><small>ระดับชั้นผู้ยืม</small><b>'+escapeHtml(row.room || row.grade || '–')+'</b></div>' +
      (row.name ? '<div class="pc-holder"><small>ผู้ยืมปัจจุบัน</small><b>'+escapeHtml(row.name)+'</b>'+(row.id ? ' · '+escapeHtml(String(row.id)) : '')+'</div>' : '') + loanDetails(row)
      : '<p class="pc-empty">'+escapeHtml(message || 'ไม่พบเครื่องตามเงื่อนไข')+'</p>');
  }
  function render(keepDetail = false) {
    const q = input.value.trim();
    const filtered = rows.filter(r => (!grade || r.grade === grade) && (status === 'all' || r.status === status) &&
      [r.no,r.name,r.id,r.key].some(value => value != null && normalizeSearch(value).includes(normalizeSearch(q))));
    const start = page*size;
    shown = filtered.slice(start,start+size);
    if (!shown.includes(selected)) selected = shown[0];
    $('pcTotals').innerHTML = ['all','loan','free','repair'].map((s,i) =>
      '<button class="'+s+'" data-status="'+s+'" aria-pressed="'+(status===s)+'">'+icon(['laptop','users','circle-check','wrench'][i])+
      '<span>'+labels[s]+'<strong>'+(loaded ? rows.filter(r => s==='all'||r.status===s).length : '…')+'</strong></span></button>').join('');
    $('pcGrades').innerHTML = ['',...grades].map(g => '<button data-grade="'+g+'" aria-pressed="'+(g===grade)+'">'+(g||'ทั้งหมด')+'</button>').join('');
    const counts = grades.map(g => rows.filter(r => r.grade===g).length);
    $('pcChart').innerHTML = grades.map((g,i) => '<button data-grade="'+g+'" aria-pressed="'+(grade===g)+'"><span>'+g+'</span><i><em style="width:'+counts[i]*100/Math.max(1,...counts)+'%"></em></i><b>'+(loaded?counts[i]:'…')+'</b></button>').join('');
    $('pcCount').textContent = loaded ? filtered.length+' เครื่อง' : '';
    const privateView = document.body.classList.contains('show-register');
    $('pcList').innerHTML = '<div class="pc-row pc-head"><span>เลขทรัพย์สิน</span>'+(privateView ? '<span class="pc-name">ชื่อผู้ยืม</span>' : '')+'<span>ระดับชั้น</span><span>สถานะ</span></div>' +
      shown.map((r,i) => '<button class="pc-row" data-index="'+i+'" aria-pressed="'+(selected===r)+'"><b>'+escapeHtml(r.no||'–')+'</b>' +
        (privateView ? '<span class="pc-name">'+escapeHtml(r.name||'–')+'</span>' : '')+
        '<span>'+escapeHtml(r.room||r.grade||'–')+'</span>'+badge(r.status)+icon('chevron-right')+'</button>').join('') +
      (shown.length ? '' : '<p class="pc-empty">'+(!loaded ? $('pcTime').textContent : !privateView && /\D/.test(q) ? 'กดค้นหาเพื่อตรวจรหัสเครื่องเต็ม' : 'ไม่พบเครื่องตามเงื่อนไข')+'</p>');
    $('pcPage').textContent = filtered.length ? (start+1)+'–'+(start+shown.length)+' จาก '+filtered.length : '';
    $('pcPrev').disabled = !page;
    $('pcNext').disabled = start+size >= filtered.length;
    if (!keepDetail) detail(selected, loaded ? '' : $('pcTime').textContent);
    const waiting = !loaded && $('pcRefresh').disabled;
    $('portal').setAttribute('aria-busy', String(waiting));
    if (waiting) {
      const line = '<i class="pc-skeleton"></i>';
      $('pcList').querySelector('.pc-empty').outerHTML = ('<div class="pc-placeholder">'+line.repeat(3)+'</div>').repeat(size);
      $('pcDetail').querySelector('.pc-empty').outerHTML = '<div class="pc-preview">'+line.repeat(3)+'</div>';
    }
  }
  function resetPage() { serial++; page=0; selected=null; render(); }
  function reveal() {
    if (matchMedia('(max-width:840px)').matches) $('pcDetail').scrollIntoView({block:'center'});
  }
  $('portal').addEventListener('click',e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.status) {
      status = b.dataset.status; grade=''; input.value=''; resetPage();
    } else if (b.dataset.grade !== undefined) {
      grade = b.dataset.grade; status='all'; input.value=''; resetPage();
      if (b.closest('#pcChart')) form.scrollIntoView({block:'center'});
    } else if (b.dataset.index !== undefined) {
      serial++;
      $('pcList').querySelectorAll('button').forEach(row => row.setAttribute('aria-pressed',row===b));
      const n = Number(b.dataset.index);
      selected = shown[n];
      if (!state.admin && selected.no) {
        lookupDevice(String(selected.no), true);
        return;
      }
      detail(selected); reveal();
    }
  });
  $('pcPrev').onclick = () => {serial++;page--;render();};
  $('pcNext').onclick = () => {serial++;page++;render();};
  input.oninput = () => { grade='';status='all';resetPage(); };
  form.onsubmit = e => {
    e.preventDefault();
    const query = input.value.trim();
    if (state.admin || !query) { resetPage(); reveal(); return; }
    return lookupDevice(query, false);
  };
  // Only retain explicit lookups, in this page's memory, until refresh or expiry.
  const recentDevices = new Map();
  async function lookupDevice(query, fromList) {
    const token = ++serial;
    let entry = recentDevices.get(query);
    if (!entry) {
      entry = { request: api('lookupLoan',{query,details:true}) };
      recentDevices.set(query, entry);
      setTimeout(() => {
        if (recentDevices.get(query) === entry) recentDevices.delete(query);
      }, 60000);
    }
    if (!entry.result) {
      if (fromList) {
        detail(selected);
        $('pcDetail').insertAdjacentHTML('beforeend',
          '<div class="pc-preview" role="status" aria-label="กำลังโหลดรายละเอียด">' +
          '<i class="pc-skeleton"></i>'.repeat(3) + '</div>');
      } else detail(null,'กำลังตรวจสอบ...');
      reveal();
    }
    try {
      const result = entry.result || await entry.request;
      if (!result.key || !Object.hasOwn(labels,result.status)) throw Error('ไม่พบรายละเอียดเครื่อง');
      entry.result = result;
      if (token !== serial || state.admin) return;
      if (!fromList && result.no) {
        input.value = result.no;
        grade = ''; status = 'all'; page = 0; selected = null;
        render();
      }
      detail(result);
    } catch(err) {
      if (recentDevices.get(query) === entry) recentDevices.delete(query);
      if (token===serial) detail(null,err.message);
    }
    if (token===serial) reveal();
  }
  async function load() {
    recentDevices.clear();
    const version = ++generation;
    const initialSerial = ++serial;
    const admin = !!state.admin;
    $('pcRefresh').disabled = true;
    $('pcTime').textContent = 'กำลังโหลดข้อมูล...';
    if (!admin && !loaded) {
      try {
        const previous = JSON.parse(localStorage.getItem('pc-public-v1'));
        if (previous && Date.now()-previous.saved < 600000 && Array.isArray(previous.rows)) {
          rows = previous.rows;
          loaded = true;
          render();
          $('pcTime').textContent = 'ข้อมูลเดิม · กำลังอัปเดต';
        }
      } catch { /* Storage is optional. */ }
    }
    if (!loaded) render();
    try {
      const report = state.admin ? await privateInventory() : await api('publicInventory');
      if (version !== generation) return;
      rows = report.rows.sort((a,b)=>Number(a.no||Infinity)-Number(b.no||Infinity));
      if (!admin) {
        try {
          localStorage.setItem('pc-public-v1',JSON.stringify({saved:Date.now(),rows:rows.map(({no,grade,status})=>({no,grade,status}))}));
        } catch { /* Storage is optional. */ }
      }
      loaded = true;
      $('pcTime').textContent = 'อัปเดต '+report.time.slice(-8,-3)+' น.';
    } catch (error) {
      if (version !== generation) return;
      $('pcTime').textContent = loaded ? 'ข้อมูลเดิม · รีเฟรชไม่สำเร็จ' : 'โหลดไม่สำเร็จ กรุณารีเฟรช';
    } finally {
      if (version === generation) {
        $('pcRefresh').disabled = false;
        if (!admin && serial !== initialSerial) {
          const no = selected?.no;
          selected = no ? rows.find(r => r.no === no) : null;
          render(true);
        } else resetPage();
      }
    }
  }
  $('pcRefresh').onclick = load;
  async function privateInventory() {
    const tables = await fetchRegisterTables();
    const lastReturn = new Map();
    // The server sends returns newest transaction first.
    for (const t of tables.returned || []) {
      const key = String(t.device_key).trim();
      if (!lastReturn.has(key) || String(t.return_date) > String(lastReturn.get(key).return_date)) lastReturn.set(key,t);
    }
    const current = new Map([...(tables.students || []), ...(tables.teachers || [])].map(t=>[String(t.device_key).trim(),t]));
    const rows = tables.devices.map(d => {
      const asset = String(d.asset_no || '');
      const room = String(d.grade_level || '');
      const key = String(d.device_key || '').trim();
      const loan = current.get(key), previous = lastReturn.get(key);
      return {
        asset, active: !!loan || !!d.borrow_date,
        start: loan ? loan.borrow_date : d.borrow_date || previous?.borrow_date,
        end: previous?.return_date,
        no: asset.match(/(\d+)-?\/\d{4}$/)?.[1] || asset,
        grade:room.split('/')[0], room, key:d.device_key, name:d.full_name, id:d.borrower_id,
        status:({ถูกยืม:'loan',กำลังยืม:'loan',ว่าง:'free',ส่งซ่อม:'repair'})[d.device_status] || 'unknown'
      };
    });
    input.placeholder = 'เลขทรัพย์สิน / ชื่อผู้ยืม / รหัส';
    return {rows,time:new Date().toLocaleTimeString('en-GB',{timeZone:'Asia/Bangkok'})};
  }
  registerView = {load() {
    grade = '';
    status = 'all';
    input.value = '';
    rows = [];
    loaded = false;
    resetPage();
    return load();
  }};
  if (!state.admin) load();
}
