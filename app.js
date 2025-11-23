(() => {
  const SPREADSHEET_ID = "1o79AQyfXSPxy8i_D1Uk-YKWdFTyuFGkQCV4MyxAOWE0";
  const SHEET_NAME = "Sheet1";
  const fallbackCenter = [55.1694, 23.8813]; // Lithuania

  const $error = $('#error');
  const $notice = $('#noMarkers');
  const tableRoot = $('#table')[0];

  function colorForDate(dateValue) {
    const d = toDate(dateValue);
    if (!d) return 'gray';

    const today = new Date();
    const diffMs = today - d;
    const diffDays = diffMs / (1000 * 60 * 60 * 24);

    if (diffDays <= 3) return '#00ff00'; // bright green (very fresh)
    if (diffDays <= 7) return '#66ff33'; // lime green
    if (diffDays <= 14) return '#ffff00'; // yellow
    if (diffDays <= 30) return '#ff9900'; // orange
    if (diffDays <= 90) return '#ff3300'; // red
    return '#990000';                     // dark red (very old)
  }


  // UI helpers
  const showError = (msg) => {
    $error.text(`Data load error: ${msg}`).addClass('show');
  };

  const escapeHtml = (str) => {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  const looksLikeUrl = (value) =>
    typeof value === 'string' && /^(https?:\/\/|www\.|geo:)/i.test(value.trim());

  const normalizeUrl = (value) => {
    if (!value || typeof value !== 'string') return '';
    const v = value.trim();
    if (/^https?:\/\//i.test(v) || /^geo:/i.test(v)) return v;
    if (/^www\./i.test(v)) return 'https://' + v;
    return v;
  };

  // Date helpers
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
    const s = raw.trim().replace(/[()\[\]]/g, '');
    const parts = s.split(',').map(p => p.trim()).filter(Boolean);
    if (parts.length !== 2) return null;
    const lat = parseFloat(parts[0]);
    const lon = parseFloat(parts[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    return { lat, lon };
  };

  // Map setup
  function createMap() {
    const map = L.map('map');
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
    }).addTo(map);
    return map;
  }

  function addMarkers(map, data) {
    const latlngs = [];
    if (!data || data.length === 0) return latlngs;

    const allKeys = Object.keys(data[0]); // Use keys from first row for consistent order
    const coordsHeaderGuess = allKeys.find(k => /coord/i.test(k));

    for (const row of data) {
      const rawCoord = row && (row.coords ?? (coordsHeaderGuess ? row[coordsHeaderGuess] : undefined));
      const c = parseCoords(rawCoord);
      if (!c) {
        if (rawCoord) {
          console.warn('[debug] could not parse coords:', rawCoord);
        }
        continue;
      }
      const { lat, lon } = c;

      const popupParts = [];

      // Main Title from 'advert link'
      const advertUrl = normalizeUrl(row['advert link']);
      if (advertUrl) {
        popupParts.push(`<div class="popup-title"><a href="${escapeHtml(advertUrl)}" target="_blank" rel="noopener">View Advert</a></div>`);
      }

      // Display all other row data in a list
      const detailsHtml = allKeys
        .map(key => {
          const value = row[key];
          if (!value || key === 'advert link') return ''; // Skip empty values and the main link

          const keyHtml = `<strong>${escapeHtml(key)}:</strong>`;
          let valueHtml;

          if (looksLikeUrl(value)) {
            const url = normalizeUrl(String(value));
            let linkText = 'Open'; // Default link text
            if (key.includes('google')) linkText = 'Maps';
            else if (key.includes('regia')) linkText = 'Regia';
            else if (key.includes('geo')) linkText = 'Geo';
            valueHtml = `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(linkText)}</a>`;
          } else {
            valueHtml = escapeHtml(value);
          }
          return `<li>${keyHtml} ${valueHtml}</li>`;
        })
        .join('');

      if (detailsHtml) {
        popupParts.push(`<ul class="popup-details">${detailsHtml}</ul>`);
      }

      const popupHtml = `<div class="popup-stack">${popupParts.join('') || 'No details'}</div>`;

      // Determine marker color based on "date added"
      const dateValue = row['date added'] ?? row['dateadded'] ?? row['date_added'];
      const markerColor = colorForDate(dateValue);

      // Circle marker with color
      const m = L.circleMarker([lat, lon], {
        radius: 8,
        color: markerColor,
        fillColor: markerColor,
        fillOpacity: 0.8,
        weight: 2
      }).bindPopup(popupHtml);

      m.addTo(map);

      latlngs.push([lat, lon]);
    }

    return latlngs;
  }


  function fitMapToLatLngs(map, latlngs) {
    if (latlngs.length) {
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
      const key = String(k).toLowerCase();

      // Formatter for date columns
      if (key.includes('date')) {
        return {
          id: k,
          name: k,
          formatter: (cell) => {
            const text = fmtDate(cell);
            return gridjs.html(`<time>${escapeHtml(text)}</time>`);
          }
        };
      }

      // Formatter for link columns
      if (key.endsWith(' link') || key.endsWith('link')) {
        return {
          id: k,
          name: k,
          formatter: (cell) => {
            if (looksLikeUrl(cell)) {
              const href = normalizeUrl(String(cell));
              let text = 'Link'; // Default text
              if (key.includes('advert')) text = 'Advert';
              else if (key.includes('google')) text = 'Maps';
              else if (key.includes('regia')) text = 'Regia';
              else if (key.includes('geo')) text = 'Geo';
              return gridjs.html(`<a href="${escapeHtml(href)}" target="_blank" rel="noopener">${text}</a>`);
            }
            return escapeHtml(cell);
          }
        };
      }

      // Default formatter for all other columns (escapes content)
      return {
        id: k,
        name: k,
        formatter: (cell) => escapeHtml(cell)
      };
    });
  }


  function buildRows(data, allKeys) {
    return data.map(obj => allKeys.map(k => obj[k] ?? ''));
  }

  function renderTable(data) {
    if (!data || data.length === 0) return;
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

  function initMapAndTable(data) {
    const map = createMap();
    const latlngs = addMarkers(map, data);
    fitMapToLatLngs(map, latlngs);
    renderTable(data);
  }

  // Google Visualization (gviz) parsing helpers
  function extractHeaders(cols) {
    return (Array.isArray(cols) ? cols : []).map((c, idx) => {
      const base = (c && (c.label || c.id)) != null ? String(c.label || c.id) : '';
      const h = (base || '').trim();
      return (h ? h : 'col' + idx).toLowerCase();
    });
  }

  function firstRowValues(rows) {
    const firstCells = (rows && rows[0] && Array.isArray(rows[0].c)) ? rows[0].c : [];
    return firstCells.map(cell => {
      const v = cell && (cell.f != null ? cell.f : cell.v);
      return v == null ? '' : String(v).trim();
    });
  }

  function shouldPromoteHeaders(headers, firstValues) {
    const genericHeaders = headers.every(h => /^[a-z]$|^col\d+$/i.test(h));
    const hasHeaderKeywords = firstValues.some(v =>
      /^(coords?|links?|adder|notes?|title|name|advert|heading|date)/i.test(v)
    );
    return genericHeaders && hasHeaderKeywords;
  }

  function rowsToObjects(headers, rows) {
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

  function parseGvizResponse(response) {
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
      ? firstValues.map((v, idx) => (v ? v.toLowerCase() : ('col' + idx)))
      : headers;
    const dataRows = promote ? rows.slice(1) : rows;

    return rowsToObjects(effectiveHeaders, dataRows);
  }

  // Expose global routing for the gviz JSONP loader and a public callback
  window.handleData = function (input) {
    try {
      const data = parseGvizResponse(input);
      console.log('Parsed rows:', data);
      if (Array.isArray(data) && data.length) {
        const hdrs = Object.keys(data[0] || {});
        console.log('[debug] first row keys:', hdrs);
      }
      if (!Array.isArray(data) || data.length === 0) {
        $notice.addClass('show');
      }
      initMapAndTable(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to parse gviz response', err);
      showError(err.message || String(err));
    } finally {
      $('main').attr('aria-busy', 'false');
    }
  };

  // Mock the Google Visualization callback target to route into our handler
  window.google = window.google || {};
  window.google.visualization = window.google.visualization || {};
  window.google.visualization.Query = window.google.visualization.Query || {};
  window.google.visualization.Query.setResponse = function (input) {
    try {
      console.log("google.visualization.Query.setResponse invoked");
    } catch (e) { }
    window.handleData(input);
  };
})();