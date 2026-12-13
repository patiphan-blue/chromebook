function initPortal() {
  const $ = id => document.getElementById(id);
  const icon = name => '<svg class="pc-icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  const labels = {all:'เครื่องทั้งหมด',loan:'ถูกยืม',free:'ว่าง',repair:'ส่งซ่อม',unknown:'ไม่ระบุ'};
  const grades = ['ม.1','ม.2','ม.3','ม.4','ม.5','ม.6','ครู'];
  const form = $('lookupForm'), input = form.elements.query;
  if (matchMedia('(max-width:570px)').matches) input.placeholder = 'เลขทรัพย์สิน / รหัสเครื่อง';
  const size = 8;
  let rows = [], grade = '', status = 'all', page = 0, selected, loaded = false, serial = 0;
  const badge = s => '<span class="pc-badge '+s+'">'+labels[s]+'</span>';
  $('signIn').onclick = openLoginModal;
  $('myLoans').onclick = () => $('personalDialog').showModal();
  $('loginModal').onclose = () => $('password').value = '';
  document.querySelectorAll('#portal [data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());

  function detail(row, message) {
    $('pcDetail').innerHTML = '<div class="pc-bar">'+icon('monitor')+'<h2>รายละเอียดเครื่อง</h2></div>' +
      (row ? '<div class="pc-number"><div><small>เลขทรัพย์สิน</small><strong>'+escapeHtml(row.no || 'ไม่ระบุ')+'</strong></div>'+badge(row.status)+'</div>' +
      '<div class="pc-bar pc-info"><small>ระดับชั้นผู้ยืม</small><b>'+escapeHtml(row.grade || '–')+'</b></div>'
      : '<p class="pc-empty">'+escapeHtml(message || 'ไม่พบเครื่องตามเงื่อนไข')+'</p>');
  }
  function render() {
    const q = input.value.trim();
    const filtered = rows.filter(r => (!grade || r.grade === grade) && (status === 'all' || r.status === status) && r.no.includes(q));
    const start = page*size, shown = filtered.slice(start,start+size);
    if (!shown.includes(selected)) selected = shown[0];
    $('pcTotals').innerHTML = ['all','loan','free','repair'].map((s,i) =>
      '<button class="'+s+'" data-status="'+s+'" aria-pressed="'+(status===s)+'">'+icon(['laptop','users','circle-check','wrench'][i])+
      '<span>'+labels[s]+'<strong>'+(loaded ? rows.filter(r => s==='all'||r.status===s).length : '…')+'</strong></span></button>').join('');
    $('pcGrades').innerHTML = ['',...grades].map(g => '<button data-grade="'+g+'" aria-pressed="'+(g===grade)+'">'+(g||'ทั้งหมด')+'</button>').join('');
    const counts = grades.map(g => rows.filter(r => r.grade===g).length);
    $('pcChart').innerHTML = grades.map((g,i) => '<button data-grade="'+g+'" aria-pressed="'+(grade===g)+'"><span>'+g+'</span><i><em style="width:'+counts[i]*100/Math.max(1,...counts)+'%"></em></i><b>'+(loaded?counts[i]:'…')+'</b></button>').join('');
    $('pcCount').textContent = loaded ? filtered.length+' เครื่อง' : '';
    $('pcList').innerHTML = '<div class="pc-row pc-head"><span>เลขทรัพย์สิน</span><span>ระดับชั้น</span><span>สถานะ</span></div>' +
      shown.map((r,i) => '<button class="pc-row" data-index="'+i+'" aria-pressed="'+(selected===r)+'"><b>'+escapeHtml(r.no||'–')+'</b><span>'+escapeHtml(r.grade||'–')+'</span>'+badge(r.status)+icon('chevron-right')+'</button>').join('') +
      (shown.length ? '' : '<p class="pc-empty">'+(!loaded ? $('pcTime').textContent : /\D/.test(q) ? 'กดค้นหาเพื่อตรวจรหัสเครื่องเต็ม' : 'ไม่พบเครื่องตามเงื่อนไข')+'</p>');
    $('pcPage').textContent = filtered.length ? (start+1)+'–'+(start+shown.length)+' จาก '+filtered.length : '';
    $('pcPrev').disabled = !page;
    $('pcNext').disabled = start+size >= filtered.length;
    detail(selected, loaded ? '' : $('pcTime').textContent);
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
      selected = rows.filter(r => (!grade||r.grade===grade) && (status==='all'||r.status===status) && r.no.includes(input.value.trim()))[page*size+n];
      detail(selected); reveal();
    }
  });
  $('pcPrev').onclick = () => {serial++;page--;render();};
  $('pcNext').onclick = () => {serial++;page++;render();};
  input.oninput = () => { grade='';status='all';resetPage(); };
  form.onsubmit = async e => {
    e.preventDefault();
    const query = input.value.trim();
    if (!query) { resetPage(); return; }
    if (rows.some(r=>r.no===query)) {
      input.oninput();
      if (rows.filter(r=>r.no===query).length === 1) reveal();
      return;
    }
    const token = ++serial;
    detail(null,'กำลังตรวจสอบ...');
    try {
      const result = await api('lookupLoan',{query,resolveAsset:true});
      if (token !== serial) return;
      if (result.no) {
        input.value = result.no;
        input.oninput();
        reveal();
        return;
      }
      const state = {ถูกยืม:'loan',กำลังยืม:'loan',ว่าง:'free',ส่งซ่อม:'repair'}[result.status] || 'unknown';
      detail({no:query,status:state});
    } catch(err) { if (token===serial) detail(null,err.message); }
    if (token===serial) reveal();
  };
  async function load() {
    $('pcRefresh').disabled = true;
    $('pcTime').textContent = 'กำลังโหลดข้อมูล...';
    if (!loaded) render();
    try {
      const report = await api('publicInventory');
      rows = report.rows.sort((a,b)=>Number(a.no||Infinity)-Number(b.no||Infinity));
      loaded = true;
      $('pcTime').textContent = 'อัปเดต '+report.time.slice(11,16)+' น.';
    } catch (error) {
      $('pcTime').textContent = loaded ? 'ข้อมูลเดิม · รีเฟรชไม่สำเร็จ' : 'โหลดไม่สำเร็จ กรุณารีเฟรช';
    } finally {
      $('pcRefresh').disabled = false;
      resetPage();
    }
  }
  $('pcRefresh').onclick = load;
  load();
}
