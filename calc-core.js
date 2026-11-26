/**
 * Birth-chart calculation core (Western tropical zodiac).
 * Works in Node (require astronomy-engine) and in the browser (global Astronomy).
 */
(function (root, factory) {
  var Astronomy = (root && root.Astronomy) || (typeof window !== "undefined" && window.Astronomy);
  var api;
  if (Astronomy) {
    api = factory(Astronomy);
  } else if (typeof module === "object" && module.exports) {
    api = factory(require("./astronomy.js"));
  } else {
    throw new Error("The astronomy library failed to load.");
  }
  if (root) root.SignCalc = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof self !== "undefined" ? self : this, function (Astronomy) {
  const SIGNS = [
    { name: "Aries", glyph: "♈", element: "Fire", modality: "Cardinal",
      blurb: "Bold, direct, and ready to start something new." },
    { name: "Taurus", glyph: "♉", element: "Earth", modality: "Fixed",
      blurb: "Steady, practical, and drawn to what feels lasting and comfortable." },
    { name: "Gemini", glyph: "♊", element: "Air", modality: "Mutable",
      blurb: "Curious, quick-minded, and happiest when there's something to learn or talk about." },
    { name: "Cancer", glyph: "♋", element: "Water", modality: "Cardinal",
      blurb: "Caring, protective, and closely tuned to home, family, and feeling." },
    { name: "Leo", glyph: "♌", element: "Fire", modality: "Fixed",
      blurb: "Warm, expressive, and at home when there's room to shine and create." },
    { name: "Virgo", glyph: "♍", element: "Earth", modality: "Mutable",
      blurb: "Thoughtful, precise, and drawn to being useful and getting the details right." },
    { name: "Libra", glyph: "♎", element: "Air", modality: "Cardinal",
      blurb: "Fair-minded, people-oriented, and looking for balance and beauty." },
    { name: "Scorpio", glyph: "♏", element: "Water", modality: "Fixed",
      blurb: "Intense, loyal, and drawn to what's underneath the surface." },
    { name: "Sagittarius", glyph: "♐", element: "Fire", modality: "Mutable",
      blurb: "Outgoing, restless, and hungry for big ideas, travel, and meaning." },
    { name: "Capricorn", glyph: "♑", element: "Earth", modality: "Cardinal",
      blurb: "Ambitious, patient, and built for long-term goals and responsibility." },
    { name: "Aquarius", glyph: "♒", element: "Air", modality: "Fixed",
      blurb: "Independent, original, and interested in people, ideas, and the bigger picture." },
    { name: "Pisces", glyph: "♓", element: "Water", modality: "Mutable",
      blurb: "Imaginative, sensitive, and moved by empathy, art, and the unseen." }
  ];

  const PLANETS = [
    { id: "Mercury", label: "Mercury" },
    { id: "Venus", label: "Venus" },
    { id: "Mars", label: "Mars" },
    { id: "Jupiter", label: "Jupiter" },
    { id: "Saturn", label: "Saturn" },
    { id: "Uranus", label: "Uranus" },
    { id: "Neptune", label: "Neptune" },
    { id: "Pluto", label: "Pluto" }
  ];

  function wrap360(x) {
    return ((x % 360) + 360) % 360;
  }

  function wrap24(x) {
    return ((x % 24) + 24) % 24;
  }

  function lonToPlacement(lon) {
    const L = wrap360(lon);
    const idx = Math.floor(L / 30) % 12;
    const degIn = L - idx * 30;
    const deg = Math.floor(degIn);
    let minutes = Math.round((degIn - deg) * 60);
    let outDeg = deg;
    let outIdx = idx;
    if (minutes === 60) {
      minutes = 0;
      outDeg += 1;
      if (outDeg === 30) {
        outDeg = 0;
        outIdx = (idx + 1) % 12;
      }
    }
    const sign = SIGNS[outIdx];
    const towardPrev = degIn < 1;
    const towardNext = degIn >= 29;
    return {
      lon: L,
      signIndex: outIdx,
      sign: sign.name,
      glyph: sign.glyph,
      element: sign.element,
      modality: sign.modality,
      blurb: sign.blurb,
      deg: outDeg,
      minute: minutes,
      degInSign: degIn,
      nearCusp: towardPrev || towardNext,
      cuspNeighbor: towardPrev ? SIGNS[(outIdx + 11) % 12].name : towardNext ? SIGNS[(outIdx + 1) % 12].name : null,
      label: outDeg + "°" + String(minutes).padStart(2, "0") + "′ " + sign.name
    };
  }

  function formatOffset(offsetMs) {
    const sign = offsetMs >= 0 ? "+" : "−";
    const abs = Math.abs(offsetMs);
    const h = Math.floor(abs / 3600000);
    const m = Math.round((abs % 3600000) / 60000);
    if (m === 0) return "UTC" + sign + h;
    return "UTC" + sign + h + ":" + String(m).padStart(2, "0");
  }

  function getTimeZoneOffsetMs(utcMs, timeZone) {
    const dtf = new Intl.DateTimeFormat("en-US", {
      timeZone: timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
      era: "short"
    });
    const bag = {};
    for (const p of dtf.formatToParts(new Date(utcMs))) {
      if (p.type !== "literal") bag[p.type] = p.value;
    }
    let year = parseInt(bag.year, 10);
    if (bag.era && String(bag.era).charAt(0) === "B") {
      year = 1 - year;
    }
    const asUtc = Date.UTC(
      year,
      parseInt(bag.month, 10) - 1,
      parseInt(bag.day, 10),
      parseInt(bag.hour, 10),
      parseInt(bag.minute, 10),
      parseInt(bag.second, 10)
    );
    return asUtc - utcMs;
  }

  function localPartsMatch(utcMs, timeZone, y, mo, d, h, mi, s) {
    const dtf = new Intl.DateTimeFormat("en-US", {
      timeZone: timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
      era: "short"
    });
    const bag = {};
    for (const p of dtf.formatToParts(new Date(utcMs))) {
      if (p.type !== "literal") bag[p.type] = p.value;
    }
    let year = parseInt(bag.year, 10);
    if (bag.era && String(bag.era).charAt(0) === "B") year = 1 - year;
    return (
      year === y &&
      parseInt(bag.month, 10) === mo &&
      parseInt(bag.day, 10) === d &&
      parseInt(bag.hour, 10) === h &&
      parseInt(bag.minute, 10) === mi &&
      parseInt(bag.second, 10) === s
    );
  }

  /**
   * Convert a civil local time in an IANA zone to a UTC Date.
   * Warns on DST spring-forward gaps and fall-back repeats.
   */
  function ianaLocalToUtc(y, mo, d, h, mi, s, timeZone) {
    const desired = Date.UTC(y, mo - 1, d, h, mi, s);
    const candidates = [];
    const seen = new Set();
    const probes = [desired, desired - 4 * 3600000, desired + 4 * 3600000];
    // Iterate to convergence from each probe, then collect matches
    for (const probe of probes) {
      let utcGuess = probe;
      for (let i = 0; i < 4; i++) {
        const off = getTimeZoneOffsetMs(utcGuess, timeZone);
        utcGuess = desired - off;
      }
      const off = getTimeZoneOffsetMs(utcGuess, timeZone);
      if (seen.has(off)) continue;
      seen.add(off);
      const utc = desired - off;
      if (localPartsMatch(utc, timeZone, y, mo, d, h, mi, s)) {
        candidates.push({ utcMs: utc, offsetMs: off });
      }
    }
    // Also directly try the first-pass offsets around the desired instant
    for (const delta of [-3, -2, -1, 0, 1, 2, 3].map((h) => h * 3600000)) {
      const off = getTimeZoneOffsetMs(desired + delta, timeZone);
      if (seen.has(off)) continue;
      seen.add(off);
      const utc = desired - off;
      if (localPartsMatch(utc, timeZone, y, mo, d, h, mi, s)) {
        candidates.push({ utcMs: utc, offsetMs: off });
      }
    }
    candidates.sort((a, b) => a.utcMs - b.utcMs);
    // Unique by utcMs
    const uniq = [];
    const seenUtc = new Set();
    for (const c of candidates) {
      if (seenUtc.has(c.utcMs)) continue;
      seenUtc.add(c.utcMs);
      uniq.push(c);
    }

    if (uniq.length === 0) {
      // Nonexistent local time (spring forward). Snap to the next valid instant.
      const offAfter = getTimeZoneOffsetMs(desired + 2 * 3600000, timeZone);
      const guess = desired - offAfter;
      // Advance until the formatted local time is at or after the requested time on the same or next civil slot
      let snapped = guess;
      // Find the first valid local time after the gap by walking forward 15 minutes of UTC
      for (let step = 0; step <= 4 * 3600000; step += 60000) {
        const tryMs = guess + step;
        // Any valid mapping is fine; pick the earliest local time after the gap
        // Compare by reconstituting
        snapped = tryMs;
        // Stop at first moment whose local time is past the requested clock
        const off = getTimeZoneOffsetMs(tryMs, timeZone);
        const localEquiv = tryMs + off;
        if (localEquiv >= desired) {
          snapped = tryMs;
          break;
        }
      }
      return {
        date: new Date(snapped),
        offsetMs: getTimeZoneOffsetMs(snapped, timeZone),
        warning: "nonexistent",
        message:
          "That clock time did not exist here because the clocks sprang forward for daylight saving. The next valid time was used instead."
      };
    }
    if (uniq.length > 1) {
      return {
        date: new Date(uniq[0].utcMs),
        offsetMs: uniq[0].offsetMs,
        warning: "ambiguous",
        message:
          "That clock time happened twice here when the clocks fell back. The earlier occurrence was used.",
        alternatives: uniq
      };
    }
    return { date: new Date(uniq[0].utcMs), offsetMs: uniq[0].offsetMs, warning: null, message: null };
  }

  function lmtToUtc(y, mo, d, h, mi, s, lonDeg) {
    const localAsUtc = Date.UTC(y, mo - 1, d, h, mi, s);
    const offsetMs = (lonDeg / 15) * 3600000;
    const utcMs = localAsUtc - offsetMs;
    return { date: new Date(utcMs), offsetMs: offsetMs, warning: null, message: null, mode: "lmt" };
  }

  function eclipticLongitude(bodyName, date) {
    if (bodyName === "Sun") return wrap360(Astronomy.SunPosition(date).elon);
    if (bodyName === "Moon") return wrap360(Astronomy.EclipticGeoMoon(date).lon);
    const vec = Astronomy.GeoVector(Astronomy.Body[bodyName], date, true);
    return wrap360(Astronomy.Ecliptic(vec).elon);
  }

  function ramcDegrees(date, lonDeg) {
    const gast = Astronomy.SiderealTime(date); // hours
    return wrap360(wrap24(gast + lonDeg / 15) * 15);
  }

  function trueObliquity(date) {
    return Astronomy.e_tilt(Astronomy.MakeTime(date)).tobl;
  }

  function ascendantLon(date, lonDeg, latDeg) {
    if (!isFinite(latDeg) || Math.abs(latDeg) >= 89.9) {
      return { lon: null, error: "Latitude must be between 89.9°S and 89.9°N." };
    }
    const ramc = ramcDegrees(date, lonDeg);
    const eps = trueObliquity(date);
    const ramcR = (ramc * Math.PI) / 180;
    const latR = (latDeg * Math.PI) / 180;
    const epsR = (eps * Math.PI) / 180;
    const y = Math.cos(ramcR);
    const x = -(Math.sin(ramcR) * Math.cos(epsR) + Math.tan(latR) * Math.sin(epsR));
    const lon = wrap360((Math.atan2(y, x) * 180) / Math.PI);
    return { lon: lon, ramc: ramc, obliquity: eps, gast: Astronomy.SiderealTime(date) };
  }

  function midheavenLon(date, lonDeg) {
    const ramc = ramcDegrees(date, lonDeg) * Math.PI / 180;
    const eps = trueObliquity(date) * Math.PI / 180;
    const y = Math.sin(ramc);
    const x = Math.cos(ramc) * Math.cos(eps);
    return wrap360((Math.atan2(y, x) * 180) / Math.PI);
  }

  function moonSignChange(dayStartUtc, dayEndUtc) {
    const startLon = eclipticLongitude("Moon", dayStartUtc);
    const endLon = eclipticLongitude("Moon", dayEndUtc);
    const startSign = Math.floor(wrap360(startLon) / 30);
    const endSign = Math.floor(wrap360(endLon) / 30);
    if (startSign === endSign) {
      return { changed: false, from: SIGNS[startSign], to: SIGNS[endSign] };
    }
    // Bisection for the crossing time (moon moves ~13°/day, one sign change is typical; handle two just in case)
    const changes = [];
    let lo = dayStartUtc.getTime();
    let hi = dayEndUtc.getTime();
    let loSign = startSign;
    // If more than one change, sample hourly
    const hourMs = 3600000;
    let prevT = lo;
    let prevSign = startSign;
    for (let t = lo + hourMs; t <= hi + 1; t += hourMs) {
      const tt = Math.min(t, hi);
      const s = Math.floor(wrap360(eclipticLongitude("Moon", new Date(tt))) / 30);
      if (s !== prevSign) {
        let a = prevT, b = tt, aSign = prevSign;
        for (let i = 0; i < 24; i++) {
          const mid = Math.floor((a + b) / 2);
          const ms = Math.floor(wrap360(eclipticLongitude("Moon", new Date(mid))) / 30);
          if (ms === aSign) a = mid;
          else b = mid;
        }
        changes.push({
          at: new Date(b),
          from: SIGNS[prevSign],
          to: SIGNS[s]
        });
      }
      prevT = tt;
      prevSign = s;
    }
    return { changed: changes.length > 0, changes: changes, from: SIGNS[startSign], to: SIGNS[endSign] };
  }

  function computeChart(date, lonDeg, latDeg, opts) {
    opts = opts || {};
    const sun = lonToPlacement(eclipticLongitude("Sun", date));
    const moon = lonToPlacement(eclipticLongitude("Moon", date));
    const warnings = [];
    let rising = null;
    let mc = null;
    if (opts.unknownTime) {
      // no rising
    } else {
      const asc = ascendantLon(date, lonDeg, latDeg);
      if (asc.error) {
        warnings.push(asc.error);
      } else {
        rising = lonToPlacement(asc.lon);
        rising.ramc = asc.ramc;
        rising.obliquity = asc.obliquity;
        rising.gast = asc.gast;
        mc = lonToPlacement(midheavenLon(date, lonDeg));
        // 15-minute sensitivity
        const before = new Date(date.getTime() - 15 * 60000);
        const after = new Date(date.getTime() + 15 * 60000);
        const b = lonToPlacement(ascendantLon(before, lonDeg, latDeg).lon);
        const a = lonToPlacement(ascendantLon(after, lonDeg, latDeg).lon);
        if (b.sign !== rising.sign || a.sign !== rising.sign) {
          rising.timeSensitive = true;
          const parts = [];
          if (b.sign !== rising.sign) parts.push("about 15 minutes earlier it would be " + b.sign);
          if (a.sign !== rising.sign) parts.push("about 15 minutes later it would be " + a.sign);
          rising.timeSensitiveMessage =
            "The Rising sign would change within about 15 minutes of this time, so it is sensitive to small timing errors (" +
            parts.join("; ") +
            ").";
        }
      }
    }
    const planets = PLANETS.map(function (p) {
      return Object.assign({ id: p.id, label: p.label }, lonToPlacement(eclipticLongitude(p.id, date)));
    });
    return { sun: sun, moon: moon, rising: rising, midheaven: mc, planets: planets, warnings: warnings, date: date };
  }

  return {
    SIGNS: SIGNS,
    PLANETS: PLANETS,
    wrap360: wrap360,
    lonToPlacement: lonToPlacement,
    formatOffset: formatOffset,
    getTimeZoneOffsetMs: getTimeZoneOffsetMs,
    ianaLocalToUtc: ianaLocalToUtc,
    lmtToUtc: lmtToUtc,
    eclipticLongitude: eclipticLongitude,
    ramcDegrees: ramcDegrees,
    trueObliquity: trueObliquity,
    ascendantLon: ascendantLon,
    midheavenLon: midheavenLon,
    moonSignChange: moonSignChange,
    computeChart: computeChart
  };
});
