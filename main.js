 // ==UserScript==
 // @name         GeoFS Traffic Monitor
 // @namespace    https://github.com/
 // @version      1.4.1
 // @description  Advanced multiplayer traffic radar for GeoFS
 // @author       Silver-Albini
 // @match        https://www.geo-fs.com/*
 // @match        https://geo-fs.com/*
 // @match        https://*.geo-fs.com/*
 // @grant        unsafeWindow
 // @run-at       document-idle
 // ==/UserScript==

 (() => {
     'use strict';

     if (document.getElementById('gtm-panel')) return;

     const CONFIG = {
         radarRange: 20,
         listRange: 50,
         updateInterval: 1000,
         warningDistance: 5,
         warningsEnabled: true,
         theme: 'dark',
         followAircraft: false
     };

     const STORAGE_KEY = 'gtm-window-position';
     const SETTINGS_KEY = 'gtm-settings-v14';

     function loadSettings() {
         try {
             const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY));
             if (!saved) return;

             CONFIG.radarRange = [10, 20, 50, 100].includes(saved.radarRange)
                 ? saved.radarRange : 20;
             CONFIG.warningDistance = [2, 5, 10, 15].includes(saved.warningDistance)
                 ? saved.warningDistance : 5;
             CONFIG.warningsEnabled = saved.warningsEnabled !== false;
             CONFIG.theme = saved.theme === 'light' ? 'light' : 'dark';
         } catch (e) {
             console.warn('[GTM] Could not load settings.');
         }
     }

     function saveSettings() {
         try {
             localStorage.setItem(SETTINGS_KEY, JSON.stringify({
                 radarRange: CONFIG.radarRange,
                 warningDistance: CONFIG.warningDistance,
                 warningsEnabled: CONFIG.warningsEnabled,
                 theme: CONFIG.theme
             }));
         } catch (e) {
             console.warn('[GTM] Could not save settings.');
         }
     }

     loadSettings();

     const panel = document.createElement('div');
     panel.id = 'gtm-panel';

     panel.innerHTML = `
         <div id="gtm-header">
             <span>✈ TRAFFIC MONITOR</span>
             <div>
                 <button id="gtm-settings-btn" title="Settings">⚙</button>
                 <button id="gtm-min" title="Minimize">−</button>
                 <button id="gtm-close" title="Close">×</button>
             </div>
         </div>

         <div id="gtm-content">
             <div id="gtm-dashboard">
                 <div class="gtm-topline">
                     <span>RADAR RANGE</span>
                     <span id="gtm-current-range">20 NM</span>
                 </div>

                 <div class="gtm-radar-wrap">
                     <canvas id="gtm-radar" width="300" height="300"></canvas>
                 </div>

                 <div id="gtm-status">CONNECTING...</div>
                 <div id="gtm-warning"></div>
                 <div id="gtm-count">0 AIRCRAFT</div>
                 <div id="gtm-list"></div>
                 <div id="gtm-details"></div>

                 <div id="gtm-footer">
                     NORTH-UP RADAR · NM / FT / KTS
                 </div>
             </div>

             <div id="gtm-settings" style="display:none">
                 <div class="gtm-settings-title">SETTINGS</div>

                 <label class="gtm-setting">
                     <span>Radar range</span>
                     <select id="gtm-range">
                         <option value="10">10 NM</option>
                         <option value="20">20 NM</option>
                         <option value="50">50 NM</option>
                         <option value="100">100 NM</option>
                     </select>
                 </label>

                 <label class="gtm-setting">
                     <span>Theme</span>
                     <select id="gtm-theme">
                         <option value="dark">Dark</option>
                         <option value="light">Light</option>
                     </select>
                 </label>

                 <label class="gtm-setting">
                     <span>Traffic warnings</span>
                     <input type="checkbox" id="gtm-warnings">
                 </label>

                 <label class="gtm-setting">
                     <span>Warning distance</span>
                     <select id="gtm-warning-distance">
                         <option value="2">2 NM</option>
                         <option value="5">5 NM</option>
                         <option value="10">10 NM</option>
                         <option value="15">15 NM</option>
                     </select>
                 </label>

                 <div class="gtm-settings-note">
                     Warnings are suppressed for aircraft GeoFS identifies as being on the ground.
                 </div>

                 <button id="gtm-settings-back" class="gtm-action">
                     ← BACK TO RADAR
                 </button>
             </div>
         </div>
     `;

     const style = document.createElement('style');

     style.textContent = `
         #gtm-panel {
             --bg:#101820;
             --header:#192936;
             --surface:#1b2b38;
             --hover:#293d4e;
             --border:#34495e;
             --text:#e8eef5;
             --muted:#8da6b9;
             --green:#65d6a0;
             position:fixed;
             top:100px;
             right:25px;
             width:310px;
             background:var(--bg);
             color:var(--text);
             border:1px solid var(--border);
             border-radius:12px;
             z-index:999999;
             font:12px Arial,sans-serif;
             box-shadow:0 5px 25px #0009;
             overflow:hidden;
         }

         #gtm-panel.light {
             --bg:#edf2f5;
             --header:#d7e2e9;
             --surface:#fff;
             --hover:#dce8ee;
             --border:#b6c6d0;
             --text:#172b3a;
             --muted:#526a7a;
             --green:#168653;
         }

         #gtm-panel * { box-sizing:border-box; }

         #gtm-header {
             padding:12px;
             background:var(--header);
             display:flex;
             justify-content:space-between;
             align-items:center;
             cursor:move;
             font-weight:bold;
             font-size:15px;
         }

         #gtm-header button {
             background:var(--border);
             color:var(--text);
             border:0;
             border-radius:4px;
             cursor:pointer;
             margin-left:4px;
             width:27px;
             height:25px;
             font-size:16px;
         }

         #gtm-settings-btn {
             transition:transform 0.35s ease;
         }

         #gtm-settings-btn.rotated {
             transform:rotate(90deg);
         }

         #gtm-content {
             padding:10px;
             text-align:center;
         }

         .gtm-topline {
             display:flex;
             justify-content:space-between;
             margin-bottom:8px;
             color:var(--muted);
             font-size:10px;
         }

         #gtm-current-range {
             color:var(--green);
             font-weight:bold;
         }

         .gtm-radar-wrap {
             display:flex;
             justify-content:center;
         }

         #gtm-radar {
             width:220px;
             height:220px;
             background:#0b211a;
             border-radius:50%;
             border:1px solid #36a879;
         }

         #gtm-status {
             margin:10px 0 5px;
             color:var(--green);
             font-weight:bold;
             font-size:13px;
         }

         #gtm-warning {
             display:none;
             padding:7px;
             margin:5px 0;
             background:#672b2b;
             color:white;
             border-radius:5px;
             font-weight:bold;
             line-height:1.4;
         }

         #gtm-count {
             text-align:left;
             color:var(--muted);
             font-size:10px;
             padding-bottom:7px;
             border-bottom:1px solid var(--border);
         }

         #gtm-list {
             text-align:left;
             max-height:112px;
             min-height:48px;
             overflow-y:auto;
         }

         .gtm-aircraft {
             padding:8px;
             margin-top:5px;
             background:var(--surface);
             border-radius:5px;
             display:flex;
             justify-content:space-between;
             gap:5px;
             cursor:pointer;
         }

         .gtm-aircraft:hover { background:var(--hover); }

         .gtm-name {
             overflow:hidden;
             text-overflow:ellipsis;
             white-space:nowrap;
             min-width:0;
             line-height:1.6;
         }

         .gtm-distance {
             color:var(--green);
             white-space:nowrap;
             font-weight:bold;
         }

         .gtm-empty {
             color:var(--muted);
             text-align:center;
             padding:13px;
         }

         #gtm-details {
             display:none;
             height:145px;
             margin-top:5px;
             padding:7px;
             background:var(--header);
             border-radius:5px;
             text-align:left;
             overflow-y:auto;
         }

         #gtm-details.active { display:block; }

         .gtm-detail-header {
             display:flex;
             justify-content:space-between;
             align-items:center;
             margin-bottom:5px;
             color:var(--green);
             font-weight:bold;
         }

         .gtm-back {
             background:var(--border);
             color:var(--text);
             border:0;
             border-radius:4px;
             padding:4px 8px;
             cursor:pointer;
             font-size:10px;
         }

         .gtm-detail-line {
             display:flex;
             justify-content:space-between;
             gap:8px;
             padding:3px 0;
             border-bottom:1px solid var(--border);
             font-size:11px;
         }

         .gtm-detail-line span:last-child {
             color:var(--text);
             text-align:right;
             overflow-wrap:anywhere;
         }

         .gtm-follow {
             width:100%;
             margin-top:6px;
             padding:6px;
             background:#236a4c;
             color:white;
             border:0;
             border-radius:4px;
             cursor:pointer;
             font-weight:bold;
             font-size:10px;
         }

         .gtm-follow.active { background:#a56a20; }

         #gtm-footer {
             color:var(--muted);
             font-size:10px;
             margin-top:12px;
         }

         #gtm-panel.minimized { width:220px; }
         #gtm-panel.minimized #gtm-content { display:none; }

         .gtm-settings-title {
             color:var(--green);
             font-weight:bold;
             font-size:14px;
             margin:5px 0 15px;
         }

         .gtm-setting {
             display:flex;
             justify-content:space-between;
             align-items:center;
             gap:10px;
             padding:10px 3px;
             border-bottom:1px solid var(--border);
             color:var(--text);
             text-align:left;
         }

         .gtm-setting select {
             background:var(--header);
             color:var(--text);
             border:1px solid var(--border);
             padding:5px;
             border-radius:4px;
         }

         .gtm-setting input { accent-color:#36a879; }

         .gtm-settings-note {
             color:var(--muted);
             font-size:10px;
             line-height:1.5;
             margin:12px 0;
         }

         .gtm-action {
             width:100%;
             padding:9px;
             border:0;
             border-radius:5px;
             background:#236a4c;
             color:white;
             font-weight:bold;
             cursor:pointer;
         }
     `;

     document.head.appendChild(style);
     document.body.appendChild(panel);

     const $ = selector => panel.querySelector(selector);
     const canvas = $('#gtm-radar');
     const ctx = canvas.getContext('2d');

     const aircraftHistory = new Map();

     let currentAircraft = [];
     let ownPosition = null;
     let selectedAircraftId = null;
     let followingAircraftId = null;
     let dragging = false;
     let offsetX = 0;
     let offsetY = 0;
     let updateTimer = null;

     // Restore window position

     try {
         const saved = JSON.parse(
             unsafeWindow.sessionStorage.getItem(STORAGE_KEY)
         );

         if (saved && Number.isFinite(saved.left) &&
             Number.isFinite(saved.top)) {
             panel.style.left = saved.left + 'px';
             panel.style.top = saved.top + 'px';
             panel.style.right = 'auto';
         }
     } catch (e) {
         console.warn('[GTM] Could not restore window position.');
     }

     function applyTheme() {
         panel.classList.toggle('light', CONFIG.theme === 'light');
     }

     applyTheme();

     function distanceNm(a, b) {
         const R = 3440.065;
         const rad = Math.PI / 180;
         const dLat = (b.lat - a.lat) * rad;
         const dLon = (b.lon - a.lon) * rad;

         const x =
             Math.sin(dLat / 2) ** 2 +
             Math.cos(a.lat * rad) *
             Math.cos(b.lat * rad) *
             Math.sin(dLon / 2) ** 2;

         return 2 * R * Math.asin(Math.sqrt(x));
     }

     function getBearing(a, b) {
         const rad = Math.PI / 180;
         const lat1 = a.lat * rad;
         const lat2 = b.lat * rad;
         const dLon = (b.lon - a.lon) * rad;

         const y = Math.sin(dLon) * Math.cos(lat2);
         const x =
             Math.cos(lat1) * Math.sin(lat2) -
             Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);

         return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
     }

     function calculateMotion(id, position) {
         const now = Date.now();
         const previous = aircraftHistory.get(id);

         aircraftHistory.set(id, {
             lat:position.lat,
             lon:position.lon,
             time:now
         });

         if (!previous) return { heading:null, speed:null };

         const elapsed = (now - previous.time) / 3600000;
         if (elapsed <= 0) return { heading:null, speed:null };

         const distance = distanceNm(previous, position);

         if (distance < 0.002) {
             return { heading:null, speed:0 };
         }

         return {
             heading:Math.round(getBearing(previous, position)),
             speed:Math.round(distance / elapsed)
         };
     }

     function getCoordinates(user) {
         try {
             const coordinates =
                 typeof user.getCoordinates === 'function'
                     ? user.getCoordinates()
                     : user.currentInterpolatedCoord
                         || user.lastUpdate?.co
                         || user.referencePoint?.lla;

             if (!coordinates || coordinates.length < 3) return null;

             const lat = Number(coordinates[0]);
             const lon = Number(coordinates[1]);
             const altitude = Number(coordinates[2]);

             if (![lat, lon, altitude].every(Number.isFinite)) return null;

             return {
                 lat,
                 lon,
                 altitude:Math.round(altitude * 3.28084)
             };
         } catch {
             return null;
         }
     }

     // Check explicit GeoFS ground-state information

     function isOnGround(object) {
         if (!object) return false;

         const possibleFlags = [
             object.onGround,
             object.isOnGround,
             object.groundContact,
             object.gearOnGround,
             object.state?.onGround,
             object.lastUpdate?.onGround
         ];

         return possibleFlags.some(value =>
             value === true || value === 1
         );
     }

     function getAircraftType(user) {
         const values = [
             user.aircraftName,
             user.aircraftType,
             user.aircraft?.name,
             user.aircraft?.type,
             user.aircraft?.model,
             user.model,
             user.type
         ];

         const value = values.find(
             item => typeof item === 'string' && item.trim()
         );

         return value ? value.trim() : 'Unknown';
     }

     function getAircraftColor(distance) {
         if (distance <= 5) return '#ff6464';
         if (distance <= 10) return '#ffbd59';
         return '#55c8ff';
     }

     function plotPosition(origin, target, center, radius, range, color, size) {
         const distance = distanceNm(origin, target);
         if (distance > range) return null;

         const angle = getBearing(origin, target) * Math.PI / 180;
         const ratio = distance / range;

         const x = center + Math.sin(angle) * radius * ratio;
         const y = center - Math.cos(angle) * radius * ratio;

         ctx.fillStyle = color;
         ctx.beginPath();
         ctx.arc(x, y, size, 0, Math.PI * 2);
         ctx.fill();

         return {x, y};
     }

     function drawRadar(aircraft) {
         const center = 150;
         const radius = 125;
         const range = CONFIG.radarRange;

         ctx.clearRect(0, 0, 300, 300);
         ctx.strokeStyle = '#36a879';
         ctx.lineWidth = 1;

         [1/3, 2/3, 1].forEach(size => {
             ctx.beginPath();
             ctx.arc(center, center, radius * size, 0, Math.PI * 2);
             ctx.stroke();
         });

         ctx.beginPath();
         ctx.moveTo(center, 20);
         ctx.lineTo(center, 280);
         ctx.moveTo(20, center);
         ctx.lineTo(280, center);
         ctx.stroke();

         ctx.fillStyle = '#fff';
         ctx.font = '12px Arial';
         ctx.textAlign = 'center';
         ctx.fillText('N', center, 13);

         const selected = aircraft.find(a => a.id === followingAircraftId);
         const origin = selected && CONFIG.followAircraft
             ? selected.position
             : ownPosition;

         if (!origin) return;

         if (selected && CONFIG.followAircraft) {
             plotPosition(
                 origin, ownPosition, center, radius, range, '#f1d36b', 5
             );
         } else {
             ctx.fillStyle = '#f1d36b';
             ctx.beginPath();
             ctx.arc(center, center, 5, 0, Math.PI * 2);
             ctx.fill();
         }

         aircraft.forEach(a => {
             const point = plotPosition(
                 origin, a.position, center, radius, range,
                 getAircraftColor(a.distance), 4
             );

             if (!point) return;

             if (a.id === selectedAircraftId) {
                 ctx.strokeStyle = '#fff';
                 ctx.lineWidth = 2;
                 ctx.beginPath();
                 ctx.arc(point.x, point.y, 9, 0, Math.PI * 2);
                 ctx.stroke();
             }

             if (a.id === followingAircraftId && CONFIG.followAircraft) {
                 ctx.strokeStyle = '#f1d36b';
                 ctx.lineWidth = 2;
                 ctx.beginPath();
                 ctx.arc(point.x, point.y, 7, 0, Math.PI * 2);
                 ctx.stroke();
             }

             ctx.lineWidth = 1;
         });
     }

     function escapeHTML(value) {
         return String(value).replace(/[&<>"']/g, char => ({
             '&':'&amp;',
             '<':'&lt;',
             '>':'&gt;',
             '"':'&quot;',
             "'":'&#39;'
         })[char]);
     }

     function updateList(aircraft) {
         const list = $('#gtm-list');

         if (!aircraft.length) {
             list.innerHTML =
                 '<div class="gtm-empty">No aircraft within 50 NM.</div>';
             return;
         }

         list.innerHTML = aircraft.map(a => `
             <div class="gtm-aircraft" data-id="${escapeHTML(a.id)}">
                 <span class="gtm-name">
                     ✈ ${escapeHTML(a.callsign)}
                     <br>
                     ${a.altitude.toLocaleString('en-US')} ft
                 </span>
                 <span class="gtm-distance">
                     ${a.distance.toFixed(1)} NM
                 </span>
             </div>
         `).join('');
     }

     function showAircraftDetails(id) {
         const aircraft = currentAircraft.find(a => a.id === id);
         if (!aircraft) return;

         selectedAircraftId = id;
         $('#gtm-list').style.display = 'none';

         const details = $('#gtm-details');
         details.classList.add('active');

         const isFollowing =
             CONFIG.followAircraft && followingAircraftId === id;

         details.innerHTML = `
             <div class="gtm-detail-header">
                 <span>AIRCRAFT DETAILS</span>
                 <button class="gtm-back" id="gtm-back">← BACK</button>
             </div>

             <div class="gtm-detail-line">
                 <span>Callsign</span>
                 <span>${escapeHTML(aircraft.callsign)}</span>
             </div>

             <div class="gtm-detail-line">
                 <span>Aircraft type</span>
                 <span>${escapeHTML(aircraft.type)}</span>
             </div>

             <div class="gtm-detail-line">
                 <span>Distance</span>
                 <span>${aircraft.distance.toFixed(1)} NM</span>
             </div>

             <div class="gtm-detail-line">
                 <span>Altitude</span>
                 <span>${aircraft.altitude.toLocaleString('en-US')} ft</span>
             </div>

             <div class="gtm-detail-line">
                 <span>Ground Track</span>
                 <span>${aircraft.heading == null
                     ? '--' : aircraft.heading + '°'}</span>
             </div>

             <div class="gtm-detail-line">
                 <span>Ground Speed</span>
                 <span>${aircraft.speed == null
                     ? '--' : aircraft.speed + ' kts'}</span>
             </div>

             <button id="gtm-follow" class="gtm-follow ${isFollowing ? 'active' : ''}">
                 ${isFollowing ? 'STOP FOLLOWING' : 'FOLLOW AIRCRAFT'}
             </button>
         `;

         $('#gtm-back').onclick = closeDetails;

         $('#gtm-follow').onclick = () => {
             if (CONFIG.followAircraft && followingAircraftId === id) {
                 CONFIG.followAircraft = false;
                 followingAircraftId = null;
             } else {
                 CONFIG.followAircraft = true;
                 followingAircraftId = id;
             }

             showAircraftDetails(id);
             drawRadar(currentAircraft);
         };

         drawRadar(currentAircraft);
     }

     function closeDetails() {
         selectedAircraftId = null;
         $('#gtm-details').classList.remove('active');
         $('#gtm-details').innerHTML = '';
         $('#gtm-list').style.display = 'block';
         drawRadar(currentAircraft);
     }

     $('#gtm-list').addEventListener('click', event => {
         const row = event.target.closest('.gtm-aircraft');
         if (row) showAircraftDetails(row.dataset.id);
     });

     // Settings menu and icon animation

     function openSettings() {
         $('#gtm-dashboard').style.display = 'none';
         $('#gtm-settings').style.display = 'block';
         $('#gtm-settings-btn').classList.add('rotated');

         $('#gtm-range').value = CONFIG.radarRange;
         $('#gtm-theme').value = CONFIG.theme;
         $('#gtm-warnings').checked = CONFIG.warningsEnabled;
         $('#gtm-warning-distance').value = CONFIG.warningDistance;
     }

     function closeSettings() {
         $('#gtm-settings').style.display = 'none';
         $('#gtm-dashboard').style.display = 'block';
         $('#gtm-settings-btn').classList.remove('rotated');
     }

     $('#gtm-settings-btn').onclick = () => {
         if ($('#gtm-settings').style.display === 'none') {
             openSettings();
         } else {
             closeSettings();
         }
     };

     $('#gtm-settings-back').onclick = closeSettings;

     $('#gtm-range').addEventListener('change', event => {
         CONFIG.radarRange = Number(event.target.value);
         $('#gtm-current-range').textContent = CONFIG.radarRange + ' NM';
         saveSettings();
         drawRadar(currentAircraft);
     });

     $('#gtm-theme').addEventListener('change', event => {
         CONFIG.theme = event.target.value;
         applyTheme();
         saveSettings();
     });

     $('#gtm-warnings').addEventListener('change', event => {
         CONFIG.warningsEnabled = event.target.checked;
         saveSettings();
         updateWarnings(currentAircraft);
     });

     $('#gtm-warning-distance').addEventListener('change', event => {
         CONFIG.warningDistance = Number(event.target.value);
         saveSettings();
         updateWarnings(currentAircraft);
     });

     // Traffic warnings

     function updateWarnings(aircraft) {
         const warning = $('#gtm-warning');

         if (!CONFIG.warningsEnabled) {
             warning.style.display = 'none';
             warning.textContent = '';
             return;
         }

         const nearby = aircraft.filter(a =>
             a.distance <= CONFIG.warningDistance &&
             !a.onGround
         );

         if (!nearby.length) {
             warning.style.display = 'none';
             warning.textContent = '';
             return;
         }

         const closest = nearby[0];

         warning.style.display = 'block';
         warning.textContent =
             `⚠ TRAFFIC ALERT: ${closest.callsign} · ` +
             `${closest.distance.toFixed(1)} NM AWAY`;
     }

     // Read GeoFS multiplayer data

     function updateTraffic() {
         const game = unsafeWindow.geofs;

         const multiplayer =
             unsafeWindow.multiplayer || game?.multiplayer;

         const ownAircraft = game?.aircraft?.instance;

         if (!game || !ownAircraft) {
             $('#gtm-status').textContent = 'WAITING FOR GEOFS';
             return;
         }

         if (!multiplayer) {
             $('#gtm-status').textContent = 'MULTIPLAYER UNAVAILABLE';
             return;
         }

         const own = ownAircraft.llaLocation;

         if (!own || own.length < 2) {
             $('#gtm-status').textContent = 'WAITING FOR POSITION';
             return;
         }

         ownPosition = {
             lat:Number(own[0]),
             lon:Number(own[1])
         };

         if (![ownPosition.lat, ownPosition.lon].every(Number.isFinite)) {
             $('#gtm-status').textContent = 'INVALID POSITION';
             return;
         }

         const users = Object.values(
             multiplayer.visibleUsers ||
             multiplayer.users ||
             {}
         );

         const aircraft = [];
         const seenIds = new Set();

         users.forEach((user, index) => {
             const position = getCoordinates(user);
             if (!position) return;

             const id = String(
                 user.id ?? user.callsign ?? `aircraft-${index}`
             );

             if (seenIds.has(id)) return;
             seenIds.add(id);

             const distance = distanceNm(ownPosition, position);
             if (distance > CONFIG.listRange) return;

             const motion = calculateMotion(id, position);

             aircraft.push({
                 id,
                 callsign:user.callsign || user.id || 'Unknown',
                 type:getAircraftType(user),
                 altitude:position.altitude,
                 distance,
                 bearing:getBearing(ownPosition, position),
                 heading:motion.heading,
                 speed:motion.speed,
                 position,
                 onGround:isOnGround(user)
             });
         });

         aircraft.sort((a, b) => a.distance - b.distance);
         currentAircraft = aircraft;

         if (followingAircraftId &&
             !aircraft.some(a => a.id === followingAircraftId)) {
             followingAircraftId = null;
             CONFIG.followAircraft = false;
         }

         drawRadar(aircraft);

         $('#gtm-current-range').textContent = CONFIG.radarRange + ' NM';
         $('#gtm-count').textContent =
             `${aircraft.length} AIRCRAFT WITHIN 50 NM`;

         updateWarnings(aircraft);

         if (selectedAircraftId) {
             const selected = aircraft.find(
                 a => a.id === selectedAircraftId
             );

             if (selected) {
                 showAircraftDetails(selectedAircraftId);
             } else {
                 closeDetails();
             }
         } else {
             updateList(aircraft);
         }

         $('#gtm-status').textContent = '● DATA AVAILABLE';

         for (const id of aircraftHistory.keys()) {
             if (!seenIds.has(id)) aircraftHistory.delete(id);
         }
     }

     // Minimize

     $('#gtm-min').onclick = () => {
         panel.classList.toggle('minimized');
     };

     // Close

     $('#gtm-close').onclick = () => {
         clearInterval(updateTimer);
         panel.remove();
         style.remove();
     };

     // Drag window

     $('#gtm-header').addEventListener('mousedown', e => {
         if (e.target.closest('button')) return;

         dragging = true;

         const rect = panel.getBoundingClientRect();
         offsetX = e.clientX - rect.left;
         offsetY = e.clientY - rect.top;

         panel.style.right = 'auto';
     });

     document.addEventListener('mousemove', e => {
         if (!dragging) return;

         const left = Math.max(
             0,
             Math.min(
                 window.innerWidth - panel.offsetWidth,
                 e.clientX - offsetX
             )
         );

         const top = Math.max(
             0,
             Math.min(
                 window.innerHeight - 40,
                 e.clientY - offsetY
             )
         );

         panel.style.left = left + 'px';
         panel.style.top = top + 'px';

         try {
             unsafeWindow.sessionStorage.setItem(
                 STORAGE_KEY,
                 JSON.stringify({left, top})
             );
         } catch (e) {
             // Position remains available until page reload.
         }
     });

     document.addEventListener('mouseup', () => {
         dragging = false;
     });

     // Start monitoring

     $('#gtm-current-range').textContent = CONFIG.radarRange + ' NM';

     updateTraffic();

     updateTimer = setInterval(
         updateTraffic,
         CONFIG.updateInterval
     );

     console.log(
         '[GeoFS Traffic Monitor] v1.4.1 loaded successfully.'
     );

 })();
