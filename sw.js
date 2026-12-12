self.addEventListener('fetch', event => {
  if (event.request.mode !== 'navigate' || event.request.method !== 'GET') return;
  event.respondWith(fetch(event.request).catch(() => new Response(
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="font:18px system-ui;padding:24px"><h2>ไม่มีการเชื่อมต่อ</h2>เชื่อมต่ออินเทอร์เน็ตเพื่อดูข้อมูล Chromebook ล่าสุด<p><a href="./">ลองอีกครั้ง</a></p>',
    {headers:{'Content-Type':'text/html; charset=utf-8'}}
  )));
});
