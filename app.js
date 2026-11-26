(function () {
  function fatal(msg) {
    var el = document.getElementById("boot-error");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  window.addEventListener("error", function (e) {
    if (!e) return;
    var msg = (e.error && e.error.message) || e.message || "An unexpected error occurred.";
    var box = document.getElementById("form-error") || document.getElementById("boot-error");
    if (box) {
      box.textContent = "Something went wrong: " + msg;
      box.classList.remove("hidden");
    }
  });
  window.addEventListener("unhandledrejection", function (e) {
    var msg = (e && e.reason && e.reason.message) || (e && e.reason) || "An unexpected error occurred.";
    var box = document.getElementById("form-error") || document.getElementById("boot-error");
    if (box) {
      box.textContent = "Something went wrong: " + msg;
      box.classList.remove("hidden");
    }
  });

  const calc = window.SignCalc;
  if (!calc) {
    fatal("The calculation library failed to load. Please open this file in Chrome, Edge, or Safari — not a simple file preview.");
    return;
  }

  const $ = (id) => document.getElementById(id);

  const form = $("form");
  const nameEl = $("name");
  const dateEl = $("date");
  const timeEl = $("time");
  const unknownEl = $("unknown-time");
  const placeEl = $("place");
  const resultsList = $("place-results");
  const placeChip = $("place-chip");
  const latEl = $("lat");
  const lonEl = $("lon");
  const tzEl = $("tz");
  const formError = $("form-error");
  const resultsEl = $("results");
  const tzList = $("tz-list");
  const manualDetails = $("manual-details");
  const calculateBtn = $("calculate-btn");
  const clearBtn = $("clear-btn");

  if (!form || !calculateBtn) {
    fatal("The page didn’t finish loading. Please open this file in Chrome, Edge, or Safari.");
    return;
  }

  let selectedPlace = null;
  let searchTimer = null;
  let searchAbort = null;
  let activeIndex = -1;
  let lastSearchQuery = "";
  let calculating = false;

  function paintSky() {
    const canvas = $("sky");
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = ctx.createRadialGradient(w * 0.5, h * 1.05, 20, w * 0.5, h * 0.4, Math.max(w, h));
    g.addColorStop(0, "#1a1440");
    g.addColorStop(0.45, "#0b1022");
    g.addColorStop(1, "#070913");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const nebula = ctx.createRadialGradient(w * 0.2, h * 0.15, 0, w * 0.2, h * 0.15, w * 0.45);
    nebula.addColorStop(0, "rgba(90,70,160,0.22)");
    nebula.addColorStop(1, "rgba(90,70,160,0)");
    ctx.fillStyle = nebula;
    ctx.fillRect(0, 0, w, h);
    const nebula2 = ctx.createRadialGradient(w * 0.85, h * 0.2, 0, w * 0.85, h * 0.2, w * 0.4);
    nebula2.addColorStop(0, "rgba(40,70,150,0.16)");
    nebula2.addColorStop(1, "rgba(40,70,150,0)");
    ctx.fillStyle = nebula2;
    ctx.fillRect(0, 0, w, h);
    let seed = 42;
    function rnd() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    const count = Math.floor(Math.min(220, (w * h) / 8000));
    for (let i = 0; i < count; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const r = rnd() * 1.4 + 0.2;
      const a = 0.35 + rnd() * 0.65;
      ctx.beginPath();
      ctx.fillStyle = rnd() > 0.15 ? "rgba(255,255,255," + a + ")" : "rgba(231,194,122," + a + ")";
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  try {
    paintSky();
  } catch (err) {
    console.warn("sky", err);
  }
  let resizeTimer = null;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      try {
        paintSky();
      } catch (err) {}
    }, 120);
  });

  try {
    if (tzList && typeof Intl !== "undefined" && typeof Intl.supportedValuesOf === "function") {
      const zones = Intl.supportedValuesOf("timeZone");
      const frag = document.createDocumentFragment();
      for (const z of zones) {
        const opt = document.createElement("option");
        opt.value = z;
        frag.appendChild(opt);
      }
      tzList.appendChild(frag);
    }
  } catch (err) {
    console.warn("tz list", err);
  }

  if (unknownEl && timeEl) {
    unknownEl.addEventListener("change", function () {
      timeEl.disabled = unknownEl.checked;
      if (unknownEl.checked) timeEl.value = "";
    });
  }

  function showError(msg) {
    if (!formError) return;
    formError.textContent = msg || "";
    formError.classList.toggle("hidden", !msg);
    if (msg) {
      formError.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatPlace(p) {
    const bits = [p.name, p.admin1, p.country].filter(Boolean);
    const seen = new Set();
    const out = [];
    for (const b of bits) {
      if (!seen.has(b)) {
        seen.add(b);
        out.push(b);
      }
    }
    return out.join(", ");
  }

  function setPlace(p) {
    selectedPlace = p;
    latEl.value = String(roundCoord(p.latitude));
    lonEl.value = String(roundCoord(p.longitude));
    if (p.timezone) tzEl.value = p.timezone;
    const label = formatPlace(p);
    placeChip.classList.add("show");
    placeChip.innerHTML =
      "<strong>" +
      escapeHtml(label) +
      "</strong><span class='hint'>Lat " +
      Number(p.latitude).toFixed(4) +
      "°, lon " +
      Number(p.longitude).toFixed(4) +
      "°" +
      (p.timezone ? " · " + escapeHtml(p.timezone) : "") +
      "</span>";
    placeEl.value = label;
    resultsList.hidden = true;
    resultsList.innerHTML = "";
  }

  function roundCoord(n) {
    return Math.round(Number(n) * 10000) / 10000;
  }

  function hidePlaceList() {
    resultsList.hidden = true;
    resultsList.innerHTML = "";
    activeIndex = -1;
  }

  function renderPlaceList(list, emptyMessage) {
    resultsList.innerHTML = "";
    resultsList._items = list || [];
    if (!list || !list.length) {
      const li = document.createElement("li");
      li.innerHTML = "<button type='button' disabled>" + escapeHtml(emptyMessage || "No matches.") + "</button>";
      resultsList.appendChild(li);
      resultsList.hidden = false;
      return;
    }
    list.forEach(function (p, i) {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = formatPlace(p) + "  (" + Number(p.latitude).toFixed(2) + ", " + Number(p.longitude).toFixed(2) + ")";
      btn.addEventListener("click", function () {
        setPlace(p);
      });
      btn.dataset.index = String(i);
      li.appendChild(btn);
      resultsList.appendChild(li);
    });
    resultsList.hidden = false;
    activeIndex = -1;
  }

  function fetchPlaces(q) {
    if (searchAbort) searchAbort.abort();
    const ac = new AbortController();
    searchAbort = ac;
    lastSearchQuery = q;
    const url =
      "https://geocoding-api.open-meteo.com/v1/search?name=" +
      encodeURIComponent(q) +
      "&count=8&language=en&format=json";
    return fetch(url, { signal: ac.signal }).then(function (res) {
      if (!res.ok) throw new Error("City search failed (HTTP " + res.status + ").");
      return res.json();
    }).then(function (data) {
      return data.results || [];
    });
  }

  function searchPlaces(q) {
    return fetchPlaces(q)
      .then(function (list) {
        if (!list.length) {
          renderPlaceList([], "No matches. Try a different spelling, or enter coordinates below.");
        } else {
          renderPlaceList(list);
        }
        return list;
      })
      .catch(function (err) {
        if (err && err.name === "AbortError") return null;
        renderPlaceList([], "City search needs an internet connection. You can still enter latitude, longitude, and a time zone below.");
        if (manualDetails) manualDetails.open = true;
        throw err;
      });
  }

  placeEl.addEventListener("input", function () {
    selectedPlace = null;
    placeChip.classList.remove("show");
    const q = placeEl.value.trim();
    clearTimeout(searchTimer);
    if (q.length < 2) {
      hidePlaceList();
      resultsList._items = [];
      return;
    }
    searchTimer = setTimeout(function () {
      searchPlaces(q).catch(function () {});
    }, 300);
  });

  placeEl.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      hidePlaceList();
      return;
    }
    const buttons = resultsList.querySelectorAll("button:not([disabled])");
    if (e.key === "ArrowDown" && buttons.length) {
      e.preventDefault();
      activeIndex = Math.min(buttons.length - 1, activeIndex + 1);
    } else if (e.key === "ArrowUp" && buttons.length) {
      e.preventDefault();
      activeIndex = Math.max(0, activeIndex - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex >= 0 && buttons[activeIndex]) {
        buttons[activeIndex].click();
        return;
      }
      calculateSigns(e);
      return;
    } else {
      return;
    }
    buttons.forEach(function (b, i) {
      b.setAttribute("aria-selected", i === activeIndex ? "true" : "false");
    });
    if (buttons[activeIndex]) buttons[activeIndex].scrollIntoView({ block: "nearest" });
  });

  document.addEventListener("click", function (e) {
    if (!e.target.closest(".search-wrap")) hidePlaceList();
  });

  function parseDateParts() {
    const v = (dateEl.value || "").trim();
    if (!v) return null;
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v);
    if (m) return { y: +m[1], mo: +m[2], d: +m[3] };
    m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(v);
    if (m) return { y: +m[1], mo: +m[2], d: +m[3] };
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
    if (m) {
      const a = +m[1], b = +m[2], y = +m[3];
      if (a > 12) return { y: y, mo: b, d: a };
      if (b > 12) return { y: y, mo: a, d: b };
      return { y: y, mo: a, d: b };
    }
    m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(v);
    if (m) {
      const a = +m[1], b = +m[2], y = +m[3];
      if (a > 12) return { y: y, mo: b, d: a };
      return { y: y, mo: b, d: a };
    }
    return null;
  }

  function parseTimeParts() {
    if (unknownEl && unknownEl.checked) return { h: 12, mi: 0, s: 0, unknown: true };
    let v = (timeEl.value || "").trim();
    if (!v) return null;
    let ampm = null;
    const am = /\s*([AaPp])\.?[Mm]\.?$/.exec(v);
    if (am) {
      ampm = am[1].toUpperCase() === "P" ? "PM" : "AM";
      v = v.slice(0, am.index).trim();
    }
    let m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(v);
    if (!m) m = /^(\d{1,2})\.(\d{2})(?::(\d{2}))?$/.exec(v);
    if (!m) return null;
    let h = +m[1], mi = +m[2], s = m[3] ? +m[3] : 0;
    if (ampm === "PM" && h < 12) h += 12;
    if (ampm === "AM" && h === 12) h = 0;
    if (h > 23 || mi > 59 || s > 59) return null;
    return { h: h, mi: mi, s: s, unknown: false };
  }

  function timeMode() {
    const el = form.querySelector("input[name='timemode']:checked");
    return el ? el.value : "iana";
  }

  function lmtOffsetHours(lon) {
    return lon / 15;
  }

  function formatLocal(date, tz) {
    try {
      return new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        weekday: "short",
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hourCycle: "h23",
        timeZoneName: "short"
      }).format(date);
    } catch (e) {
      try {
        return date.toISOString();
      } catch (e2) {
        return String(date);
      }
    }
  }

  function signCard(role, cls, p, extraHtml) {
    if (!p) return "";
    const cusp = p.nearCusp
      ? "<p class='warn'>This is within 1° of the " +
        escapeHtml(p.cuspNeighbor) +
        " border (a cusp). A small change in the birth data could tip it into " +
        escapeHtml(p.cuspNeighbor) +
        ".</p>"
      : "";
    return (
      '<article class="sign-card ' +
      cls +
      '"><p class="role">' +
      escapeHtml(role) +
      '</p><div class="glyph" aria-hidden="true">' +
      p.glyph +
      "</div><h3>" +
      escapeHtml(p.sign) +
      '</h3><p class="degree">' +
      escapeHtml(p.label) +
      '</p><p class="blurb">' +
      escapeHtml(p.blurb) +
      "</p>" +
      cusp +
      (extraHtml || "") +
      "</article>"
    );
  }

  function hasCoords() {
    return latEl.value !== "" && lonEl.value !== "" && isFinite(Number(latEl.value)) && isFinite(Number(lonEl.value));
  }

  function waitMs(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  async function ensurePlace() {
    if (hasCoords()) return { ok: true, autoPicked: false };
    const q = (placeEl.value || "").trim();
    if (!q) {
      showError("Please search for a birth place, or enter the latitude, longitude, and time zone below.");
      if (manualDetails) manualDetails.open = true;
      placeEl.focus();
      return { ok: false };
    }
    let list = resultsList._items && resultsList._items.length ? resultsList._items : null;
    if (!list || lastSearchQuery !== q) {
      if (searchTimer) {
        clearTimeout(searchTimer);
        searchTimer = null;
      }
      showError("Looking up “" + q + "”…");
      try {
        list = await fetchPlaces(q);
      } catch (err) {
        if (err && err.name === "AbortError") {
          showError("The city search was interrupted. Please try again, or enter coordinates below.");
          return { ok: false };
        }
        showError("City search needs an internet connection. Enter the latitude, longitude, and time zone below, or try again when you’re online.");
        if (manualDetails) manualDetails.open = true;
        return { ok: false };
      }
    }
    if (!list || !list.length) {
      showError("No place matched “" + q + "”. Pick a different spelling from the list, or enter latitude, longitude, and a time zone below.");
      if (manualDetails) manualDetails.open = true;
      renderPlaceList([], "No matches. Try a different spelling, or enter coordinates below.");
      return { ok: false };
    }
    setPlace(list[0]);
    return { ok: true, autoPicked: true, place: list[0] };
  }

  async function calculateSigns(event) {
    if (event) {
      if (event.preventDefault) event.preventDefault();
      if (event.stopPropagation) event.stopPropagation();
    }
    if (calculating) return;
    calculating = true;
    if (calculateBtn) calculateBtn.disabled = true;
    try {
      showError("");

      const dateParts = parseDateParts();
      if (!dateParts) {
        showError("Please enter a birth date.");
        if (dateEl) dateEl.focus();
        return;
      }
      if (dateParts.mo < 1 || dateParts.mo > 12 || dateParts.d < 1 || dateParts.d > 31) {
        showError("That birth date doesn’t look valid. Please check the month and day.");
        if (dateEl) dateEl.focus();
        return;
      }
      const timeParts = parseTimeParts();
      if (!timeParts) {
        showError("Please enter a birth time, or check “I don’t know the birth time.”");
        if (timeEl) timeEl.focus();
        return;
      }

      const placeResult = await ensurePlace();
      if (!placeResult.ok) return;

      const lat = Number(latEl.value);
      const lon = Number(lonEl.value);
      if (!isFinite(lat) || !isFinite(lon) || latEl.value === "" || lonEl.value === "") {
        showError("Please search for a birth place, or enter the latitude and longitude below.");
        if (manualDetails) manualDetails.open = true;
        (latEl.value ? lonEl : placeEl).focus();
        return;
      }
      if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        showError("Latitude must be between −90 and 90, and longitude between −180 and 180.");
        if (manualDetails) manualDetails.open = true;
        return;
      }

      const unknown = !!timeParts.unknown;
      const mode = timeMode();
      const tz = (tzEl.value || "").trim();
      let conv;
      let usedTzLabel;

      if (mode === "lmt") {
        conv = calc.lmtToUtc(dateParts.y, dateParts.mo, dateParts.d, timeParts.h, timeParts.mi, timeParts.s, lon);
        usedTzLabel = "local mean time at longitude " + lon.toFixed(4) + "° (" + calc.formatOffset(conv.offsetMs) + ")";
      } else {
        if (!tz) {
          showError("Please choose a time zone, or switch to local mean time.");
          if (manualDetails) manualDetails.open = true;
          tzEl.focus();
          return;
        }
        try {
          conv = calc.ianaLocalToUtc(dateParts.y, dateParts.mo, dateParts.d, timeParts.h, timeParts.mi, timeParts.s, tz);
        } catch (err) {
          showError("That time zone name wasn’t recognized. Pick one from the list, such as America/Indiana/Indianapolis, or use local mean time.");
          if (manualDetails) manualDetails.open = true;
          tzEl.focus();
          return;
        }
        usedTzLabel = tz + " (" + calc.formatOffset(conv.offsetMs) + ")";
      }

      const date = conv && conv.date;
      if (!date || isNaN(date.getTime())) {
        showError("That date and time could not be converted. Please check the values.");
        return;
      }

      const chart = calc.computeChart(date, lon, lat, { unknownTime: unknown });
      if (!chart || !chart.sun || !chart.moon) {
        showError("The signs could not be calculated for that date. Please check the birth details.");
        return;
      }
      const person = nameEl.value.trim();

      const notices = [];
      if (placeResult.autoPicked && placeResult.place) {
        notices.push("Using the top city match: " + formatPlace(placeResult.place) + ". If that’s the wrong place, pick another from the list and calculate again.");
      }
      if (conv.message) notices.push(conv.message);

      if (mode === "iana" && tz) {
        const lmtHours = lmtOffsetHours(lon);
        const ianaHours = conv.offsetMs / 3600000;
        const diffMin = Math.abs(lmtHours - ianaHours) * 60;
        if (diffMin >= 10 && dateParts.y < 1900) {
          notices.push(
            "For this date, the official time zone offset differs from local mean time at this longitude by about " +
              Math.round(diffMin) +
              " minutes. Charts from before official time zones are often calculated in local mean time. You can switch that option above and calculate again if you want to compare."
          );
        }
      }
      if (Math.abs(lat) > 66) {
        notices.push(
          "This latitude is inside the polar circle. The Rising sign can move very quickly or be less meaningful here, so treat it with extra caution."
        );
      }

      let moonDayHtml = "";
      if (unknown) {
        let dayStart, dayEnd, dayLabel;
        if (mode === "lmt") {
          dayStart = calc.lmtToUtc(dateParts.y, dateParts.mo, dateParts.d, 0, 0, 0, lon).date;
          const next = new Date(Date.UTC(dateParts.y, dateParts.mo - 1, dateParts.d + 1));
          dayEnd = calc.lmtToUtc(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), 0, 0, 0, lon).date;
          dayLabel = "local mean time";
        } else {
          dayStart = calc.ianaLocalToUtc(dateParts.y, dateParts.mo, dateParts.d, 0, 0, 0, tz).date;
          const tmp = new Date(Date.UTC(dateParts.y, dateParts.mo - 1, dateParts.d + 1));
          const c2 = calc.ianaLocalToUtc(tmp.getUTCFullYear(), tmp.getUTCMonth() + 1, tmp.getUTCDate(), 0, 0, 0, tz);
          if (c2 && c2.date && !isNaN(c2.date.getTime()) && c2.warning !== "nonexistent") dayEnd = c2.date;
          else dayEnd = new Date(dayStart.getTime() + 24 * 3600000);
          dayLabel = tz;
        }
        const change = calc.moonSignChange(dayStart, dayEnd);
        if (change.changed && change.changes && change.changes.length) {
          const bits = change.changes.map(function (ch) {
            const when =
              mode === "lmt"
                ? "around " +
                  new Date(ch.at.getTime() + (lon / 15) * 3600000).toISOString().substr(11, 5) +
                  " local mean time"
                : "around " + formatLocal(ch.at, tz);
            return "from " + ch.from.name + " into " + ch.to.name + " " + when;
          });
          moonDayHtml =
            "<p class='warn'>The Moon changed sign this day (" +
            escapeHtml(bits.join("; ")) +
            "). Without a birth time, either sign is possible.</p>";
        } else {
          moonDayHtml =
            "<p class='note meta'>The Moon stayed in " +
            escapeHtml(chart.moon.sign) +
            " for this whole day in " +
            escapeHtml(dayLabel) +
            ".</p>";
        }
      }

      const placeLabel = selectedPlace
        ? formatPlace(selectedPlace)
        : "latitude " + lat.toFixed(4) + "°, longitude " + lon.toFixed(4) + "°";

      const heading = person ? escapeHtml(person) + "’s signs" : "The birth chart signs";
      const timeLine = unknown
        ? "Birth time unknown — the Rising sign cannot be calculated."
        : dateParts.y +
          "-" +
          String(dateParts.mo).padStart(2, "0") +
          "-" +
          String(dateParts.d).padStart(2, "0") +
          " at " +
          String(timeParts.h).padStart(2, "0") +
          ":" +
          String(timeParts.mi).padStart(2, "0") +
          " " +
          usedTzLabel;

      const risingExtra = unknown
        ? "<p class='missing'>The Rising sign is the zodiac degree coming up over the eastern horizon at the moment of birth, so it needs the birth time. The Sun and Moon are shown below without it.</p>"
        : chart.rising && chart.rising.timeSensitive
          ? "<p class='warn'>" + escapeHtml(chart.rising.timeSensitiveMessage) + "</p>"
          : "";

      const noticeHtml = notices
        .map(function (n) {
          return "<p class='warn'>" + escapeHtml(n) + "</p>";
        })
        .join("");

      const planetRowsClean = (chart.planets || [])
        .map(function (p) {
          const cusp = p.nearCusp ? " <span class='hint'>near " + escapeHtml(p.cuspNeighbor) + "</span>" : "";
          return (
            "<tr><th scope='row'>" +
            escapeHtml(p.id) +
            "</th><td>" +
            p.glyph +
            " " +
            escapeHtml(p.sign) +
            "</td><td>" +
            escapeHtml(p.deg + "°" + String(p.minute).padStart(2, "0") + "′") +
            cusp +
            "</td></tr>"
          );
        })
        .join("");

      const mcLine = chart.midheaven
        ? "<p class='meta'>Midheaven (MC): <strong>" + escapeHtml(chart.midheaven.label) + "</strong></p>"
        : "";

      let utcLabel = "";
      try {
        utcLabel = date.toISOString().replace(".000Z", " UTC").replace("T", " ");
      } catch (err) {
        utcLabel = String(date);
      }

      resultsEl.innerHTML =
        '<div class="results-head"><h2>' +
        heading +
        '</h2><p class="meta">' +
        escapeHtml(timeLine) +
        "<br>Place: " +
        escapeHtml(placeLabel) +
        "<br>Converted instant: " +
        escapeHtml(utcLabel) +
        "</p>" +
        noticeHtml +
        "</div>" +
        '<div class="sign-grid">' +
        signCard("Sun sign", "sun", chart.sun, "") +
        signCard("Moon sign", "moon", chart.moon, moonDayHtml) +
        (unknown
          ? '<article class="sign-card rising"><p class="role">Rising sign</p><div class="glyph" aria-hidden="true">?</div><h3>Needs a time</h3><p class="degree">—</p>' +
            risingExtra +
            "</article>"
          : signCard("Rising sign", "rising", chart.rising, risingExtra)) +
        "</div>" +
        '<details class="more"><summary>Other planets</summary>' +
        mcLine +
        '<table class="planet-list"><thead><tr><th>Planet</th><th>Sign</th><th>Degree</th></tr></thead><tbody>' +
        planetRowsClean +
        "</tbody></table>" +
        "<p class='hint'>These extra positions use the same method as the Sun and Moon. They are here if you want them; the main result is the three signs above.</p>" +
        "</details>";

      resultsEl.classList.remove("hidden");
      resultsEl.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      console.error(err);
      showError("Something went wrong while calculating: " + ((err && err.message) || String(err)) + ". Your entries are still here — you can fix them and try again.");
    } finally {
      calculating = false;
      if (calculateBtn) calculateBtn.disabled = false;
    }
  }

  function clearForm() {
    selectedPlace = null;
    if (placeChip) {
      placeChip.classList.remove("show");
      placeChip.innerHTML = "";
    }
    hidePlaceList();
    if (resultsList) resultsList._items = [];
    if (timeEl) timeEl.disabled = false;
    showError("");
    if (resultsEl) {
      resultsEl.classList.add("hidden");
      resultsEl.innerHTML = "";
    }
    form.reset();
    if (timeEl) timeEl.disabled = false;
  }

  form.addEventListener("submit", function (e) {
    if (e && e.preventDefault) e.preventDefault();
    calculateSigns(e);
  });
  calculateBtn.addEventListener("click", function (e) {
    calculateSigns(e);
  });
  if (clearBtn) {
    clearBtn.addEventListener("click", function (e) {
      if (e && e.preventDefault) e.preventDefault();
      clearForm();
    });
  }

  form.addEventListener("keydown", function (e) {
    if (!e || e.key !== "Enter") return;
    const t = e.target;
    if (!t) return;
    if (t.tagName === "TEXTAREA") return;
    if (t.tagName === "BUTTON") return;
    if (t === placeEl) return; // handled by the place field listener
    if (t.closest && t.closest("details.about, details.more")) return;
    e.preventDefault();
    calculateSigns(e);
  });

  window.calculateSigns = calculateSigns;

  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register("./sw.js").catch(function () {});
  }
})();
