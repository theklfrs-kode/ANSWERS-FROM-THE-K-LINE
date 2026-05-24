const STOCKWELL = { lat: 51.4725, lon: -0.1222 };
const MATHEW = { lat: 53.4061, lon: -2.9876 };
const HISTORY_KEY = "answers-from-the-k-line-history";

const $ = id => document.getElementById(id);

let position = null;
let lastAnswer = "";
let history = loadHistory();

renderHistory();

$("locateBtn").addEventListener("click", locate);
$("askBtn").addEventListener("click", ask);
$("copyBtn").addEventListener("click", copyAnswer);

function locate() {
  if (!navigator.geolocation) {
    $("status").textContent = "GPS NOT AVAILABLE";
    return;
  }

  $("status").textContent = "LISTENING FOR POSITION";

  navigator.geolocation.getCurrentPosition(
    pos => {
      position = {
        lat: pos.coords.latitude,
        lon: pos.coords.longitude
      };
      $("status").textContent = "GPS ADDED TO THE RITE";
      updatePositionReadout();
    },
    err => {
      $("status").textContent = "GPS REFUSED";
      $("interpretation").textContent = "iPhone note: GPS requires HTTPS. Use GitHub Pages.";
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 }
  );
}

function ask() {
  const q = $("question").value.trim();

  if (!q) {
    $("status").textContent = "QUESTION REQUIRED";
    return;
  }

  const now = new Date();
  const seed = makeSeed(q, now, position);
  const doctrineIndex = seed % window.K_LINE_DOCTRINES.length;
  const verdictIndex = Math.floor(seed / 23) % window.K_LINE_VERDICTS.length;
  const certainty = certaintyFromSeed(seed, position);

  const verdict = window.K_LINE_VERDICTS[verdictIndex];
  const doctrine = window.K_LINE_DOCTRINES[doctrineIndex];

  $("answer").textContent = verdict;
  $("doctrineNo").textContent = `${doctrineIndex + 1}/23`;
  $("certainty").textContent = `${certainty}%`;
  $("explanation").textContent = doctrine;
  $("status").textContent = "THE LINE HAS SPOKEN";

  const interpretation = makeInterpretation(q, doctrine, certainty, position);
  $("interpretation").textContent = interpretation;

  lastAnswer = `Question: ${q}\nAnswer: ${verdict}\nDoctrine ${doctrineIndex + 1}/23: ${doctrine}\nCertainty: ${certainty}%\n${positionSummary()}`;

  history.push(`${now.toLocaleString()} — ${verdict} — “${q}”`);
  history = history.slice(-12);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  renderHistory();

  pulse(certainty);
}

function updatePositionReadout() {
  if (!position) return;

  const nearest = nearestPointOnSegment(position, STOCKWELL, MATHEW);
  const miles = haversine(position, nearest) * 0.621371;
  const bearing = bearingTo(position, nearest);

  $("distance").textContent = formatDistance(miles);
  $("bearing").textContent = miles < 0.03 ? "ON LINE" : `${Math.round(bearing)}°`;
}

function makeInterpretation(question, doctrine, certainty, pos) {
  let text = `The line answers through Doctrine: “${doctrine}” `;

  if (pos) {
    const nearest = nearestPointOnSegment(pos, STOCKWELL, MATHEW);
    const miles = haversine(pos, nearest) * 0.621371;

    if (miles <= 0.023) text += "You are in direct alignment, so the answer is dangerously overcharged.";
    else if (miles <= 2.3) text += "You are within the sacred 2.3 mile corridor, so the answer may be used in field conditions.";
    else if (miles <= 23) text += "You are in the outer hum. Treat the answer as provisional but alive.";
    else text += "You are distant from the corridor. The answer arrives through static.";
  } else {
    text += "No GPS was included, so the answer is untethered and therefore more poetic than enforceable.";
  }

  if (certainty < 30) text += " Certainty is low. This may be a refusal wearing a mask.";
  else if (certainty > 80) text += " Certainty is high. Beware of anything that feels this aligned.";
  else text += " Certainty is moderate. The ambiguity is probably the point.";

  return text;
}

