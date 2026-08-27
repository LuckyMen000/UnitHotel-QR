
const cfg = window.UNIT_HOTEL_CONFIG;
const dict = window.UNIT_HOTEL_I18N;

function applyConfig(){
  document.getElementById("whatsappBtn").href = `https://wa.me/${cfg.whatsapp}`;
  document.getElementById("callBtn").href = `tel:${cfg.phoneHref}`;
  document.getElementById("routeBtn").href = `https://2gis.kz/almaty/directions/points/%7C${cfg.hotelLocation.lon}%2C${cfg.hotelLocation.lat}%3B${cfg.hotelLocation.dgisObjectId}`;

  document.getElementById("phoneItem").href = `tel:${cfg.phoneHref}`;
  document.getElementById("phoneText").textContent = cfg.phoneDisplay;

  document.getElementById("instagramItem").href = `https://instagram.com/${cfg.instagram}`;
  document.getElementById("instagramText").textContent = `@${cfg.instagram}`;

  document.getElementById("emailItem").href = `mailto:${cfg.email}`;
  document.getElementById("emailText").textContent = cfg.email;
  document.getElementById("addressText").textContent = cfg.address;

  document.getElementById("yandexBtn").href = cfg.maps.yandex;
  document.getElementById("googleBtn").href = cfg.maps.google;

  document.getElementById("wifi1").textContent = cfg.wifi.floor1;
  document.getElementById("wifi2").textContent = cfg.wifi.floor2;
  document.getElementById("wifi3").textContent = cfg.wifi.floor3;
  document.getElementById("wifiPassword").textContent = cfg.wifi.password;
}

function setLang(lang){
  const safe = dict[lang] ? lang : "ru";
  document.documentElement.lang = safe === "kk" ? "kk" : safe;
  document.querySelectorAll("[data-i18n]").forEach(el=>{
    const key = el.dataset.i18n;
    if(dict[safe][key]) el.textContent = dict[safe][key];
  });
  document.querySelectorAll(".langs button").forEach(btn=>{
    btn.classList.toggle("active", btn.dataset.lang === safe);
  });
  localStorage.setItem("unitHotelLang", safe);
}

document.querySelectorAll(".langs button").forEach(btn=>{
  btn.addEventListener("click", ()=>setLang(btn.dataset.lang));
});

document.getElementById("copyWifi").addEventListener("click", async ()=>{
  const lang = localStorage.getItem("unitHotelLang") || "ru";
  try{
    await navigator.clipboard.writeText(cfg.wifi.password);
    const btn = document.getElementById("copyWifi");
    const old = btn.textContent;
    btn.textContent = dict[lang].copied;
    setTimeout(()=>btn.textContent = dict[lang].copy, 1300);
  }catch(e){}
});

const observer = new IntersectionObserver(entries=>{
  entries.forEach(e=>{ if(e.isIntersecting) e.target.classList.add("show"); });
},{threshold:.12});
document.querySelectorAll(".reveal").forEach(el=>observer.observe(el));

document.querySelectorAll("[data-event]").forEach(el=>{
  el.addEventListener("click", ()=>{
    console.log("UNIT_HOTEL_EVENT", el.dataset.event);
    // сюда технарь может подключить GA4 / Meta Pixel / Яндекс Метрику
  });
});



let unitMap = null;
let userMarker = null;
let accuracyCircle = null;
let routeLine = null;
let latestUserPosition = null;
let geoWatchId = null;
let geoBestPosition = null;
let geoFinishTimer = null;

function currentLang(){
  return localStorage.getItem("unitHotelLang") || "ru";
}

function formatAccuracy(meters){
  if(!Number.isFinite(meters)) return "—";
  if(meters >= 1000) return `${(meters/1000).toFixed(meters >= 10000 ? 0 : 1)} км`;
  return `${Math.round(meters)} м`;
}

function trTemplate(key, values={}){
  let text = (dict[currentLang()] && dict[currentLang()][key]) || key;
  Object.entries(values).forEach(([k,v])=>{
    text = text.replace(`{${k}}`, v);
  });
  return text;
}

function setGeoStatus(key, accuracy=null, cls=""){
  const el = document.getElementById("geoStatus");
  if(!el) return;
  el.hidden = false;
  el.className = `geo-status ${cls}`.trim();
  el.textContent = trTemplate(key, {
    accuracy: accuracy == null ? "" : formatAccuracy(accuracy)
  });
}

function markerIcon(type){
  return L.divIcon({
    className: type === "hotel" ? "hotel-marker" : "user-marker",
    html: type === "hotel" ? "UH" : "",
    iconSize: type === "hotel" ? [34,34] : [26,26],
    iconAnchor: type === "hotel" ? [17,17] : [13,13]
  });
}

function initLiveMap(){
  if(unitMap || typeof L === "undefined") return;
  const h = cfg.hotelLocation;

  unitMap = L.map("liveMap", {
    zoomControl:true,
    attributionControl:true,
    scrollWheelZoom:false
  }).setView([h.lat,h.lon], 15);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom:19,
    attribution:"&copy; OpenStreetMap"
  }).addTo(unitMap);

  L.marker([h.lat,h.lon], {icon:markerIcon("hotel")})
    .addTo(unitMap)
    .bindTooltip("Unit Hotel", {direction:"top"});
}

