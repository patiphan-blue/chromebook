const phoneNav = document.getElementById('phoneNav');
const installButton = document.getElementById('installApp');
let installRequest;
if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) installButton.hidden = true;
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installRequest = event;
});
window.addEventListener('appinstalled', () => { installButton.hidden = true; });
installButton.onclick = async () => {
  if (!installRequest) return document.getElementById('installHelp').showModal();
  const request = installRequest;
  installRequest = null;
  try { await request.prompt(); }
  catch { document.getElementById('installHelp').showModal(); }
};
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(console.warn);
}
const offlineNotice = document.createElement('p');
offlineNotice.id = 'offlineNotice';
offlineNotice.role = 'status';
offlineNotice.textContent = 'ออฟไลน์ · เชื่อมต่ออินเทอร์เน็ตก่อนบันทึก';
document.body.append(offlineNotice);
function updateConnection() { offlineNotice.hidden = navigator.onLine; }
window.addEventListener('online', updateConnection);
window.addEventListener('offline', updateConnection);
updateConnection();

const shortcuts = [...phoneNav.querySelectorAll('[data-scroll-target]')];
function updatePhoneNav() {
  if (!phoneNav.offsetHeight) return;
  const sections = shortcuts.map(button => document.getElementById(button.dataset.scrollTarget));
  const current = sections.filter(section => section.offsetHeight && section.getBoundingClientRect().top <= innerHeight * .32)
    .sort((a,b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top)[0] || sections[0];
  const history = !!document.querySelector('[data-table="history"].active');
  shortcuts.forEach(button => {
    const active = button.dataset.scrollTarget === current.id && (current.id !== 'tableSection' || button.hasAttribute('data-history') === history);
    button.setAttribute('aria-current', active ? 'location' : 'false');
  });
}
window.addEventListener('scroll', updatePhoneNav, { passive:true });
updatePhoneNav();

// Keep the same controls and event handlers when tables turn into mobile cards.
document.querySelectorAll('#adminPanel tbody').forEach(body => {
  const table = body.closest('table');
  const heads = [...table.querySelectorAll('thead th')];
  if (!heads.length) return;
  table.classList.add('phone-table');
  function labelRow(row) {
    if (!row.cells) return;
    [...row.cells].forEach((cell,i) => {
      if (cell.colSpan === 1) cell.dataset.field = heads[i]?.textContent.trim() || 'เลือก';
    });
  }
  [...body.rows].forEach(labelRow);
  new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(labelRow)))
    .observe(body,{childList:true});
});