function makeSeed(q, now, pos) {
  let s = 0;

  for (let i = 0; i < q.length; i++) {
    s += q.charCodeAt(i) * (i + 23);
  }

  s += now.getDate() * 23;
  s += now.getHours() * 17;
  s += now.getMinutes() * 7;

  if (pos) {
    s += Math.round((pos.lat + 90) * 1000);
    s += Math.round((pos.lon + 180) * 1000);
  }

  return Math.abs(s);
}

function certaintyFromSeed(seed, pos) {
  let c = 23 + (seed % 70);

  if (pos) {
    const nearest = nearestPointOnSegment(pos, STOCKWELL, MATHEW);
    const miles = haversine(pos, nearest) * 0.621371;
    c += Math.max(0, 23 - miles) * 0.7;
  }

  return Math.max(1, Math.min(99, Math.round(c)));
}

function positionSummary() {
  if (!position) return "GPS: not included.";

  const nearest = nearestPointOnSegment(position, STOCKWELL, MATHEW);
  const miles = haversine(position, nearest) * 0.621371;
  const bearing = bearingTo(position, nearest);

  return `GPS: ${formatDistance(miles)} from THE K-LINE, bearing ${Math.round(bearing)}°.`;
}

function copyAnswer() {
  if (!lastAnswer) {
    $("status").textContent = "NO ANSWER TO COPY";
    return;
  }

  navigator.clipboard.writeText(lastAnswer)
    .then(() => $("status").textContent = "ANSWER COPIED")
    .catch(() => $("status").textContent = "COPY FAILED");
}

function renderHistory() {
  const ul = $("history");
  ul.innerHTML = "";

  if (!history.length) {
    const li = document.createElement("li");
    li.textContent = "No transmissions yet.";
    ul.appendChild(li);
    return;
  }

  history.slice().reverse().forEach(h => {
    const li = document.createElement("li");
    li.textContent = h;
    ul.appendChild(li);
  });
}

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch(e) {
    return [];
  }
}

function pulse(certainty) {
  if (!navigator.vibrate) return;

  if (certainty > 80) navigator.vibrate([80,40,80,40,160]);
  else navigator.vibrate([80]);
}

function nearestPointOnSegment(p, a, b) {
  const lat0 = (a.lat + b.lat + p.lat) / 3 * Math.PI/180;
  const ax = a.lon * Math.cos(lat0), ay = a.lat;
  const bx = b.lon * Math.cos(lat0), by = b.lat;
  const px = p.lon * Math.cos(lat0), py = p.lat;
  const abx = bx - ax, aby = by - ay;
  const apx = px - ax, apy = py - ay;
  let t = (apx*abx + apy*aby) / (abx*abx + aby*aby);
  t = Math.max(0, Math.min(1, t));
  const x = ax + t*abx;
  const y = ay + t*aby;
  return { lat: y, lon: x / Math.cos(lat0), t };
}

function haversine(a, b) {
  const R = 6371;
  const dLat = deg(b.lat - a.lat);
  const dLon = deg(b.lon - a.lon);
  const lat1 = deg(a.lat), lat2 = deg(b.lat);
  const h = Math.sin(dLat/2)**2 + Math.cos(lat1)*Math.cos(lat2)*Math.sin(dLon/2)**2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function bearingTo(a, b) {
  const lat1 = deg(a.lat), lat2 = deg(b.lat), dLon = deg(b.lon - a.lon);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1)*Math.sin(lat2) - Math.sin(lat1)*Math.cos(lat2)*Math.cos(dLon);
  return (Math.atan2(y, x) * 180/Math.PI + 360) % 360;
}

function deg(n){ return n * Math.PI / 180; }

function formatDistance(miles) {
  if (miles < 0.1) return `${Math.round(miles * 5280)} ft`;
  if (miles < 10) return `${miles.toFixed(2)} miles`;
  return `${Math.round(miles)} miles`;
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(()=>{}));
}
