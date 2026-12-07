/* Print Station — kisi bhi computer / mobile se, ek hi laptop (station) ke printer par print.
   Kaagaz ka poora HTML queue (print_jobs, db/45) mein jata hai; station laptop ka Print Agent use chhaapta hai.
   Har app (cutting, billing, masters, daily ledger) apne print ke aakhir mein PS.print({...}) bulati hai:
   station na ho / band ho / user "is device par" chune to purana window.print() hi chalta hai (fallback).
   db/45 na chali ho to bhi sab pehle jaisa chalta hai. */
window.PS = (function () {
  var S = { getSb:null, toast:null, stations:[], at:0, ok:false, admin:null, agedOk:false };
  var PREF_KEY = (window.APP_CONFIG && window.APP_CONFIG.key) ? window.APP_CONFIG.key('print-target') : 'qtc-print-target';
  var ONLINE_MS = 30000;

  function sb() { return S.getSb ? S.getSb() : null; }
  function say(msg, bad) { if (S.toast) S.toast(msg, bad); else console.log(msg); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; }); }
  function getPref() { try { return JSON.parse(localStorage.getItem(PREF_KEY) || 'null'); } catch (e) { return null; } }
  function setPref(v) { try { if (v) localStorage.setItem(PREF_KEY, JSON.stringify(v)); else localStorage.removeItem(PREF_KEY); } catch (e) {} }

  /* ---- css (apni, "ps-" lagi hui) ---- */
  function css() {
    if (document.getElementById('psCss')) return;
    var st = document.createElement('style'); st.id = 'psCss';
    st.textContent =
      '.ps-ov{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.45);display:none;align-items:center;justify-content:center;padding:14px}' +
      '.ps-ov.on{display:flex}' +
      '.ps-box{background:#FCFAF7;color:#2A2620;border-radius:14px;width:100%;max-width:460px;max-height:88vh;overflow:auto;padding:16px;box-shadow:0 10px 40px rgba(0,0,0,.3);font-family:"IBM Plex Sans",system-ui,sans-serif;font-size:14px}' +
      '.ps-box.wide{max-width:640px}' +
      '.ps-box h4{margin:0 0 4px;font-size:16px}.ps-sub{color:#8C8577;font-size:12.5px;margin:0 0 12px}' +
      '.ps-btn{display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:11px 12px;margin-bottom:8px;border:1px solid #D8D0BF;border-radius:10px;background:#fff;font:inherit;color:inherit;cursor:pointer}' +
      '.ps-btn:hover{background:#F5F1E6}.ps-btn[disabled]{opacity:.45;cursor:not-allowed}' +
      '.ps-btn .t{font-weight:600}.ps-btn .s{font-size:11.5px;color:#8C8577;margin-top:2px}' +
      '.ps-dot{width:9px;height:9px;border-radius:50%;background:#B8B1A0;flex:none}.ps-dot.on{background:#3E8E5A}' +
      '.ps-row{display:flex;gap:8px;align-items:center;padding:9px 0;border-bottom:1px solid #E7E1D3}' +
      '.ps-row .m{flex:1;min-width:0}.ps-row .n{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ps-row .d{font-size:11.5px;color:#8C8577}' +
      '.ps-pill{display:inline-block;padding:2px 9px;border-radius:10px;font-size:10.5px;font-weight:700;letter-spacing:.4px;background:#EFE7D8;color:#5A5346}' +
      '.ps-pill.done{background:#E1EEDD;color:#2F6B3F}.ps-pill.failed,.ps-pill.expired{background:#F4DDD6;color:#9B2C2C}.ps-pill.printing{background:#DDE8F2;color:#2F5B86}' +
      '.ps-mini{border:1px solid #D8D0BF;background:#fff;border-radius:8px;padding:5px 9px;font:inherit;font-size:12px;cursor:pointer}' +
      '.ps-mini.pri{background:#2A2620;color:#fff;border-color:#2A2620}' +
      '.ps-tabs{display:flex;gap:6px;margin:0 0 10px}.ps-tabs button{flex:1;padding:8px;border:1px solid #D8D0BF;border-radius:8px;background:#fff;font:inherit;font-weight:600;font-size:13px;cursor:pointer}' +
      '.ps-tabs button.on{background:#2A2620;color:#fff;border-color:#2A2620}' +
      '.ps-inp{width:100%;padding:9px 10px;border:1px solid #D8D0BF;border-radius:8px;font:inherit;background:#fff}' +
      '.ps-key{font-family:"IBM Plex Mono",monospace;font-size:11.5px;background:#F5F1E6;border:1px solid #E7E1D3;border-radius:8px;padding:9px;white-space:pre-wrap;word-break:break-all;user-select:all}' +
      '.ps-acts{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}' +
      '.ps-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:9100;background:#2A2620;color:#fff;border-radius:10px;padding:10px 14px;font-size:13px;display:none;gap:12px;align-items:center;max-width:92vw}' +
      '.ps-toast.on{display:flex}.ps-toast a{color:#F0C27A;font-weight:700;cursor:pointer;white-space:nowrap}' +
      '.ps-chk{display:flex;gap:8px;align-items:center;margin:10px 2px 2px;font-size:13px}';
    document.head.appendChild(st);
  }
  function overlay(id, wide) {
    css();
    var el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div'); el.id = id; el.className = 'ps-ov';
      el.innerHTML = '<div class="ps-box' + (wide ? ' wide' : '') + '"></div>';
      el.addEventListener('mousedown', function (e) { if (e.target === el) el.classList.remove('on'); });
      document.body.appendChild(el);
    }
    return el;
  }

  /* ---- stations ---- */
  function loadStations(force) {
    var c = sb();
    if (!c) return Promise.resolve([]);
    if (!force && S.at && Date.now() - S.at < 20000) return Promise.resolve(S.stations);
    return c.from('print_stations').select('id,name,active,printers,last_seen').order('name').then(function (r) {
      S.at = Date.now();
      if (r.error) { S.ok = false; S.stations = []; return []; }
      S.ok = true; S.stations = r.data || []; return S.stations;
    }).catch(function () { S.ok = false; S.stations = []; return []; });
  }
  function isOnline(st) { return !!(st.last_seen && Date.now() - new Date(st.last_seen).getTime() < ONLINE_MS); }
  function supports(st, format) {
    var p = st.printers || {};
    if (!p || !Object.keys(p).length) return true;           // agent ne abhi printer ki list nahi bheji
    return format === '80mm' ? !!p.thermal : !!p.a4;
  }

  /* ---- kaagaz ka snapshot (poora self-contained HTML) ---- */
  function frozen(container) {
    // input / textarea / select ki ABHI ki likhi hui value html mein likh do (outerHTML sirf purani attribute dikhata hai)
    var clone = container.cloneNode(true);
    var a = container.querySelectorAll('input, textarea, select'), b = clone.querySelectorAll('input, textarea, select');
    for (var i = 0; i < a.length && i < b.length; i++) {
      var x = a[i], y = b[i];
      if (x.tagName === 'TEXTAREA') y.textContent = x.value;
      else if (x.tagName === 'SELECT') { [].forEach.call(y.options, function (o, k) { if (x.options[k] && x.options[k].selected) o.setAttribute('selected', ''); else o.removeAttribute('selected'); }); }
      else if (x.type === 'checkbox' || x.type === 'radio') { if (x.checked) y.setAttribute('checked', ''); else y.removeAttribute('checked'); }
      else y.setAttribute('value', x.value);
    }
    return clone;
  }
  function snapshot(container) {
    var styles = [].map.call(document.querySelectorAll('style'), function (s) { return s.textContent; }).join('\n');
    var links = [].map.call(document.querySelectorAll('link[rel="stylesheet"]'), function (l) { return l.outerHTML; }).join('');
    var page = document.getElementById('pageRule');
    return '<!doctype html><html><head><meta charset="utf-8">' + links + '<style>' + styles + '</style>' +
      (page ? '<style id="pageRule">' + page.textContent + '</style>' : '') +
      '</head><body class="' + esc(document.body.className) + '">' + frozen(container).outerHTML + '</body></html>';
  }

  function sendTo(st, o, copies) {
    var html;
    try { html = o.html || snapshot(o.container); } catch (e) { say('Kaagaz tayyar nahi ho saka', true); return Promise.resolve(false); }
    return sb().rpc('print_job_create', {
      p_station:st.id, p_kind:o.kind || 'doc', p_title:o.title || '', p_format:o.format || 'a4', p_html:html, p_copies:copies || 1
    }).then(function (r) {
      if (r.error) { say('Station par nahi bheja ja saka: ' + (r.error.message || ''), true); return false; }
      toastQueue('"' + (o.title || 'Kaagaz') + '" ' + st.name + ' par bheja gaya' + (isOnline(st) ? '' : ' (station abhi band hai — on hote hi chhapega)'));
      return true;
    }).catch(function () { say('Internet check karein — station par nahi bheja ja saka', true); return false; });
  }
  function toastQueue(msg) {
    css();
    var t = document.getElementById('psToast');
    if (!t) { t = document.createElement('div'); t.id = 'psToast'; t.className = 'ps-toast'; document.body.appendChild(t); }
    t.innerHTML = '<span>' + esc(msg) + '</span><a id="psToastQ">Queue dekhein</a>';
    t.classList.add('on');
    document.getElementById('psToastQ').onclick = function () { t.classList.remove('on'); openQueue(); };
    clearTimeout(t._t); t._t = setTimeout(function () { t.classList.remove('on'); }, 6000);
  }

  /* ---- print ka foran faisla ---- */
  function print(o) {
    var fb = function () { try { o.fallback ? o.fallback() : window.print(); } catch (e) {} };
    var done = function () { try { if (o.after) o.after(); } catch (e) {} };
    if (!sb()) { fb(); return; }
    loadStations(false).then(function (list) {
      var act = list.filter(function (s) { return s.active; });
      if (!S.ok || !act.length) { fb(); return; }
      var pref = getPref();
      if (pref && pref.t === 'local') { fb(); return; }
      if (pref && pref.t === 'station') {
        var st = act.filter(function (s) { return s.id === pref.id; })[0];
        if (st && supports(st, o.format)) { sendTo(st, o).then(done); return; }
      }
      chooser(o, act, fb, done);
    }).catch(fb);
  }

  function chooser(o, act, fb, done) {
    var el = overlay('psChoose'), box = el.firstChild;
    var fmtTxt = o.format === '80mm' ? '80mm receipt' : 'A4';
    var h = '<h4>Kahan print karein?</h4><p class="ps-sub">' + esc(o.title || 'Kaagaz') + ' · ' + fmtTxt + '</p>' +
      '<button class="ps-btn" data-t="local"><div><div class="t">Is device ke printer par</div><div class="s">Browser ka print dialog khulega</div></div></button>';
    act.forEach(function (s) {
      var ok = supports(s, o.format), p = s.printers || {};
      var info = [p.a4 ? 'A4: ' + p.a4 : '', p.thermal ? '80mm: ' + p.thermal : ''].filter(Boolean).join(' · ');
      h += '<button class="ps-btn" data-t="st" data-id="' + esc(s.id) + '"' + (ok ? '' : ' disabled') + '><span class="ps-dot' + (isOnline(s) ? ' on' : '') + '"></span>' +
        '<div><div class="t">' + esc(s.name) + '</div><div class="s">' +
        (ok ? (isOnline(s) ? 'Online' : 'Band hai — queue mein rukega, on hote hi chhapega') : fmtTxt + ' ka printer is station par nahi') +
        (info ? ' · ' + esc(info) : '') + '</div></div></button>';
    });
    h += '<label class="ps-chk"><input type="checkbox" id="psRemember"> Is device par yaad rakhein (dobara na poochein)</label>' +
      '<div class="ps-acts"><button class="ps-mini" id="psQ">Print Queue</button><button class="ps-mini" id="psX">Cancel</button></div>';
    box.innerHTML = h;
    el.classList.add('on');
    box.querySelectorAll('.ps-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.disabled) return;
        var rem = box.querySelector('#psRemember').checked;
        el.classList.remove('on');
        if (b.getAttribute('data-t') === 'local') { if (rem) setPref({ t:'local' }); fb(); return; }
        var st = act.filter(function (s) { return s.id === b.getAttribute('data-id'); })[0];
        if (rem) setPref({ t:'station', id:st.id });
        sendTo(st, o).then(done);
      });
    });
    box.querySelector('#psX').onclick = function () { el.classList.remove('on'); done(); };
    box.querySelector('#psQ').onclick = function () { el.classList.remove('on'); done(); openQueue(); };
  }

  /* ---- Queue / Stations screen ---- */
  var qTimer = null, qTab = 'queue';
  function ago(iso) {
    if (!iso) return '';
    var s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
    if (s < 60) return s + ' sec pehle'; if (s < 3600) return Math.round(s / 60) + ' min pehle';
    if (s < 86400) return Math.round(s / 3600) + ' ghante pehle'; return Math.round(s / 86400) + ' din pehle';
  }
  var ST_TXT = { queued:'INTEZAR MEIN', printing:'CHHAP RAHA HAI', done:'HO GAYA', failed:'FAIL', cancelled:'CANCEL', expired:'EXPIRE' };

  function checkAdmin() {
    if (S.admin !== null) return Promise.resolve(S.admin);
    return sb().rpc('is_app_admin').then(function (r) { S.admin = !r.error && r.data === true; return S.admin; }, function () { S.admin = false; return false; });
  }
  function openQueue(tab) {
    if (!sb()) return;
    if (tab) qTab = tab;
    var el = overlay('psQueue', true); el.classList.add('on');
    drawQueue();
    clearInterval(qTimer);
    qTimer = setInterval(function () { if (!el.classList.contains('on')) { clearInterval(qTimer); return; } if (qTab === 'queue' || qTab === 'stations') drawQueue(true); }, 4000);
  }
  function drawQueue(silent) {
    var el = document.getElementById('psQueue'), box = el.firstChild;
    var c = sb();
    Promise.all([
      loadStations(true),
      c.from('print_jobs').select('id,station_id,kind,title,format,copies,status,error,attempts,created_at,done_at').order('created_at', { ascending:false }).limit(40),
      checkAdmin()
    ]).then(function (r) {
      var stations = r[0], jobs = r[1].data || [], admin = r[2];
      if (!S.ok) { box.innerHTML = '<h4>Print Queue</h4><p class="ps-sub">Yeh suhulat abhi database mein nahi hai (SQL 45 chalani hai).</p><div class="ps-acts"><button class="ps-mini" id="psClose">Band</button></div>'; box.querySelector('#psClose').onclick = function () { el.classList.remove('on'); }; return; }
      var byId = {}; stations.forEach(function (s) { byId[s.id] = s; });
      var h = '<h4>Print Queue</h4><p class="ps-sub">Kisi bhi device se bheje gaye print yahan dikhte hain.</p>' +
        '<div class="ps-tabs"><button data-tab="queue"' + (qTab === 'queue' ? ' class="on"' : '') + '>Queue</button><button data-tab="stations"' + (qTab === 'stations' ? ' class="on"' : '') + '>Stations</button></div>';
      if (qTab === 'queue') {
        h += jobs.length ? jobs.map(function (j) {
          var st = byId[j.station_id];
          return '<div class="ps-row"><div class="m"><div class="n">' + esc(j.title || j.kind) + '</div><div class="d">' + esc(st ? st.name : '') + ' · ' +
            (j.format === '80mm' ? '80mm' : 'A4') + ' · ' + esc(ago(j.created_at)) + (j.error ? ' · <span style="color:#9B2C2C">' + esc(j.error) + '</span>' : '') + '</div></div>' +
            '<span class="ps-pill ' + j.status + '">' + (ST_TXT[j.status] || j.status) + '</span>' +
            ((j.status === 'failed' || j.status === 'expired' || j.status === 'cancelled') ? '<button class="ps-mini" data-act="retry" data-id="' + j.id + '">Dobara</button>' : '') +
            ((j.status === 'queued' || j.status === 'failed') ? '<button class="ps-mini" data-act="cancel" data-id="' + j.id + '">Cancel</button>' : '') + '</div>';
        }).join('') : '<p class="ps-sub">Abhi koi print kaam nahi.</p>';
      } else {
        h += stations.length ? stations.map(function (s) {
          var p = s.printers || {};
          return '<div class="ps-row"><span class="ps-dot' + (isOnline(s) ? ' on' : '') + '"></span><div class="m"><div class="n">' + esc(s.name) + (s.active ? '' : ' (band)') + '</div>' +
            '<div class="d">' + (isOnline(s) ? 'Online' : s.last_seen ? 'Aakhri baar ' + esc(ago(s.last_seen)) : 'Abhi tak juda nahi') +
            (p.a4 ? ' · A4: ' + esc(p.a4) : '') + (p.thermal ? ' · 80mm: ' + esc(p.thermal) : '') + '</div></div>' +
            (admin ? '<button class="ps-mini" data-act="rotate" data-id="' + s.id + '">Nayi kunji</button><button class="ps-mini" data-act="toggle" data-id="' + s.id + '" data-on="' + (s.active ? 1 : 0) + '">' + (s.active ? 'Band karein' : 'Chalu karein') + '</button>' : '') + '</div>';
        }).join('') : '<p class="ps-sub">Koi station nahi.' + (admin ? '' : ' Admin se station banwayein.') + '</p>';
        if (admin) h += '<div style="margin-top:12px"><button class="ps-mini pri" data-act="new">+ Naya station</button> ' +
          '<span class="ps-sub" style="margin-left:8px">Purane queued kaam kitni der baad expire hon (min, 0 = kabhi nahi):</span> <input class="ps-inp" id="psAge" type="number" min="0" style="width:90px;display:inline-block;margin-left:4px"> <button class="ps-mini" data-act="age">Save</button></div>';
        h += '<div style="margin-top:12px;font-size:12px;color:#8C8577">Is device ka intikhab: ' + (function () { var pf = getPref(); return !pf ? 'Har baar poochein' : pf.t === 'local' ? 'Hamesha is device par' : 'Hamesha station par'; })() + ' <button class="ps-mini" data-act="resetpref">Reset</button></div>';
      }
      h += '<div class="ps-acts"><button class="ps-mini" id="psClose">Band</button></div>';
      var keepAge = document.getElementById('psAge') && document.getElementById('psAge').value;
      box.innerHTML = h;
      box.querySelector('#psClose').onclick = function () { el.classList.remove('on'); clearInterval(qTimer); };
      box.querySelectorAll('.ps-tabs button').forEach(function (b) { b.onclick = function () { qTab = b.getAttribute('data-tab'); drawQueue(); }; });
      box.querySelectorAll('[data-act]').forEach(function (b) { b.onclick = function () { act(b); }; });
      if (qTab === 'stations' && admin) {
        var inp = box.querySelector('#psAge');
        if (inp) {
          if (keepAge) inp.value = keepAge;
          else c.from('app_settings').select('print_queue_max_age_min').eq('id', 1).maybeSingle().then(function (x) {
            if (x.error || !x.data) { inp.disabled = true; inp.title = 'SQL 45 chalani hai'; return; } inp.value = x.data.print_queue_max_age_min; });
        }
      }
    }).catch(function () {});
  }
  function act(b) {
    var a = b.getAttribute('data-act'), id = b.getAttribute('data-id'), c = sb();
    function done(r, okMsg) { if (r && r.error) say(r.error.message || 'Nahi ho saka', true); else if (okMsg) say(okMsg); drawQueue(); }
    if (a === 'retry') c.rpc('print_job_retry', { p_job:id }).then(function (r) { done(r, 'Dobara queue mein daal diya'); });
    else if (a === 'cancel') c.rpc('print_job_cancel', { p_job:id }).then(function (r) { done(r, 'Cancel kar diya'); });
    else if (a === 'resetpref') { setPref(null); drawQueue(); }
    else if (a === 'toggle') {
      var s = S.stations.filter(function (x) { return x.id === id; })[0]; if (!s) return;
      c.rpc('print_station_update', { p_id:id, p_name:s.name, p_active:b.getAttribute('data-on') !== '1' }).then(function (r) { S.at = 0; done(r); });
    }
    else if (a === 'age') {
      var v = Math.max(0, Math.round(Number(document.getElementById('psAge').value) || 0));
      c.from('app_settings').update({ print_queue_max_age_min:v }).eq('id', 1).select('id').then(function (r) {
        if (r.error || !r.data || !r.data.length) say('Save nahi hua', true); else say('Save ho gaya'); });
    }
    else if (a === 'new') {
      var nm = window.prompt('Station ka naam (jaise Office, Godown):'); if (!nm) return;
      c.rpc('print_station_create', { p_name:nm }).then(function (r) { S.at = 0; if (r.error) { say(r.error.message || 'Nahi ban saka', true); return; } showKey(r.data, nm); });
    }
    else if (a === 'rotate') {
      if (!window.confirm('Nayi kunji banane par purani kunji wala agent band ho jayega aur use nayi kunji config mein dalni hogi. Jari rakhein?')) return;
      c.rpc('print_station_rotate', { p_id:id }).then(function (r) { if (r.error) { say(r.error.message || 'Nahi ho saka', true); return; } showKey({ id:id, secret:r.data.secret, name:(S.stations.filter(function (x) { return x.id === id; })[0] || {}).name }); });
    }
  }
  function showKey(d, name) {
    var cfg = {};
    try { cfg = JSON.parse(localStorage.getItem(window.APP_CONFIG.key('cfg')) || '{}'); } catch (e) {}
    var json = JSON.stringify({ supabaseUrl:cfg.url || '', anonKey:cfg.key || '', stationId:d.id, stationSecret:d.secret,
                                a4Printer:'', thermalPrinter:'', pollSeconds:3 }, null, 2);
    var el = overlay('psKey'), box = el.firstChild;
    box.innerHTML = '<h4>Station "' + esc(d.name || name || '') + '" tayyar</h4>' +
      '<p class="ps-sub">Ye kunji <b>sirf ab</b> dikhti hai. Is poore text ko station laptop par <b>config.json</b> mein save karein (print-agent folder mein), aur a4Printer / thermalPrinter mein us laptop ke printer ke naam likhein.</p>' +
      '<div class="ps-key" id="psKeyTxt">' + esc(json) + '</div>' +
      '<div class="ps-acts"><button class="ps-mini pri" id="psCopy">Copy</button><button class="ps-mini" id="psKClose">Band</button></div>';
    el.classList.add('on');
    box.querySelector('#psCopy').onclick = function () {
      try { navigator.clipboard.writeText(json).then(function () { say('Copy ho gaya'); }, function () { say('Copy nahi hua — text chun kar copy karein', true); }); }
      catch (e) { say('Copy nahi hua — text chun kar copy karein', true); }
    };
    box.querySelector('#psKClose').onclick = function () { el.classList.remove('on'); drawQueue(); };
  }

  return {
    attach:function (o) { S.getSb = o.getSb; S.toast = o.toast; },
    print:print, openQueue:openQueue, snapshot:snapshot,
    refresh:function () { S.at = 0; return loadStations(true); }
  };
})();
