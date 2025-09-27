(() => {
  const SPREADSHEET_ID = "1o79AQyfXSPxy8i_D1Uk-YKWdFTyuFGkQCV4MyxAOWE0";
  const SHEET_NAME = "Sheet1";
  const fallbackCenter = [55.1694, 23.8813]; // Lithuania

  const $error = $('#error');
  const $notice = $('#noMarkers');
  const tableRoot = $('#table')[0];

  // UI helpers
  const showError = (msg) => {
    $error.text(`Data load error: ${msg}`).addClass('show');
  };

  const escapeHtml = (str) => {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '"')
      .replace(/'/g, '&#39;');
  };

  const looksLikeUrl = (value) =>
    typeof value === 'string' && /^(https?:\/\/|www\.)/i.test(value.trim());

  const normalizeUrl = (value) => {
    if (!value || typeof value !== 'string') return '';
    const v = value.trim();
    if (/^https?:\/\//i.test(v)) return v;
    if (/^www\./i.test(v)) return 'https://' + v;
    return v;
  };

  // Date helpers (for "date added" column / popup)
  const toDate = (value) => {
    if (value instanceof Date) return value;
    const t = Date.parse(value);
    return Number.isFinite(t) ? new Date(t) : null;
  };

  const fmtDate = (value) => {
    const d = toDate(value);
    if (!d) return String(value ?? '');
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };
 
  const parseCoords = (raw) => {
    if (!raw || typeof raw !== 'string') return null;
    const s = raw.trim().replace(/[()\[\]]/g,'');
    const parts = s.split(',').map(p => p.trim()).filter(Boolean);
    if (parts.length !== 2) return null;
    const lat = parseFloat(parts[0]);
    const lon = parseFloat(parts[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    return { lat, lon };
  };

  const bestTitle = (row) => {
    const keys = Object.keys(row);
    const candidates = ['title','name','ad','advert','heading'];
    for (const k of candidates){
      if (keys.includes(k) && row[k]) return String(row[k]);
    }
    if (row.adder) return String(row.adder);
    if (row.notes) return String(row.notes);
    if (row.links) return String(row.links);
    return 'Advert';
  };

  const buildCoordsLinks = (lat, lon) => {
    const geo = `geo:${lat},${lon}`;
    const gmaps = `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
    return { geo, gmaps };
  };

  // Map setup
  function createMap() {
    const map = L.map('map');
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
    }).addTo(map);
    return map;
  }

  function addMarkers(map, data) {
    const latlngs = [];

    // Debug: headers and coords column detection
    const hdrs = Object.keys(data[0] || {});
    console.log('[debug] headers:', hdrs);
    const coordsHeaderGuess = hdrs.find(k => /coord/i.test(k));
    console.log('[debug] coords header guess:', coordsHeaderGuess, 'exact "coords" present?', hdrs.includes('coords'));

    for (const row of data){
      const rawCoord = row && (row.coords ?? (coordsHeaderGuess ? row[coordsHeaderGuess] : undefined));
      const c = parseCoords(rawCoord);
      if (!c) {
        if (rawCoord) {
          const looksDecimalComma = /^\s*-?\d{1,3},\d+\s*,\s*-?\d{1,3},\d+\s*$/.test(String(rawCoord));
          console.warn('[debug] could not parse coords:', rawCoord, 'decimal-comma?', looksDecimalComma, 'coord-like field value:', coordsHeaderGuess ? row[coordsHeaderGuess] : undefined);
        }
        continue;
      }
      const { lat, lon } = c;
      const title = bestTitle(row);
      const url = looksLikeUrl(row.links) ? normalizeUrl(row.links) : '';
      const { geo, gmaps } = buildCoordsLinks(lat, lon);

      const popupParts = [];
      // Title
      popupParts.push(`<div class="popup-title">${escapeHtml(title)}</div>`);
      // Meta (date added, adder)
      const dateRaw = (row && (row['date added'] ?? row['date'] ?? row['added'])) ?? null;
      const metaBits = [];
      if (dateRaw) {
        metaBits.push(`Added: <time>${escapeHtml(fmtDate(dateRaw))}</time>`);
      }
      if (row && row.adder) {
        metaBits.push(`by ${escapeHtml(String(row.adder))}`);
      }
      if (metaBits.length) {
        popupParts.push(`<div class="popup-meta">${metaBits.join(' ')}</div>`);
      }
      // Links (stacked vertically)
      if (url){
        popupParts.push(`<div class="popup-links"><a href="${escapeHtml(url)}" target="_blank" rel="noopener">Open advert</a></div>`);
      }
      popupParts.push(`<div class="popup-links"><a href="${geo}">Open as geo</a><a href="${gmaps}" target="_blank" rel="noopener">Open in Google Maps</a></div>`);
 
      const popupHtml = `<div class="popup-stack">${popupParts.join('')}</div>`;
      const m = L.marker([lat, lon]).bindPopup(popupHtml);
      m.addTo(map);
      latlngs.push([lat, lon]);
    }

    return latlngs;
  }

  function fitMapToLatLngs(map, latlngs) {
    if (latlngs.length){
      map.fitBounds(latlngs, { padding: [20, 20] });
    } else {
      console.warn('[debug] No markers plotted; either no "coords" column or all values failed to parse');
      map.setView(fallbackCenter, 7);
      $notice.addClass('show');
    }
  }

  // Table rendering
  function buildColumns(allKeys) {
    return allKeys.map(k => {
      if (k === 'links'){
        return {
          id: k,
          name: 'links',
          formatter: (cell) => {
            if (looksLikeUrl(cell)){
              const href = normalizeUrl(cell);
              return gridjs.html(`<a href="${escapeHtml(href)}" target="_blank" rel="noopener">link</a>`);
            }
            return gridjs.html(`<span>${escapeHtml(cell || '')}</span>`);
          }
        };
      }
      if (k === 'coords'){
        return {
          id: k,
          name: 'coords',
          formatter: (cell) => {
            const c = parseCoords(cell);
            if (!c) return gridjs.html('—');
            const { lat, lon } = c;
            const { geo, gmaps } = buildCoordsLinks(lat, lon);
            return gridjs.html(`<span class="coords-links"><a href="${geo}">geo</a><a href="${gmaps}" target="_blank" rel="noopener">maps</a></span>`);
          }
        };
      }
      // Format the new "date added" column nicely
      if (/^date\s*added$/i.test(k)){
        return {
          id: k,
          name: 'date added',
          formatter: (cell) => {
            const text = fmtDate(cell);
            return gridjs.html(`<time>${escapeHtml(text)}</time>`);
          }
        };
      }
      return { id: k, name: k };
    });
  }

  function buildRows(data, allKeys) {
    return data.map(obj => allKeys.map(k => obj[k] ?? ''));
  }

  function renderTable(data) {
    const allKeys = Object.keys(data[0] || {});
    const columns = buildColumns(allKeys);
    const rows = buildRows(data, allKeys);

    new gridjs.Grid({
      columns,
      data: rows,
      search: true,
      sort: true,
      pagination: {
        enabled: true,
        limit: 100,
      },
      style: {
        table: { 'font-size': '14px' }
      }
    }).render(tableRoot);
  }

  function initMapAndTable(data){
    const map = createMap();
    const latlngs = addMarkers(map, data);
    fitMapToLatLngs(map, latlngs);
    renderTable(data);
  }

  // Google Visualization (gviz) parsing helpers
  function extractHeaders(cols){
    return (Array.isArray(cols) ? cols : []).map((c, idx) => {
      const base = (c && (c.label || c.id)) != null ? String(c.label || c.id) : '';
      const h = (base || '').trim();
      return (h ? h : 'col' + idx).toLowerCase();
    });
  }

  function firstRowValues(rows){
    const firstCells = (rows && rows[0] && Array.isArray(rows[0].c)) ? rows[0].c : [];
    return firstCells.map(cell => {
      const v = cell && (cell.f != null ? cell.f : cell.v);
      return v == null ? '' : String(v).trim();
    });
  }

  function shouldPromoteHeaders(headers, firstValues){
    const genericHeaders = headers.every(h => /^[a-z]$|^col\d+$/i.test(h));
    const hasHeaderKeywords = firstValues.some(v =>
      /^(coords?|links?|adder|notes?|title|name|advert|heading)$/i.test(v)
    );
    return genericHeaders && hasHeaderKeywords;
  }

  function rowsToObjects(headers, rows){
    return (rows || []).map(r => {
      const obj = {};
      const cells = (r && Array.isArray(r.c)) ? r.c : [];
      headers.forEach((name, i) => {
        const cell = cells[i] || null;
        const v = cell && (cell.f != null ? cell.f : cell.v);
        obj[name] = (v == null ? null : v);
      });
      return obj;
    });
  }

  function parseGvizResponse(response){
    const table = response && response.table;
    const cols = table && Array.isArray(table.cols) ? table.cols : null;
    const rows = table && Array.isArray(table.rows) ? table.rows : null;
    if (!cols || !rows) {
      throw new Error('Invalid gviz response: missing table/cols/rows');
    }

    const headers = extractHeaders(cols);
    const firstValues = firstRowValues(rows);

    const promote = shouldPromoteHeaders(headers, firstValues);
    const effectiveHeaders = promote
      ? firstValues.map((v, idx) => (v ? v : ('col' + idx)).toLowerCase())
      : headers;
    const dataRows = promote ? rows.slice(1) : rows;

    return rowsToObjects(effectiveHeaders, dataRows);
  }

  // Expose global routing for the gviz JSONP loader and a public callback
  window.handleData = function(input){
    try{
      const data = parseGvizResponse(input);
      console.log('Parsed rows:', data);
      console.log('[debug] total rows:', Array.isArray(data) ? data.length : 0);
      if (Array.isArray(data) && data.length){
        const hdrs = Object.keys(data[0] || {});
        console.log('[debug] first row keys:', hdrs);
        console.log('[debug] sample coords values:', data.slice(0,3).map((r,i)=>({ i, coords: r.coords })));
      }
      if (!Array.isArray(data) || data.length === 0){
        $notice.addClass('show');
      }
      initMapAndTable(Array.isArray(data) ? data : []);
    }catch(err){
      console.warn('Failed to parse gviz response', err);
      showError(err.message || String(err));
    } finally {
      $('main').attr('aria-busy', 'false');
    }
  };

  // Mock the Google Visualization callback target to route into our handler
  window.google = window.google || {};
  window.google.visualization = window.google.visualization || {};
  window.google.visualization.Query = window.google.visualization.Query || {};
  window.google.visualization.Query.setResponse = function(input){
    try {
      console.log("google.visualization.Query.setResponse invoked");
    } catch (e) {}
    window.handleData(input);
  };
})();