function dgisAppLink(lat,lon){
  const h = cfg.hotelLocation;
  if(lat != null && lon != null){
    return `dgis://2gis.ru/routeSearch/rsType/car/from/${lon},${lat}/to/${h.lon},${h.lat}`;
  }
  return `dgis://2gis.ru/routeSearch/rsType/car/to/${h.lon},${h.lat}`;
}

function dgisWebLink(){
  return "https://2gis.kz/almaty/directions/points/%7C76.947648%2C43.251157%3B70000001104544675";
}

function update2GISLinks(lat,lon){
  const btn = document.getElementById("dgisRouteBtn");
  btn.dataset.appHref = dgisAppLink(lat,lon);
  btn.dataset.webHref = dgisWebLink();
}

function renderUserPosition(position, final=false){
  initLiveMap();

  const lat = position.coords.latitude;
  const lon = position.coords.longitude;
  const accuracy = Number(position.coords.accuracy || 0);
  latestUserPosition = {lat,lon,accuracy};
  const h = cfg.hotelLocation;

  if(userMarker) unitMap.removeLayer(userMarker);
  if(accuracyCircle) unitMap.removeLayer(accuracyCircle);
  if(routeLine) unitMap.removeLayer(routeLine);

  userMarker = L.marker([lat,lon], {icon:markerIcon("user")})
    .addTo(unitMap)
    .bindTooltip(dict[currentLang()].location_title, {direction:"top"});

  if(accuracy > 0){
    accuracyCircle = L.circle([lat,lon], {
      radius: accuracy,
      color:"#151515",
      weight:1,
      opacity:.30,
      fillColor:"#151515",
      fillOpacity:.055
    }).addTo(unitMap);
  }

  routeLine = L.polyline([[lat,lon],[h.lat,h.lon]], {
    color:"#c89542",
    weight:3,
    opacity:.72,
    dashArray:"8 8"
  }).addTo(unitMap);

  const userBounds = accuracy > 0
    ? accuracyCircle.getBounds()
    : L.latLngBounds([[lat,lon],[lat,lon]]);
  const allBounds = userBounds.extend([h.lat,h.lon]);

  unitMap.fitBounds(allBounds.pad(.20), {maxZoom:16});

  document.getElementById("mapOverlay").classList.add("hidden");
  update2GISLinks(lat,lon);

  if(final){
    if(accuracy && accuracy <= 300){
      setGeoStatus("geo_good", accuracy, "good");
    }else{
      setGeoStatus("geo_rough", accuracy || 0, "rough");
    }
  }
}

function finishGeoSearch(){
  if(geoWatchId != null){
    navigator.geolocation.clearWatch(geoWatchId);
    geoWatchId = null;
  }
  if(geoFinishTimer){
    clearTimeout(geoFinishTimer);
    geoFinishTimer = null;
  }

  if(geoBestPosition){
    renderUserPosition(geoBestPosition, true);
  }else{
    setGeoStatus("geo_failed", null, "rough");
    update2GISLinks(null,null);
  }
}

function locateUser(){
  initLiveMap();

  if(!navigator.geolocation){
    setGeoStatus("geo_failed", null, "rough");
    return;
  }

  if(geoWatchId != null){
    navigator.geolocation.clearWatch(geoWatchId);
  }
  if(geoFinishTimer) clearTimeout(geoFinishTimer);

  geoBestPosition = null;
  setGeoStatus("geo_searching");

  geoWatchId = navigator.geolocation.watchPosition(
    (position)=>{
      const acc = Number(position.coords.accuracy || Infinity);

      if(!geoBestPosition || acc < Number(geoBestPosition.coords.accuracy || Infinity)){
        geoBestPosition = position;
        renderUserPosition(position, false);
      }

      // Excellent phone/GPS reading: no need to keep waiting.
      if(acc <= 40){
        finishGeoSearch();
      }
    },
    ()=>{
      finishGeoSearch();
    },
    {
      enableHighAccuracy:true,
      timeout:12000,
      maximumAge:0
    }
  );

  // Give GPS/Wi‑Fi positioning a few seconds to improve.
  geoFinishTimer = setTimeout(finishGeoSearch, 8500);
}

document.getElementById("locateBtn").addEventListener("click", locateUser);

document.getElementById("dgisRouteBtn").addEventListener("click", function(e){
  e.preventDefault();

  const webHref = dgisWebLink();
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  // Only trust browser coordinates for native routing when accuracy is reasonable.
  if(
    isMobile &&
    latestUserPosition &&
    Number.isFinite(latestUserPosition.accuracy) &&
    latestUserPosition.accuracy <= 1000
  ){
    const appHref = dgisAppLink(latestUserPosition.lat, latestUserPosition.lon);
    const start = Date.now();
    window.location.href = appHref;

    setTimeout(()=>{
      if(document.visibilityState === "visible" && Date.now() - start < 1800){
        window.location.href = webHref;
      }
    },900);
    return;
  }

  // Desktop / poor accuracy: let 2GIS determine the starting point itself.
  window.location.href = webHref;
});

initLiveMap();
update2GISLinks(null,null);


applyConfig();
setLang(localStorage.getItem("unitHotelLang") || "ru");
