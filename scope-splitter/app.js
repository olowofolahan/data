(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var state = { items: [], unassigned: [] };

  // ---------- rules ----------
  var DIVS = {};
  var KEYWORDS = []; // {re, word, div}
  window.SCOPE_RULES.forEach(function (r) {
    DIVS[r.div] = r.trade;
    r.words.forEach(function (w) {
      var esc = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "[\\s-]+");
      KEYWORDS.push({ re: new RegExp("(^|[^a-z0-9])" + esc + "(?=$|[^a-z0-9])", "i"), word: w, div: r.div });
    });
  });
  KEYWORDS.sort(function (a, b) { return b.word.length - a.word.length; });

  function classify(text) {
    for (var i = 0; i < KEYWORDS.length; i++) {
      if (KEYWORDS[i].re.test(text)) return { div: KEYWORDS[i].div, by: 'keyword "' + KEYWORDS[i].word + '"' };
    }
    return null;
  }

  // Fallback: use the sheet discipline only if EVERY sheet the line is on maps
  // to the same division. A note repeated on A-, S- and E- sheets is general.
  function sheetDiv(sheet) {
    var m = /^([A-Z]{1,2})-?\d/.exec(sheet || "");
    if (!m) return null;
    return window.SHEET_PREFIX_RULES[m[1]] || (m[1].length === 1 ? null : window.SHEET_PREFIX_RULES[m[1][0]]) || null;
  }
  function classifyBySheets(sheets) {
    var div = sheetDiv(sheets[0]);
    for (var i = 1; i < sheets.length && div; i++) if (sheetDiv(sheets[i]) !== div) div = null;
    return div ? { div: div, by: "by sheet " + sheets.join(", ") } : null;
  }

  // ---------- text extraction ----------
  var SKIP = /^(project|sheet title|sheet no|sheet number|scale|date|drawn|checked|approved|job no|project no|rev|revision|issued|seal|title)\b[\s.:#]*/i;
  var HEADINGS = /^(general notes|notes|keynotes|key notes|legend|abbreviations|symbols|schedule|sheet notes)$/i;
  var SHEET_RE = /\b(FP|FA|[A-Z])-?\d{1,3}(?:\.\d{1,2})?\b/;

  function pageLines(content) {
    var rows = [];
    content.items.forEach(function (it) {
      if (!it.str || !it.str.trim()) return;
      var x = it.transform[4], y = it.transform[5], h = Math.abs(it.transform[3]) || 10;
      var row = null;
      for (var i = 0; i < rows.length; i++) if (Math.abs(rows[i].y - y) < h * 0.4) { row = rows[i]; break; }
      if (!row) { row = { y: y, parts: [] }; rows.push(row); }
      row.parts.push({ x: x, w: it.width || 0, h: h, s: it.str });
    });
    rows.sort(function (a, b) { return b.y - a.y; });
    var lines = [];
    rows.forEach(function (row) {
      row.parts.sort(function (a, b) { return a.x - b.x; });
      var cur = null;
      row.parts.forEach(function (p) {
        // a wide horizontal gap means a separate column (e.g. title block)
        if (cur && p.x - cur.end > p.h * 4) { lines.push(cur.s); cur = null; }
        if (!cur) cur = { s: p.s, end: p.x + p.w };
        else { cur.s += (p.x - cur.end > p.h * 0.15 ? " " : "") + p.s; cur.end = p.x + p.w; }
      });
      if (cur) lines.push(cur.s);
    });
    return lines.map(function (l) { return l.replace(/\s+/g, " ").trim(); }).filter(Boolean);
  }

  function findSheet(lines, fallback) {
    for (var i = 0; i < lines.length; i++) {
      if (/^sheet (no|number)\b/i.test(lines[i])) {
        var same = SHEET_RE.exec(lines[i].replace(/^sheet (no|number)[.:#\s]*/i, ""));
        if (same) return same[0];
        if (lines[i + 1]) { var nxt = SHEET_RE.exec(lines[i + 1]); if (nxt) return nxt[0]; }
      }
    }
    for (var j = lines.length - 1; j >= 0; j--) {
      if (/^(FP|FA|[A-Z])-?\d{1,3}(\.\d{1,2})?$/.test(lines[j])) return lines[j];
    }
    return fallback;
  }

  function cleanLine(l) { return l.replace(/^\(?\d{1,3}[.)]\s+/, "").replace(/^[-•*]\s*/, "").trim(); }

  function isScopeCandidate(l, sheet) {
    if (l.length < 4 || !/[a-z]{3,}/i.test(l)) return false;
    if (SKIP.test(l) || HEADINGS.test(l) || l === sheet) return false;
    return true;
  }

  function sleep() { return new Promise(function (r) { setTimeout(r, 0); }); }

  function isPdf(bytes) {
    var head = "";
    for (var i = 0; i < Math.min(bytes.length, 1024); i++) head += String.fromCharCode(bytes[i]);
    return head.indexOf("%PDF-") !== -1;
  }

  async function readPdf(name, bytes, onPage) {
    var doc = await pdfjsLib.getDocument({ data: bytes, isEvalSupported: false, disableFontFace: true, useSystemFonts: false }).promise;
    var out = [], chars = 0;
    for (var p = 1; p <= doc.numPages; p++) {
      onPage(p, doc.numPages);
      var page = await doc.getPage(p);
      var lines = pageLines(await page.getTextContent());
      lines.forEach(function (l) { chars += l.length; });
      var sheet = findSheet(lines, name + " p" + p);
      lines.forEach(function (l) {
        var t = cleanLine(l);
        if (isScopeCandidate(t, sheet)) out.push({ text: t, sheet: sheet, file: name, page: p });
      });
      await sleep();
    }
    await doc.destroy();
    return { lines: out, chars: chars, pages: doc.numPages };
  }

  // ---------- main flow ----------
  async function handle(files) {
    clearMessages();
    var all = [], ok = 0;
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      setStatus("Reading " + f.name + "…");
      var bytes;
      try { bytes = new Uint8Array(await f.arrayBuffer()); }
      catch (e) { message(f.name + ": couldn't open this file."); continue; }
      if (!bytes.length) { message(f.name + ": the file is empty."); continue; }
      if (!isPdf(bytes)) { message(f.name + ": not a PDF. Please choose a PDF drawing file."); continue; }
      try {
        var res = await readPdf(f.name, bytes, function (p, n) {
          setStatus("Reading " + f.name + " – page " + p + " of " + n + "…");
        });
        if (res.chars === 0) {
          message(f.name + ": no readable text found. This looks like a scan or image-only PDF. Export the drawings from CAD as a PDF with text, or run OCR first.");
          continue;
        }
        all = all.concat(res.lines); ok++;
      } catch (e) {
        if (e && e.name === "PasswordException") message(f.name + ": this PDF is password-protected. Remove the password and try again.");
        else message(f.name + ": couldn't read this file. It may be damaged or incomplete.");
      }
    }
    setStatus("");
    if (!ok) { if (!state.items.length && !state.unassigned.length) showEmpty(true); return; }
    build(all);
    render();
  }

  function build(lines) {
    var map = {}, order = [];
    lines.forEach(function (l) {
      var key = l.text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (!map[key]) { map[key] = { text: l.text, sheets: [], pages: [], srcs: [], first: l }; order.push(key); }
      var e = map[key], src = l.file + "#" + l.page;
      if (e.srcs.indexOf(src) === -1) { e.srcs.push(src); e.pages.push(l.page); }
      if (e.sheets.indexOf(l.sheet) === -1) e.sheets.push(l.sheet);
    });
    state.items = []; state.unassigned = [];
    order.forEach(function (k) {
      var e = map[k];
      var c = classify(e.text) || classifyBySheets(e.sheets);
      if (c) { e.div = c.div; e.trade = DIVS[c.div]; e.by = c.by; state.items.push(e); }
      else state.unassigned.push(e);
    });
  }

  function render() {
    showEmpty(false);
    $("results").hidden = false;
    var q = $("filter").value.trim().toLowerCase();
    var match = function (e) { return !q || (e.text + " " + e.sheets.join(" ") + " " + (e.trade || "")).toLowerCase().indexOf(q) !== -1; };
    var items = state.items.filter(match), un = state.unassigned.filter(match);
    var byDiv = {};
    items.forEach(function (e) { (byDiv[e.div] = byDiv[e.div] || []).push(e); });
    var divs = Object.keys(byDiv).sort();

    var sum = $("summary");
    sum.textContent = "";
    if (!state.items.length) {
      sum.appendChild(info("No scope items recognised. Check the Unassigned list below, or add keywords in rules.js."));
    } else {
      sum.textContent = items.length + " scope item" + (items.length === 1 ? "" : "s") + " in " + divs.length +
        " division" + (divs.length === 1 ? "" : "s") + (q ? " matching “" + $("filter").value.trim() + "”" : "") +
        " · " + un.length + " unassigned";
    }
    $("csv").disabled = state.items.length === 0;

    var g = $("groups");
    g.textContent = "";
    divs.forEach(function (d) { g.appendChild(group("Div " + d + " – " + DIVS[d], byDiv[d], "", true)); });
    if (un.length) g.appendChild(group("Unassigned – review manually", un, "unassigned", !state.items.length));
    if (q && !items.length && !un.length) g.appendChild(info("Nothing matches that search."));
  }

  function group(title, list, cls, open) {
    var d = document.createElement("details");
    d.className = cls; d.open = open;
    var s = document.createElement("summary");
    var t = document.createElement("span"); t.textContent = title;
    var c = document.createElement("span"); c.className = "count"; c.textContent = list.length;
    s.appendChild(t); s.appendChild(c); d.appendChild(s);
    var ul = document.createElement("ul"); ul.className = "items";
    list.forEach(function (e) {
      var li = document.createElement("li");
      li.appendChild(document.createTextNode(e.text));
      var m = document.createElement("span"); m.className = "meta";
      m.textContent = "Sheet " + e.sheets.join(", ") + " · page " + e.pages.join(", ");
      if (e.by) {
        var tag = document.createElement("span");
        tag.className = "tag" + (e.by.indexOf("by sheet") === 0 ? " sheet" : "");
        tag.textContent = e.by;
        m.appendChild(tag);
      }
      li.appendChild(m); ul.appendChild(li);
    });
    d.appendChild(ul);
    return d;
  }

  // ---------- CSV ----------
  function csvCell(v) { v = String(v); return /[",\r\n]/.test(v) || /^[=+\-@]/.test(v) ? '"' + (/^[=+\-@]/.test(v) ? "'" : "") + v.replace(/"/g, '""') + '"' : v; }
  function toCsv() {
    var rows = [["Division", "Trade", "Scope item", "Sheet(s)", "Page(s)", "Matched by"]];
    state.items.slice().sort(function (a, b) { return a.div < b.div ? -1 : a.div > b.div ? 1 : 0; })
      .forEach(function (e) { rows.push([e.div, e.trade, e.text, e.sheets.join("; "), e.pages.join("; "), e.by]); });
    return rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n") + "\r\n";
  }
  function downloadCsv() {
    var blob = new Blob(["\ufeff" + toCsv()], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "scopes-by-trade.csv";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  // ---------- ui helpers ----------
  function setStatus(s) { $("status").textContent = s; }
  function info(s) { var d = document.createElement("div"); d.className = "msg info"; d.textContent = s; return d; }
  function message(s) { var d = document.createElement("div"); d.className = "msg"; d.textContent = s; $("messages").appendChild(d); }
  function clearMessages() { $("messages").textContent = ""; }
  function showEmpty(v) { $("empty").hidden = !v; }

  $("file").addEventListener("change", function (e) {
    var files = Array.prototype.slice.call(e.target.files || []);
    e.target.value = "";
    if (files.length) handle(files);
  });
  $("sample").addEventListener("click", function () {
    var bin = atob(window.SAMPLE_PDF_B64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    handle([new File([bytes], window.SAMPLE_PDF_NAME, { type: "application/pdf" })]);
  });
  $("csv").addEventListener("click", downloadCsv);
  $("filter").addEventListener("input", render);

  window.__scopeSplitter = { toCsv: toCsv, state: state };
})();
