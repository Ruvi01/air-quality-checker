/* ---------------- SET TOKEN ---------------- */
const TOKEN ="9a8d51ad865f03ba1c2756dd0b7bf371a5d659b9";

/* DOM refs */
const cityInput = document.getElementById("cityInput");
const checkBtn = document.getElementById("checkBtn");
const historyEl = document.getElementById("history");
const clearHistoryBtn = document.getElementById("clearHistory");

const cityNameEl = document.getElementById("cityName");
const aqiBadge = document.getElementById("aqiBadge");
const pollutantList = document.getElementById("pollutantList");
const healthBox = document.getElementById("healthBox");
const updateInfo = document.getElementById("updateInfo");
const resultArea = document.getElementById("resultArea");

const shareBtn = document.getElementById("shareBtn");
const locBtn = document.getElementById("locBtn");

const gaugeWrap = document.getElementById("gaugeWrap");

let lastCity = "";
let gaugeChart = null;

/* ---------------- CLASSIFY ---------------- */
function classify(aqi){
  if (typeof aqi !== 'number' || Number.isNaN(aqi)) return {c: "rgba(150,150,150,0.25)", t: "Unknown"};
  if (aqi<=50) return {c:"var(--good)", t:"Good"};
  if (aqi<=100) return {c:"var(--moderate)", t:"Moderate"};
  if (aqi<=200) return {c:"var(--unhealthy)", t:"Unhealthy"};
  if (aqi<=300) return {c:"var(--very-unhealthy)", t:"Very Unhealthy"};
  return {c:"var(--hazardous)", t:"Hazardous"};
}

function normalizeForGauge(aqi){
  if (typeof aqi!=="number" || Number.isNaN(aqi)) return 0;
  return Math.min(500,Math.max(0,aqi));
}

function getColorForAQI(aqi){
  if (typeof aqi !== 'number' || Number.isNaN(aqi)) return "#999999";
  if (aqi<=50) return "#39d353";
  if (aqi<=100) return "#ffd166";
  if (aqi<=200) return "#ff9f1c";
  if (aqi<=300) return "#ff5c8a";
  return "#7b2cbf";
}

/* ---------------- FETCH AQI ---------------- */
async function fetchAQI(q){
  checkBtn.textContent="Checking...";
  checkBtn.disabled=true;

  try{
    const res=await fetch(`https://api.waqi.info/feed/${encodeURIComponent(q)}/?token=${TOKEN}`);
    const data=await res.json();

    if(data.status!=="ok"){ showNotFound(); return; }

    renderData(data.data);
    saveHistory(q);
    lastCity=q;
  }catch{
    showOffline();
  }finally{
    checkBtn.textContent="Check";
    checkBtn.disabled=false;
  }
}

/* ---------------- RENDER ---------------- */
function renderData(d){
  const parsed = Number(d.aqi);
  const aqi = Number.isFinite(parsed) ? parsed : null;
  const cls = classify(aqi);

  cityNameEl.textContent = d.city?.name || lastCity;
  aqiBadge.style.background = cls.c;
  aqiBadge.textContent = (aqi !== null) ? aqi : "—";
  healthBox.textContent = cls.t;

  pollutantList.innerHTML="";
  ["pm25","pm10","co","no2","o3","so2"].forEach(p=>{
    const val=d.iaqi?.[p]?.v ?? "—";
    const li=document.createElement("li");
    li.textContent = `${p.toUpperCase()}: ${val}`;
    pollutantList.appendChild(li);
  });

  updateInfo.textContent="Updated: "+(d.time?.s || new Date().toLocaleString());

  updateGauge(aqi);
  updateGaugeGlow(aqi);

  resultArea.classList.remove("hidden");
}

function showNotFound(){
  cityNameEl.textContent="Not found";
  resultArea.classList.remove("hidden");
}

function showOffline(){
  const o=document.getElementById("offline");
  o.classList.remove("hidden");
  setTimeout(()=>o.classList.add("hidden"),1500);
}

/* ---------------- GAUGE ---------------- */
function createGauge(){
  const ctx=document.getElementById("aqGauge").getContext("2d");
  gaugeChart=new Chart(ctx,{
    type:'doughnut',
    data:{
      labels:['AQI','rest'],
      datasets:[{
        data:[0,500],
        cutout:'72%',
        backgroundColor:["#fff","rgba(255,255,255,0.1)"],
        borderWidth:0
      }]
    },
    options:{
      responsive:true,
      maintainAspectRatio:false,
      plugins:{legend:{display:false},tooltip:{enabled:false}}
    }
  });
}

function updateGauge(aqi){
  if(!gaugeChart) createGauge();
  const v=normalizeForGauge(aqi);
  const rem=500-v;
  const color=getColorForAQI(v);

  gaugeChart.data.datasets[0].data=[v,rem];
  gaugeChart.data.datasets[0].backgroundColor=[color,"rgba(255,255,255,0.1)"];
  gaugeChart.update();
}

/* ---------------- GLOW COLOR TO MATCH AQI ---------------- */
function updateGaugeGlow(aqi){
  gaugeWrap.classList.remove(
    "neon-green","neon-yellow","neon-orange","neon-pink","neon-purple"
  );

  // Clear any inline fallback style first
  gaugeWrap.style.boxShadow = '';

  if (typeof aqi !== 'number' || Number.isNaN(aqi)){
    // Unknown AQI -> neutral glow
    gaugeWrap.style.boxShadow = '0 0 18px rgba(150,150,150,0.6)';
    return;
  }

  if(aqi<=50) gaugeWrap.classList.add("neon-green");
  else if(aqi<=100) gaugeWrap.classList.add("neon-yellow");
  else if(aqi<=200) gaugeWrap.classList.add("neon-orange");
  else if(aqi<=300) gaugeWrap.classList.add("neon-pink");
  else gaugeWrap.classList.add("neon-purple");
}

