/* FINVEST Intelligence - Finnhub-powered frontend dashboard
   Educational project. API keys in frontend code/storage are publicly inspectable. */
(() => {
  "use strict";
  const API_BASE = "https://finnhub.io/api/v1";
  const $ = (id) => document.getElementById(id);
  const STORE = {
    key:"finvest_api_key", theme:"finvest_theme", watch:"finvest_watchlist",
    holdings:"finvest_holdings", alerts:"finvest_alerts", recent:"finvest_recent",
    notifications:"finvest_notifications"
  };
  const sampleSymbols = ["AAPL","MSFT","NVDA","AMZN","GOOGL"];
  let apiKey = localStorage.getItem(STORE.key) || "";
  let currentNewsCategory = "general";
  let mainChart = null, compareChart = null;
  let selectedStock = null;
  const quoteCache = new Map();
  const profileCache = new Map();
  const newsCache = new Map();
  const candleCache = new Map();

  const read = (key, fallback=[]) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const money = (value, currency="USD") => Number.isFinite(Number(value)) ? new Intl.NumberFormat("en-US",{style:"currency",currency,maximumFractionDigits:2}).format(Number(value)) : "Unavailable";
  const number = (value) => Number.isFinite(Number(value)) ? new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(Number(value)) : "—";
  const pct = (value) => Number.isFinite(Number(value)) ? `${Number(value)>=0?"+":""}${Number(value).toFixed(2)}%` : "—";
  const signedMoney = (value) => Number.isFinite(Number(value)) ? `${Number(value)>=0?"+":"−"}${money(Math.abs(Number(value)))}` : "—";
  const changeClass = (value) => Number(value)>0 ? "positive" : Number(value)<0 ? "negative" : "";
  const dateLabel = (ts) => ts ? new Date(ts*1000).toLocaleString() : "Date unavailable";
  const todayISO = () => new Date().toISOString().slice(0,10);
  const toast = (message, type="") => {
    const el=document.createElement("div"); el.className=`toast ${type}`; el.textContent=message;
    $("toastRegion").appendChild(el); setTimeout(()=>el.remove(),4200);
  };
  const setConnection = (text, good=false) => {
    $("connectionLabel").textContent=text;
    document.querySelector(".status-dot").style.background=good?"#31c48d":"#e3a33a";
  };
  const requireKey = () => {
    if (!apiKey) { toast("Add your Finnhub API key in Settings to retrieve market data.","error"); showView("settings"); return false; }
    return true;
  };
  async function api(path, params={}, cacheMs=0) {
    if (!apiKey) throw new Error("API key not configured. Add it in Settings.");
    const url=new URL(API_BASE+path);
    Object.entries({...params,token:apiKey}).forEach(([k,v])=>url.searchParams.set(k,v));
    const cacheKey=url.toString();
    if(cacheMs && quoteCache.has(cacheKey) && Date.now()-quoteCache.get(cacheKey).time<cacheMs) return quoteCache.get(cacheKey).data;
    const response=await fetch(url);
    if(response.status===429) throw new Error("Finnhub rate limit reached. Wait before making more requests.");
    if(!response.ok) throw new Error(`Finnhub request failed (${response.status}).`);
    const data=await response.json();
    if(data && data.error) throw new Error(data.error);
    if(cacheMs) quoteCache.set(cacheKey,{time:Date.now(),data});
    return data;
  }
  function showView(name) {
    document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id===`view-${name}`));
    document.querySelectorAll(".nav-link[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===name));
    const labels={dashboard:["MARKET OVERVIEW","Dashboard"],explorer:["DISCOVER & ANALYSE","Stock explorer"],watchlist:["YOUR SELECTED MARKETS","Watchlist"],portfolio:["EDUCATIONAL SIMULATOR","Portfolio simulator"],news:["FINANCIAL INTELLIGENCE","Market news"],alerts:["PERSONAL MONITORING","Price alerts"],settings:["PREFERENCES","Settings"]};
    $("pageEyebrow").textContent=labels[name][0]; $("pageTitle").textContent=labels[name][1];
    $("sidebar").classList.remove("open");
    if(name==="watchlist") renderWatchlist();
    if(name==="portfolio") renderPortfolio();
    if(name==="alerts") renderAlerts();
    if(name==="news") loadNews(currentNewsCategory);
  }
  document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>showView(b.dataset.view)));
  document.querySelectorAll("[data-goto]").forEach(b=>b.addEventListener("click",()=>showView(b.dataset.goto)));
  $("menuToggle").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
  document.addEventListener("click",e=>{if(window.innerWidth<=850&&!e.target.closest("#sidebar")&&!e.target.closest("#menuToggle"))$("sidebar").classList.remove("open");});
  function applyTheme(theme) { document.documentElement.dataset.theme=theme; localStorage.setItem(STORE.theme,theme); $("darkModeSetting").checked=theme==="dark"; }
  applyTheme(localStorage.getItem(STORE.theme)||"light");
  $("themeToggle").addEventListener("click",()=>applyTheme(document.documentElement.dataset.theme==="dark"?"light":"dark"));
  $("darkModeSetting").addEventListener("change",e=>applyTheme(e.target.checked?"dark":"light"));
  $("todayLabel").textContent=new Date().toLocaleDateString(undefined,{weekday:"short",day:"numeric",month:"short",year:"numeric"});
  $("apiKeyInput").value=apiKey;

  async function getQuote(symbol, force=false) {
    const s=symbol.trim().toUpperCase();
    if(!force && quoteCache.has(`quote:${s}`) && Date.now()-quoteCache.get(`quote:${s}`).time<45000) return quoteCache.get(`quote:${s}`).data;
    const q=await api("/quote",{symbol:s});
    if(q && Number(q.c)>0) quoteCache.set(`quote:${s}`,{time:Date.now(),data:q});
    return q;
  }
  async function getProfile(symbol) {
    const s=symbol.toUpperCase();
    if(profileCache.has(s)) return profileCache.get(s);
    const p=await api("/stock/profile2",{symbol:s},3600000);
    profileCache.set(s,p); return p;
  }
  function validQuote(q){return q && Number(q.c)>0;}
  function quoteMovement(q){return Number(q.dp)||0;}
  function renderQuoteRow(symbol, name, q) {
    const movement=quoteMovement(q);
    return `<div class="quote-row"><div class="quote-name"><span class="ticker-badge">${escapeHTML(symbol)}</span><div><strong>${escapeHTML(name||symbol)}</strong><small>${escapeHTML(symbol)}</small></div></div><div class="quote-price"><strong>${validQuote(q)?money(q.c):"Unavailable"}</strong><small class="${changeClass(movement)}">${validQuote(q)?`${pct(movement)} today`:"No quote returned"}</small></div></div>`;
  }
  function escapeHTML(value=""){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  async function loadDashboard() {
    const watch=read(STORE.watch,[]);
    $("statTracked").textContent=watch.length;
    const holdings=read(STORE.holdings,[]), alerts=read(STORE.alerts,[]);
    $("statAlerts").textContent=alerts.filter(a=>!a.triggered).length;
    const cost=holdings.reduce((s,h)=>s+h.price*h.quantity,0);
    let value=0;
    holdings.forEach(h=>{const q=quoteCache.get(`quote:${h.symbol}`)?.data;value+=q&&validQuote(q)?q.c*h.quantity:h.price*h.quantity;});
    $("statPortfolio").textContent=money(value);
    $("statReturn").textContent=cost?`${((value-cost)/cost*100).toFixed(2)}%`:"0.00%";
    const symbols=[...new Set([...sampleSymbols,...watch])].slice(0,8);
    const rows=[];
    for(const s of symbols){
      try{const q=await getQuote(s);let p={name:s};try{p=await getProfile(s);}catch{} if(validQuote(q))rows.push({symbol:s,name:p.name||s,q});}
      catch(err){console.warn("Quote unavailable",s,err.message);}
    }
    $("marketPulse").innerHTML=rows.slice(0,5).map(x=>renderQuoteRow(x.symbol,x.name,x.q)).join("")||`<div class="inline-empty show">No quote data returned. Check API access and symbol coverage.</div>`;
    const movers=[...rows].sort((a,b)=>quoteMovement(b.q)-quoteMovement(a.q));
    $("moversTable").innerHTML=movers.slice(0,6).map(x=>`<tr><td class="company-cell"><strong>${escapeHTML(x.name)}</strong><small>${escapeHTML(x.symbol)}</small></td><td>${money(x.q.c)}</td><td class="${changeClass(x.q.d)}">${signedMoney(x.q.d)}</td><td class="${changeClass(x.q.dp)}">${pct(x.q.dp)}</td><td><button class="small-action" data-stock="${escapeHTML(x.symbol)}">View</button></td></tr>`).join("")||`<tr><td colspan="5">No market movers available yet.</td></tr>`;
    $("heatmap").innerHTML=rows.map(x=>`<div class="heat-tile ${Number(x.q.dp)>=0?"up":"down"}"><strong>${escapeHTML(x.symbol)}</strong><small class="${changeClass(x.q.dp)}">${pct(x.q.dp)}</small></div>`).join("")||`<div class="inline-empty show">No quote data available for the performance board.</div>`;
    document.querySelectorAll("[data-stock]").forEach(b=>b.addEventListener("click",()=>openStock(b.dataset.stock)));
    renderPortfolio();
    if(rows.length) setConnection("Connected · quote data received",true);
    else setConnection("Connected · no quote data",false);
    loadDashboardNews();
  }
  async function loadDashboardNews(){
    try{const news=await getNews("general");$("dashboardNews").innerHTML=news.slice(0,4).map(newsItemHTML).join("")||"No news returned.";}
    catch(e){$("dashboardNews").innerHTML=`<div class="inline-empty show">${escapeHTML(e.message)}</div>`;}
  }
  async function loadMainChart(symbol="AAPL",range="1M"){
    $("chartEmpty").classList.remove("hidden");
    $("mainChartSubtitle").textContent=`${symbol} · checking historical data availability`;
    const days={"1M":30,"3M":90,"6M":180,"1Y":365}[range]||30;
    const to=Math.floor(Date.now()/1000),from=to-days*86400;
    try{
      const key=`${symbol}:${range}`;
      let data=candleCache.get(key);
      if(!data){data=await api("/stock/candle",{symbol,resolution:"D",from,to});candleCache.set(key,data);}
      if(data.s!=="ok"||!data.c?.length) throw new Error("No historical candles returned for this symbol and subscription.");
      drawLineChart($("mainChart"),mainChart,data.t.map(t=>new Date(t*1000).toLocaleDateString(undefined,{month:"short",day:"numeric"})),data.c,"Closing price");
      mainChart=window.__lastChart;
      $("chartEmpty").classList.add("hidden");$("mainChartSubtitle").textContent=`${symbol} · historical closing prices`;
    }catch(e){$("mainChartSubtitle").textContent=`${symbol} · historical data unavailable`; $("chartEmpty").innerHTML=`${escapeHTML(e.message)}<br>Historical candles may require a paid subscription.`;}
  }
  function drawLineChart(canvas,oldChart,labels,data,label){
    if(oldChart)oldChart.destroy();
    window.__lastChart=new Chart(canvas,{type:"line",data:{labels,datasets:[{label,data,borderColor:"#3978f6",backgroundColor:"rgba(57,120,246,.10)",fill:true,tension:.28,pointRadius:0,borderWidth:2}]},options:{responsive:true,maintainAspectRatio:false,interaction:{intersect:false,mode:"index"},plugins:{legend:{display:false}},scales:{x:{grid:{display:false},ticks:{color:getComputedStyle(document.body).getPropertyValue("--muted"),maxTicksLimit:7}},y:{grid:{color:getComputedStyle(document.body).getPropertyValue("--line")},ticks:{color:getComputedStyle(document.body).getPropertyValue("--muted")}}}}});
  }
  $("chartSymbol").addEventListener("change",e=>loadMainChart(e.target.value,$("chartRange").value));
  $("chartRange").addEventListener("change",e=>loadMainChart($("chartSymbol").value,e.target.value));

  async function searchStocks(query){
    if(!requireKey())return;
    $("searchResults").innerHTML=`<p class="muted">Searching Finnhub…</p>`;
    try{
      const result=await api("/search",{q:query},30000);
      const matches=(result.result||[]).filter(x=>x.type==="Common Stock"||x.type==="ETP").slice(0,12);
      $("searchResults").innerHTML=matches.length?matches.map(x=>`<div class="search-result"><div><strong>${escapeHTML(x.description)}</strong><small>${escapeHTML(x.displaySymbol)} · ${escapeHTML(x.type||"Security")}</small></div><button class="small-action" data-select-symbol="${escapeHTML(x.symbol)}">Analyse</button></div>`).join(""):`<p class="muted">No matching symbols returned.</p>`;
      document.querySelectorAll("[data-select-symbol]").forEach(b=>b.addEventListener("click",()=>openStock(b.dataset.selectSymbol)));
    }catch(e){$("searchResults").innerHTML=`<p class="negative">${escapeHTML(e.message)}</p>`;}
  }
  $("stockSearchForm").addEventListener("submit",e=>{e.preventDefault();searchStocks($("stockSearchInput").value.trim());});
  $("globalSearchForm").addEventListener("submit",e=>{e.preventDefault();const q=$("globalSearch").value.trim();if(q){showView("explorer");$("stockSearchInput").value=q;searchStocks(q);}});
  async function openStock(symbol){
    if(!requireKey())return;
    symbol=symbol.toUpperCase().trim();showView("explorer");
    $("stockDetail").innerHTML=`<div class="panel"><p class="muted">Loading ${escapeHTML(symbol)} profile and quote…</p></div>`;
    try{
      const [profile,quote]=await Promise.all([getProfile(symbol),getQuote(symbol,true)]);
      selectedStock=symbol;
      const recent=read(STORE.recent,[]).filter(s=>s!==symbol);recent.unshift(symbol);write(STORE.recent,recent.slice(0,8));
      const inWatch=read(STORE.watch,[]).includes(symbol);
      const metrics=validQuote(quote)?[
        ["Previous close",money(quote.pc)],["Open",money(quote.o)],["Day high",money(quote.h)],["Day low",money(quote.l)]
      ]:[["Previous close","Unavailable"],["Open","Unavailable"],["Day high","Unavailable"],["Day low","Unavailable"]];
      $("stockDetail").innerHTML=`<article class="panel"><div class="company-hero"><div><p class="muted">${escapeHTML(profile.finnhubIndustry||"Company profile")}</p><h2>${escapeHTML(profile.name||symbol)}</h2><p>${escapeHTML(symbol)} · ${escapeHTML(profile.exchange||"Exchange unavailable")} · ${escapeHTML(profile.country||"")}</p><div class="company-price">${validQuote(quote)?money(quote.c):"Quote unavailable"} <small class="${changeClass(quote.dp)}">${validQuote(quote)?`${signedMoney(quote.d)} (${pct(quote.dp)})`:"No quote returned"}</small></div></div><div><button class="primary-button" id="watchToggle">${inWatch?"★ In watchlist":"＋ Add to watchlist"}</button></div></div><div class="detail-stats">${metrics.map(m=>`<div class="detail-stat"><span>${m[0]}</span><strong>${m[1]}</strong></div>`).join("")}<div class="detail-stat"><span>Market capitalisation</span><strong>${profile.marketCapitalization?number(profile.marketCapitalization)+" M":"Unavailable"}</strong></div><div class="detail-stat"><span>Shares outstanding</span><strong>${profile.shareOutstanding?number(profile.shareOutstanding)+" M":"Unavailable"}</strong></div><div class="detail-stat"><span>IPO date</span><strong>${escapeHTML(profile.ipo||"Unavailable")}</strong></div><div class="detail-stat"><span>Currency</span><strong>${escapeHTML(profile.currency||"Unavailable")}</strong></div></div><p class="company-description">${profile.weburl?`Company website: <a href="${escapeHTML(profile.weburl)}" target="_blank" rel="noopener">${escapeHTML(profile.weburl)}</a>`:"Company website unavailable."} Company description is not supplied by this profile endpoint.</p></article><article class="panel"><div class="panel-heading"><div><h3>${escapeHTML(symbol)} price history</h3><p>Historical candles are subject to Finnhub plan entitlements.</p></div><select id="detailRange"><option value="1M">1 month</option><option value="3M">3 months</option><option value="6M">6 months</option><option value="1Y">1 year</option></select></div><div class="chart-wrap"><canvas id="detailChart"></canvas><div class="chart-empty" id="detailChartEmpty">Checking historical data availability…</div></div></article><article class="panel"><div class="panel-heading"><div><h3>Company news</h3><p>Latest available news for ${escapeHTML(symbol)}</p></div></div><div id="companyNews" class="news-list"></div></article>`;
      $("watchToggle").addEventListener("click",()=>toggleWatch(symbol));
      loadDetailChart(symbol,"1M");
      loadCompanyNews(symbol);
      renderRecent();
    }catch(e){$("stockDetail").innerHTML=`<div class="panel"><p class="negative">${escapeHTML(e.message)}</p><p class="muted">Check the ticker, API key and Finnhub subscription permissions.</p></div>`;}
  }
  async function loadDetailChart(symbol,range){
    const canvas=$("detailChart"),empty=$("detailChartEmpty");if(!canvas)return;
    const days={"1M":30,"3M":90,"6M":180,"1Y":365}[range]||30,to=Math.floor(Date.now()/1000),from=to-days*86400;
    try{const data=await api("/stock/candle",{symbol,resolution:"D",from,to});if(data.s!=="ok"||!data.c?.length)throw new Error("No candle data returned; this endpoint may require a paid plan.");drawLineChart(canvas,window.detailChart,data.t.map(t=>new Date(t*1000).toLocaleDateString()),data.c,"Close");window.detailChart=window.__lastChart;empty.classList.add("hidden");}
    catch(e){empty.textContent=e.message;}
  }
  document.addEventListener("change",e=>{if(e.target.id==="detailRange"&&selectedStock)loadDetailChart(selectedStock,e.target.value);});
  async function loadCompanyNews(symbol){
    const el=$("companyNews");if(!el)return;el.innerHTML=`<p class="muted">Loading company news…</p>`;
    const to=todayISO(),from=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
    try{const items=await api("/company-news",{symbol,from,to},300000);el.innerHTML=items.slice(0,8).map(newsItemHTML).join("")||"No company news returned for this symbol/date range.";}
    catch(e){el.innerHTML=`<p class="muted">${escapeHTML(e.message)} Company news availability varies by symbol and subscription.</p>`;}
  }
  function toggleWatch(symbol){
    const list=read(STORE.watch,[]);const exists=list.includes(symbol);
    write(STORE.watch,exists?list.filter(x=>x!==symbol):[...list,symbol]);
    toast(exists?`${symbol} removed from watchlist.`:`${symbol} added to watchlist.`);
    if(selectedStock)openStock(selectedStock);renderWatchlist();loadDashboard();
  }
  async function renderWatchlist(){
    const list=read(STORE.watch,[]);$("watchlistEmpty").classList.toggle("show",!list.length);
    const rows=[];
    for(const s of list){try{const [q,p]=await Promise.all([getQuote(s),getProfile(s)]);rows.push({s,q,p});}catch{rows.push({s,q:null,p:{name:s}});}}
    $("watchlistTable").innerHTML=rows.map(x=>`<tr><td><strong>${escapeHTML(x.s)}</strong></td><td>${escapeHTML(x.p.name||x.s)}</td><td>${validQuote(x.q)?money(x.q.c):"Unavailable"}</td><td class="${changeClass(x.q?.d)}">${x.q&&validQuote(x.q)?signedMoney(x.q.d):"—"}</td><td class="${changeClass(x.q?.dp)}">${x.q&&validQuote(x.q)?pct(x.q.dp):"—"}</td><td><button class="small-action" data-remove-watch="${escapeHTML(x.s)}">Remove</button></td></tr>`).join("");
    document.querySelectorAll("[data-remove-watch]").forEach(b=>b.addEventListener("click",()=>toggleWatch(b.dataset.removeWatch)));
  }
  $("refreshWatchlist").addEventListener("click",async()=>{for(const s of read(STORE.watch,[])){try{await getQuote(s,true);}catch(e){toast(e.message,"error");}}renderWatchlist();toast("Watchlist refresh completed.");});

  $("openHoldingForm").addEventListener("click",()=>$("holdingFormPanel").hidden=false);
  $("closeHoldingForm").addEventListener("click",()=>$("holdingFormPanel").hidden=true);
  $("holdingForm").addEventListener("submit",e=>{
    e.preventDefault();const symbol=$("holdingSymbol").value.trim().toUpperCase(),price=Number($("holdingPrice").value),quantity=Number($("holdingQuantity").value);
    if(!symbol||price<=0||quantity<=0)return toast("Enter a valid symbol, purchase price and quantity.","error");
    const holdings=read(STORE.holdings,[]);holdings.push({id:Date.now(),symbol,price,quantity});write(STORE.holdings,holdings);
    e.target.reset();$("holdingFormPanel").hidden=true;renderPortfolio();loadDashboard();toast(`${symbol} holding saved.`);
  });
  async function renderPortfolio(){
    const holdings=read(STORE.holdings,[]),rows=[];
    for(const h of holdings){let q=null;try{q=await getQuote(h.symbol);}catch{}rows.push({...h,q});}
    const cost=rows.reduce((s,h)=>s+h.price*h.quantity,0),value=rows.reduce((s,h)=>s+(validQuote(h.q)?h.q.c:h.price)*h.quantity,0),gain=value-cost;
    $("portfolioValue").textContent=money(value);$("portfolioCost").textContent=money(cost);$("portfolioGain").textContent=signedMoney(gain);$("portfolioGain").className=changeClass(gain);$("portfolioGainPct").textContent=`${cost?(gain/cost*100).toFixed(2):"0.00"}% return`;
    $("portfolioTable").innerHTML=rows.map(h=>{const current=validQuote(h.q)?h.q.c:null,val=(current??h.price)*h.quantity,pl=val-h.price*h.quantity;return `<tr><td><strong>${escapeHTML(h.symbol)}</strong></td><td>${number(h.quantity)}</td><td>${money(h.price)}</td><td>${current?money(current):"Unavailable"}</td><td>${money(val)}</td><td class="${changeClass(pl)}">${signedMoney(pl)}</td><td><button class="small-action" data-delete-holding="${h.id}">Remove</button></td></tr>`;}).join("");
    $("portfolioEmpty").classList.toggle("show",!rows.length);
    document.querySelectorAll("[data-delete-holding]").forEach(b=>b.addEventListener("click",()=>{write(STORE.holdings,read(STORE.holdings,[]).filter(h=>h.id!==Number(b.dataset.deleteHolding)));renderPortfolio();loadDashboard();}));
  }

  async function getNews(category){
    if(newsCache.has(category)&&Date.now()-newsCache.get(category).time<300000)return newsCache.get(category).data;
    const data=await api("/news",{category},300000);newsCache.set(category,{time:Date.now(),data});return data;
  }
  function newsItemHTML(item){
    const url=/^https?:\/\//i.test(item.url||"")?item.url:"#";
    return `<div class="news-item"><a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(item.headline||"Untitled financial news")}</a><div class="news-meta">${escapeHTML(item.source||"Source unavailable")} · ${escapeHTML(dateLabel(item.datetime))}</div>${item.summary?`<p>${escapeHTML(item.summary.slice(0,260))}${item.summary.length>260?"…":""}</p>`:""}</div>`;
  }
  async function loadNews(category){
    currentNewsCategory=category;$("newsGrid").innerHTML=`<div class="panel"><p class="muted">Loading ${category} news…</p></div>`;
    try{const items=await getNews(category);$("newsGrid").innerHTML=items.slice(0,30).map(item=>`<article class="news-card"><div class="news-meta">${escapeHTML(item.source||"Source unavailable")} · ${escapeHTML(dateLabel(item.datetime))}</div><a href="${escapeHTML(/^https?:\/\//i.test(item.url||"")?item.url:"#")}" target="_blank" rel="noopener noreferrer">${escapeHTML(item.headline||"Untitled headline")}</a><p>${escapeHTML((item.summary||"No summary supplied.").slice(0,320))}</p></article>`).join("")||`<div class="panel">No news items returned for this category.</div>`;}
    catch(e){$("newsGrid").innerHTML=`<div class="panel"><p class="negative">${escapeHTML(e.message)}</p><p class="muted">News access depends on your API key and subscription.</p></div>`;}
  }
  document.querySelectorAll("[data-category]").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll("[data-category]").forEach(x=>x.classList.toggle("active",x===b));loadNews(b.dataset.category);}));
  $("refreshNews").addEventListener("click",()=>{newsCache.delete(currentNewsCategory);loadNews(currentNewsCategory);});
  $("refreshNews").addEventListener("click",()=>loadDashboardNews());

  async function runCompare(){
    if(!requireKey())return;const symbols=[...new Set($("compareSymbols").value.toUpperCase().split(",").map(x=>x.trim()).filter(Boolean))].slice(0,4);
    if(!symbols.length)return toast("Enter at least one ticker symbol.","error");
    const labels=[],values=[];
    for(const s of symbols){try{const q=await getQuote(s,true);if(validQuote(q)){labels.push(s);values.push(Number(q.dp)||0);}}catch{}}
    if(!labels.length){toast("No comparable quote data returned.","error");return;}
    if(compareChart)compareChart.destroy();
    compareChart=new Chart($("compareChart"),{type:"bar",data:{labels,datasets:[{label:"Daily change (%)",data:values,backgroundColor:values.map(v=>v>=0?"#25a77c":"#d95765"),borderRadius:5}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{grid:{display:false}},y:{ticks:{callback:v=>v+"%"}}}}});
  }
  $("compareButton").addEventListener("click",runCompare);
  function renderRecent(){
    const recent=read(STORE.recent,[]);
    $("recentList").innerHTML=recent.map(s=>`<div class="quote-row"><div class="quote-name"><span class="ticker-badge">${escapeHTML(s)}</span><div><strong>${escapeHTML(s)}</strong><small>Recently viewed</small></div></div><button class="small-action" data-recent="${escapeHTML(s)}">Open</button></div>`).join("")||`<p class="muted">No recently viewed companies.</p>`;
    document.querySelectorAll("[data-recent]").forEach(b=>b.addEventListener("click",()=>openStock(b.dataset.recent)));
  }

  $("openAlertForm").addEventListener("click",()=>$("alertFormPanel").hidden=false);
  $("closeAlertForm").addEventListener("click",()=>$("alertFormPanel").hidden=true);
  $("alertForm").addEventListener("submit",e=>{
    e.preventDefault();const symbol=$("alertSymbol").value.trim().toUpperCase(),target=Number($("alertTarget").value),condition=$("alertCondition").value;
    if(!symbol||target<=0)return toast("Enter a valid symbol and target price.","error");
    const alerts=read(STORE.alerts,[]);alerts.push({id:Date.now(),symbol,target,condition,triggered:false,created:new Date().toISOString()});write(STORE.alerts,alerts);
    e.target.reset();$("alertFormPanel").hidden=true;renderAlerts();loadDashboard();toast("Price alert saved.");
  });
  function renderAlerts(){
    const alerts=read(STORE.alerts,[]);$("alertsEmpty").classList.toggle("show",!alerts.length);
    $("alertsList").innerHTML=alerts.map(a=>`<div class="alert-row"><div><strong>${escapeHTML(a.symbol)} · ${a.condition==="above"?"At or above":"At or below"} ${money(a.target)}</strong><small>${a.triggered?"Triggered":"Waiting for matching quote"} · Created ${new Date(a.created).toLocaleDateString()}</small></div><div><span class="alert-state">${a.triggered?"Triggered":"Active"}</span> <button class="small-action" data-delete-alert="${a.id}">Remove</button></div></div>`).join("");
    document.querySelectorAll("[data-delete-alert]").forEach(b=>b.addEventListener("click",()=>{write(STORE.alerts,read(STORE.alerts,[]).filter(a=>a.id!==Number(b.dataset.deleteAlert)));renderAlerts();loadDashboard();}));
    const notifications=read(STORE.notifications,[]);
    $("notificationsList").innerHTML=notifications.map(n=>`<div class="notification"><strong>${escapeHTML(n.message)}</strong><small>${new Date(n.time).toLocaleString()}</small></div>`).join("")||`<p class="muted">No alerts have been triggered.</p>`;
  }
  async function checkAlerts(){
    const alerts=read(STORE.alerts,[]),notifications=read(STORE.notifications,[]);
    for(const a of alerts.filter(x=>!x.triggered)){
      try{const q=await getQuote(a.symbol,true);if(!validQuote(q))continue;
        const hit=a.condition==="above"?q.c>=a.target:q.c<=a.target;
        if(hit){a.triggered=true;notifications.unshift({message:`${a.symbol} reached ${money(q.c)} (target ${money(a.target)}).`,time:new Date().toISOString()});toast(`${a.symbol} price alert triggered.`);}
      }catch(e){toast(`${a.symbol}: ${e.message}`,"error");}
    }
    write(STORE.alerts,alerts);write(STORE.notifications,notifications.slice(0,30));renderAlerts();loadDashboard();
  }
  $("checkAlerts").addEventListener("click",checkAlerts);

  $("apiForm").addEventListener("submit",e=>{
    e.preventDefault();apiKey=$("apiKeyInput").value.trim();
    if(!apiKey){toast("Enter a Finnhub API key.","error");return;}
    localStorage.setItem(STORE.key,apiKey);quoteCache.clear();profileCache.clear();newsCache.clear();candleCache.clear();
    $("apiMessage").textContent="API key saved in this browser. Test the connection before relying on the dashboard.";
    setConnection("Key saved · not yet tested");toast("API key saved locally.");
  });
  $("testApi").addEventListener("click",async()=>{
    if(!apiKey)return toast("Save an API key first.","error");
    $("apiMessage").textContent="Testing Finnhub connection…";
    try{const data=await api("/quote",{symbol:"AAPL"});$("apiMessage").textContent=validQuote(data)?"Connection successful. AAPL quote data received.":"API responded, but no AAPL quote was returned.";setConnection("API connection tested",validQuote(data));toast("Finnhub connection test completed.");}
    catch(e){$("apiMessage").textContent=e.message;setConnection("Connection error");toast(e.message,"error");}
  });
  $("clearApi").addEventListener("click",()=>{apiKey="";localStorage.removeItem(STORE.key);$("apiKeyInput").value="";$("apiMessage").textContent="Saved API key removed.";setConnection("Awaiting API key");toast("API key removed from this browser.");});
  $("clearLocalData").addEventListener("click",()=>{
    if(!confirm("Clear watchlist, holdings, alerts, notifications, recent searches and theme preference? The API key will be retained."))return;
    [STORE.watch,STORE.holdings,STORE.alerts,STORE.recent,STORE.notifications,STORE.theme].forEach(k=>localStorage.removeItem(k));
    applyTheme("light");renderAlerts();renderWatchlist();renderPortfolio();loadDashboard();toast("Local application data cleared.");
  });
  $("refreshWatchlist").addEventListener("click",()=>{});
  // Initial rendering: do not invent prices or news when no API key exists.
  renderRecent();renderAlerts();renderWatchlist();renderPortfolio();
  if(apiKey){setConnection("API key saved · loading");loadDashboard().catch(e=>{setConnection("API request error");toast(e.message,"error");});}
  else{
    setConnection("Awaiting API key");
    $("marketPulse").innerHTML=`<div class="inline-empty show">Connect Finnhub in Settings to load real market quotes.</div>`;
    $("moversTable").innerHTML=`<tr><td colspan="5">Live market data has not been connected.</td></tr>`;
    $("heatmap").innerHTML=`<div class="inline-empty show">Performance board will populate from actual retrieved quotes.</div>`;
    $("dashboardNews").innerHTML=`<p class="muted">Connect your API key to load financial news.</p>`;
    $("chartEmpty").textContent="Connect Finnhub in Settings to check historical data availability.";
  }
  $("chartSymbol").value="AAPL";
})();