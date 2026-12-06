const DATA_BASE = "https://raw.githubusercontent.com/sajaddp/list-of-cities-in-Iran/main/dist/json";
const $ = (id) => document.getElementById(id);
let cities = [], counties = [], centers = [], provinces = [], allPlaces = [], selected = null;
let refreshTimer = null;

const normalize = (s) => String(s || "").replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/\u200c/g," ").replace(/\s+/g," ").trim().toLowerCase();
const fa = (n, digits=1) => n == null || !Number.isFinite(Number(n)) ? "—" : Number(n).toLocaleString("fa-IR",{maximumFractionDigits:digits});
const dateFa = (d) => d ? new Date(d).toLocaleString("fa-IR",{dateStyle:"short",timeStyle:"short"}) : "زمان نامشخص";

async function loadDirectory() {
  const [c, co, ce, p] = await Promise.all([
    fetch(`${DATA_BASE}/cities.json`).then(r=>{if(!r.ok)throw Error("cities");return r.json()}),
    fetch(`${DATA_BASE}/counties.json`).then(r=>{if(!r.ok)throw Error("counties");return r.json()}),
    fetch(`${DATA_BASE}/county-centers.json`).then(r=>{if(!r.ok)throw Error("centers");return r.json()}),
    fetch(`${DATA_BASE}/provinces.json`).then(r=>r.ok?r.json():[])
  ]);
  cities=c; counties=co; centers=ce; provinces=p;
  const countyById=new Map(counties.map(x=>[x.id,x]));
  const centerById=new Map(centers.map(x=>[x.county_id,x]));
  const provinceById=new Map(provinces.map(x=>[x.id,x.name]));
  const cityRows=cities.map(x=>{
    const county=countyById.get(x.county_id), center=centerById.get(x.county_id);
    return {id:`city-${x.id}`,name:x.name,type:"city",county:county?.name||"—",province:provinceById.get(x.province_id)||"—",lat:center?.latitude,lon:center?.longitude,coordLabel:center?"مختصات مرکز شهرستان":"بدون مختصات"};
  });
  const countyRows=counties.map(x=>{
    const center=centerById.get(x.id);
    return {id:`county-${x.id}`,name:x.name,type:"county",county:x.name,province:provinceById.get(x.province_id)||"—",lat:center?.latitude,lon:center?.longitude,coordLabel:center?"مرکز اداری شهرستان":"بدون مختصات"};
  });
  allPlaces=[...cityRows,...countyRows].filter(x=>x.lat && x.lon);
  const provinceNames=[...new Set(allPlaces.map(x=>x.province).filter(x=>x!=="—"))].sort((a,b)=>a.localeCompare(b,"fa"));
  $("provinceFilter").innerHTML='<option value="">همه استان‌ها</option>'+provinceNames.map(x=>`<option value="${escapeHtml(x)}">${escapeHtml(x)}</option>`).join("");
  $("placeCount").textContent=fa(allPlaces.length,0);
  $("connectionText").textContent=`فهرست ${fa(allPlaces.length,0)} موقعیت بارگذاری شد`;
  renderPlaces();
  const tehran=allPlaces.find(x=>x.type==="city"&&normalize(x.name)==="تهران")||allPlaces[0];
  if(tehran) selectPlace(tehran);
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

function renderPlaces(){
  const q=normalize($("searchInput").value), province=$("provinceFilter").value, type=$("placeType").value;
  const filtered=allPlaces.filter(x=>(!q||normalize(`${x.name} ${x.county} ${x.province}`).includes(q))&&(!province||x.province===province)&&(type==="all"||x.type===type)).slice(0,350);
  $("placesList").innerHTML=filtered.length?filtered.map(x=>`<button class="place-item ${selected?.id===x.id?"active":""}" data-id="${x.id}"><span><b>${escapeHtml(x.name)}</b><small>${escapeHtml(x.province)} · ${x.type==="city"?"شهر":"شهرستان"}</small></span><span class="place-type">${x.type==="city"?"شهر":"شهرستان"}</span></button>`).join(""):'<div class="empty">موردی پیدا نشد.</div>';
  $("placesList").querySelectorAll(".place-item").forEach(btn=>btn.addEventListener("click",()=>{const p=allPlaces.find(x=>x.id===btn.dataset.id);if(p)selectPlace(p)}));
}
function selectPlace(place){selected=place;$("selectedName").textContent=place.name;$("selectedProvince").textContent=`${place.province} · ${place.type==="city"?"شهر":"شهرستان"} · ${place.coordLabel}`;renderPlaces();refreshSelected();}
function setModel(data){
  const cur=data.current||{}, aqi=cur.us_aqi;
  $("modelAqi").textContent=fa(aqi,0);
  $("modelPm25").textContent=fa(cur.pm2_5,1);$("modelPm10").textContent=fa(cur.pm10,1);
  $("modelO3").textContent=fa(cur.ozone,1);$("modelNo2").textContent=fa(cur.nitrogen_dioxide,1);
  let cat="نامشخص";if(aqi!=null){cat=aqi<=50?"پاک":aqi<=100?"قابل قبول":aqi<=150?"ناسالم برای گروه‌های حساس":aqi<=200?"ناسالم":aqi<=300?"بسیار ناسالم":"خطرناک";}
  $("modelCategory").textContent=cat;
  $("gaugeFill").style.width=`${Math.min(100,Math.max(0,(aqi||0)/300*100))}%`;
}
async function loadModel(place){
  const url=new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
  url.search=new URLSearchParams({latitude:place.lat,longitude:place.lon,current:"pm2_5,pm10,ozone,nitrogen_dioxide,us_aqi",timezone:"auto"}).toString();
  const r=await fetch(url);if(!r.ok)throw Error("Open-Meteo unavailable");const data=await r.json();setModel(data);
  return data.current?.time;
}
function renderActual(payload){
  const rows=[];
  (payload.results||[]).forEach(item=>{
    const loc=item.location||{}, measurements=item.measurements||[];
    if(!measurements.length)return;
    const readings=measurements.slice(0,12).map(m=>`<div class="reading"><b>${fa(m.value,2)}</b><span>${escapeHtml(m.parameter?.name||m.parameter?.displayName||"پارامتر")} · ${escapeHtml(m.parameter?.units||"")}</span><time>${dateFa(m.datetime?.local||m.datetime?.utc)}</time></div>`).join("");
    rows.push(`<article class="station"><div class="station-head"><b>${escapeHtml(loc.name||"ایستگاه بدون نام")}</b><small>${escapeHtml(loc.locality||loc.country?.name||"OpenAQ")}</small></div><div class="reading-grid">${readings}</div></article>`);
  });
  $("actualList").innerHTML=rows.join("");
  $("actualStatus").textContent=rows.length?`${fa(rows.length,0)} ایستگاه دارای اندازه‌گیری برگشت داده شد. این مقادیر اندازه‌گیری واقعی‌اند؛ زمان هر رکورد در کنار آن آمده است.`:"در شعاع ۲۵ کیلومتری، اندازه‌گیری قابل نمایش از OpenAQ دریافت نشد. این به معنی پاک بودن هوا نیست.";
}
async function loadActual(place){
  $("actualStatus").textContent="در این نسخه منبع اندازه‌گیری واقعیِ بدون کلید و قابل اتکای سراسری برای ایران پیکربندی نشده است.";
  $("actualList").innerHTML="";
}
async function refreshSelected(){
  if(!selected)return;
  $("updatedAt").textContent="در حال بروزرسانی...";
  try{await loadModel(selected);}catch(e){$("modelAqi").textContent="—";$("modelCategory").textContent="داده مدل در دسترس نیست";$("modelPm25").textContent="—";$("modelPm10").textContent="—";$("modelO3").textContent="—";$("modelNo2").textContent="—";}
  await loadActual(selected);
  $("updatedAt").textContent=`آخرین بررسی: ${new Date().toLocaleTimeString("fa-IR")}`;
}
$("searchInput").addEventListener("input",renderPlaces);
$("provinceFilter").addEventListener("change",renderPlaces);
$("placeType").addEventListener("change",renderPlaces);
$("refreshBtn").addEventListener("click",refreshSelected);
loadDirectory().catch(err=>{$("placesList").innerHTML='<div class="empty">دریافت فهرست مکان‌ها ناموفق بود. اتصال اینترنت را بررسی و صفحه را دوباره بارگذاری کنید.</div>';$("connectionText").textContent="خطا در دریافت فهرست";console.error(err)});
refreshTimer=setInterval(()=>{if(selected)refreshSelected()},60000);