/* Hover = Pulse */
gaugeWrap.addEventListener("mouseenter",()=>gaugeWrap.classList.add("hover-on"));
gaugeWrap.addEventListener("mouseleave",()=>gaugeWrap.classList.remove("hover-on"));

/* ---------------- HISTORY ---------------- */
function saveHistory(c){
  let arr=JSON.parse(localStorage.getItem("aq_hist")||"[]");
  arr=arr.filter(x=>x!==c);
  arr.unshift(c);
  if(arr.length>5) arr.pop();
  localStorage.setItem("aq_hist",JSON.stringify(arr));
  loadHistory();
}
function loadHistory(){
  let arr=JSON.parse(localStorage.getItem("aq_hist")||"[]");
  historyEl.innerHTML="";
  arr.forEach(c=>{
    const b=document.createElement("button");
    b.textContent=c;
    b.onclick=()=>{cityInput.value=c; fetchAQI(c);}
    historyEl.appendChild(b);
  });
}
clearHistoryBtn.onclick=()=>{
  localStorage.removeItem("aq_hist");
  loadHistory();
};
loadHistory();

/* ---------------- BUTTONS ---------------- */
checkBtn.onclick=()=>{if(cityInput.value.trim()) fetchAQI(cityInput.value.trim());};

shareBtn.onclick=async()=>{
  if(!lastCity) return alert("Search a city first");
  const url=`${location.origin}${location.pathname}?city=${encodeURIComponent(lastCity)}`;
  try{
    await navigator.clipboard.writeText(url);
    alert("Link copied!");
  }catch{
    const i=document.createElement("input");
    document.body.appendChild(i);
    i.value=url;i.select();document.execCommand("copy");i.remove();
    alert("Link copied!");
  }
};

locBtn.onclick=()=>{
  navigator.geolocation.getCurrentPosition(
    pos=>fetchAQI(`geo:${pos.coords.latitude};${pos.coords.longitude}`),
    ()=>alert("Location blocked or unavailable")
  );
};

/* ENTER KEY */
cityInput.addEventListener("keyup",e=>{
  if(e.key==="Enter") checkBtn.click();
});

/* ---------------- CURSOR + BUBBLE ---------------- */
const bubble=document.querySelector(".bubble");
const cursor=document.querySelector(".cursor");

let mouseX=innerWidth/2, mouseY=innerHeight/2;
let bubbleX=mouseX, bubbleY=mouseY;
let cursorX=mouseX, cursorY=mouseY;

document.addEventListener("mousemove",e=>{
  mouseX=e.clientX; mouseY=e.clientY;
  spawnTrail(mouseX,mouseY);
});

function rafLoop(){
  bubbleX+=(mouseX-bubbleX)*0.18;
  bubbleY+=(mouseY-bubbleY)*0.18;
  cursorX+=(mouseX-cursorX)*0.45;
  cursorY+=(mouseY-cursorY)*0.45;

  bubble.style.left=bubbleX+"px";
  bubble.style.top=bubbleY+"px";

  cursor.style.left=cursorX+"px";
  cursor.style.top=cursorY+"px";

  requestAnimationFrame(rafLoop);
}
rafLoop();

/* TRAILS */
const TRAIL_COUNT=10;
const trailPool=[];
let trailPtr=0;
for(let i=0;i<TRAIL_COUNT;i++){
  const d=document.createElement("div");
  d.className="trail";
  document.body.appendChild(d);
  trailPool.push({el:d,timeout:null});
}

function spawnTrail(x,y){
  const t=trailPool[trailPtr];
  trailPtr=(trailPtr+1)%TRAIL_COUNT;

  t.el.style.left=x+"px";
  t.el.style.top=y+"px";
  t.el.style.opacity="1";
  t.el.style.transform="translate(-50%,-50%) scale(1)";

  clearTimeout(t.timeout);
  t.timeout=setTimeout(()=>{
    t.el.style.opacity="0";
    t.el.style.transform="translate(-50%,-50%) scale(0.3)";
  },40);
}

/* ---------------- FLUID BACKGROUND ---------------- */
const fCanvas=document.getElementById("fluidCanvas");
const fCtx=fCanvas.getContext("2d");

function resize(){fCanvas.width=innerWidth;fCanvas.height=innerHeight;}
resize(); addEventListener("resize",resize);

const parts=Array.from({length:48},()=>({
  x:Math.random()*innerWidth,
  y:Math.random()*innerHeight,
  s:Math.random()*2.5+0.8,
  vx:(Math.random()-0.5)*0.25,
  vy:(Math.random()-0.5)*0.25,
}));

function animate(){
  fCtx.fillStyle="rgba(10,10,20,0.25)";
  fCtx.fillRect(0,0,fCanvas.width,fCanvas.height);

  for(const p of parts){
    p.x+=p.vx; p.y+=p.vy;

    if(p.x<0)p.x=fCanvas.width;
    if(p.x>fCanvas.width)p.x=0;
    if(p.y<0)p.y=fCanvas.height;
    if(p.y>fCanvas.height)p.y=0;

    fCtx.beginPath();
    fCtx.fillStyle="rgba(170,150,255,0.8)";
    fCtx.shadowBlur=18;
    fCtx.shadowColor="rgba(150,120,255,0.9)";
    fCtx.arc(p.x,p.y,p.s,0,Math.PI*2);
    fCtx.fill();
  }
  requestAnimationFrame(animate);
}
animate();

/* SERVICE WORKER */
if("serviceWorker" in navigator){
  navigator.serviceWorker.register("/sw.js");
}