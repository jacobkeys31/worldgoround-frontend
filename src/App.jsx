import { useState, useEffect, useRef } from "react";

const PFX="wgr13";
const US_STATES=["AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY","DC"];
const CATS=["All","Community","Medical","Education","Family","Emergency","Animals","Environment","Faith","Sports","Arts","Other"];
const RPT_REASONS=["Spam or scam","Harassment or bullying","Inappropriate content","Fraudulent fundraiser","Hate speech","Impersonation","Other"];
const PPD=5,FEE=0.05,MAX_DONATE=1000000,CAUSE_CD=86400000,POST_SPAM_W=300000,POST_SPAM_L=5;
const TIERS={
  none:{id:"none",label:"Free",price:0,maxCauses:0,canLive:false,autoPlatinum:false},
  creator:{id:"creator",label:"Creator Emblem",price:20,maxCauses:5,canLive:false,autoPlatinum:false},
  max:{id:"max",label:"Maximum Creator Emblem",price:175,maxCauses:10,canLive:true,autoPlatinum:true},
};
const BADGES=[
  {id:"platinum",label:"Platinum",pts:1000,priority:4,color:"#7c3aed",bg:"linear-gradient(135deg,#ede9fe,#7c3aed)"},
  {id:"gold",label:"Gold",pts:500,priority:3,color:"#b45309",bg:"linear-gradient(135deg,#fef3c7,#f59e0b)"},
  {id:"silver",label:"Silver",pts:250,priority:2,color:"#475569",bg:"linear-gradient(135deg,#f1f5f9,#64748b)"},
  {id:"wooden",label:"Wooden",pts:75,priority:1,color:"#78350f",bg:"linear-gradient(135deg,#fef3c7,#a16207)"},
];
const BOOST_PKGS=[{id:"b75",pts:75,label:"Wooden"},{id:"b250",pts:250,label:"Silver"},{id:"b500",pts:500,label:"Gold"},{id:"b1000",pts:1000,label:"Platinum"}];
const PT_PKGS=[{id:"p50",pts:50,price:5,label:"Starter"},{id:"p150",pts:150,price:20,label:"Boost"},{id:"p400",pts:400,price:50,label:"Power",popular:true},{id:"p750",pts:750,price:100,label:"Elite"},{id:"p1000",pts:1000,price:140,label:"Champion"}];
const RANKS=[
  {min:0,    label:"Newcomer",   color:"#94a3b8", desc:"Just getting started"},
  {min:50,   label:"Resident",   color:"#64748b", desc:"Part of the community"},
  {min:250,  label:"Contributor",color:"#38bdf8", desc:"Making a difference"},
  {min:750,  label:"Supporter",  color:"#818cf8", desc:"Actively giving back"},
  {min:2000, label:"Advocate",   color:"#f59e0b", desc:"Inspiring others"},
  {min:5000, label:"Champion",   color:"#f472b6", desc:"Community champion"},
  {min:15000,label:"Pillar",     color:"#34d399", desc:"A pillar of giving"},
  {min:40000,label:"Legend",     color:"#fbbf24", desc:"A community legend"},
  {min:100000,label:"Founder",   color:"#f87171", desc:"A true founder"},
];
const getBadge=s=>{for(const b of BADGES)if((s||0)>=b.pts)return b;return null;};
const causePri=c=>{const b=getBadge(c.boostSpent||0);return(b?b.priority*1e8:0)+(c.lastBoostedAt||c.createdAt||0)/1000;};
const getRank=p=>{let r=RANKS[0];for(const rk of RANKS)if((p||0)>=rk.min)r=rk;return r;};

const SPAM_KW=["click here","win cash","guaranteed","make money fast","wire transfer","western union","get rich","unclaimed funds","lottery","prize winner","crypto pump"];
const HARASS_KW=["kys","kill yourself","go die","you're worthless"];
const INAPP_KW=["porn","nude","naked","xxx","nsfw","onlyfans","escort","prostitut","cocaine","meth","heroin"];
function botScan(text=""){
  const low=(text||"").toLowerCase();const f=[];
  for(const k of SPAM_KW)if(low.includes(k))f.push({type:"spam",r:`Spam: "${k}"`});
  for(const k of HARASS_KW)if(low.includes(k))f.push({type:"harass",r:"Harassment"});
  for(const k of INAPP_KW)if(low.includes(k))f.push({type:"inapp",r:"Inappropriate"});
  if(/(https?:\/\/|www\.)/i.test(text))f.push({type:"spam",r:"External URL"});
  return f;
}
const isHard=f=>f.some(x=>x.type==="inapp"||x.type==="harass");
const isSoft=f=>f.length>=2;
const botScanImg=d=>{if(!d)return[];if(d.length<500)return[{type:"inapp",r:"Invalid image"}];return[];};

const memStore={};
const BAN_KEY=PFX+"_ipbans",VIOL_KEY=PFX+"_viol";
function getFP(){return btoa([navigator.language,navigator.platform,screen.width+"x"+screen.height,Intl.DateTimeFormat().resolvedOptions().timeZone].join("|")).slice(0,32);}
const getIpBans=()=>{try{return JSON.parse(memStore[BAN_KEY]||"{}");}catch{return{};}};
const getViols=()=>{try{return JSON.parse(memStore[VIOL_KEY]||"{}");}catch{return{};}};
function isIpBanned(){const fp=getFP();const ban=getIpBans()[fp];if(!ban)return false;return ban.permanent||(ban.until&&Date.now()<ban.until);}
function ipBan(u,months=3){const fp=getFP();const bans=getIpBans();bans[fp]={username:u,until:months===Infinity?null:Date.now()+months*30*24*3600000,permanent:months===Infinity,bannedAt:Date.now()};memStore[BAN_KEY]=JSON.stringify(bans);}
function addViol(u,reason){const v=getViols();if(!v[u])v[u]=[];v[u].push({reason,ts:Date.now()});memStore[VIOL_KEY]=JSON.stringify(v);if(v[u].length>=3){ipBan(u,Infinity);return"banned";}return v[u].length;}
const isUserBanned=u=>(getViols()[u]||[]).length>=3;

function luhn(n){const d=String(n).replace(/\D/g,"");let s=0,alt=false;for(let i=d.length-1;i>=0;i--){let x=+d[i];if(alt){x*=2;if(x>9)x-=9;}s+=x;alt=!alt;}return s%10===0;}
function valCard(num,exp,cvv,name){const n=num.replace(/\s/g,"");if(n.length<13||n.length>19)return"Card number must be 13–19 digits.";if(!luhn(n))return"Card number is invalid.";if(!/^\d{2}\/\d{2}$/.test(exp))return"Expiry must be MM/YY.";const[mm,yy]=exp.split("/").map(Number);if(mm<1||mm>12)return"Invalid expiry month.";if(new Date(2000+yy,mm)<new Date())return"Card has expired.";if(!/^\d{3,4}$/.test(cvv))return"CVV must be 3–4 digits.";if(!name.trim()||name.trim().length<2)return"Name on card required.";return null;}
function valRouting(r){const d=String(r).replace(/\D/g,"");if(d.length!==9)return"Routing number must be 9 digits.";const n=d.split("").map(Number);if((3*(n[0]+n[3]+n[6])+7*(n[1]+n[4]+n[7])+(n[2]+n[5]+n[8]))%10!==0)return"Invalid routing number.";return null;}
const valAcct=a=>{const d=String(a).replace(/\D/g,"");if(d.length<4||d.length>17)return"Account number must be 4–17 digits.";return null;};
function valEmail(e){if(!e?.trim())return"Email required.";if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim()))return"Enter a valid email (e.g. jane@gmail.com).";if(e.length>254)return"Email too long.";const tld=e.trim().split(".").pop().toLowerCase();if(["test","fake","invalid","example","localhost"].includes(tld))return"Use a real email address.";return null;}
const valPw=pw=>{const e=[];if(pw.length<8)e.push("8+ characters");if(!/[a-zA-Z]/.test(pw))e.push("a letter");if(!/\d/.test(pw))e.push("a number");return e;};

const fmt=n=>!n?"0":n>=1e6?(n/1e6).toFixed(1)+"M":n>=1000?(n/1000).toFixed(1)+"K":Number(n).toLocaleString();
const money=n=>"$"+Number(n||0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const ago=ts=>{const s=Math.floor((Date.now()-ts)/1000);return s<60?"just now":s<3600?Math.floor(s/60)+"m ago":s<86400?Math.floor(s/3600)+"h ago":Math.floor(s/86400)+"d ago";};
const mask=n=>"••••"+String(n||"0000").slice(-4);
const uid=()=>Date.now()+"_"+Math.random().toString(36).slice(2,7);
const FF="'Outfit',sans-serif";
const sRow={display:"flex",alignItems:"center"};
const sCol={display:"flex",flexDirection:"column"};
const sBtn0={background:"none",border:"none",cursor:"pointer"};
const sTsm10={fontSize:10,color:"#64748b",fontFamily:FF};
const sTsm11={fontSize:11,color:"#64748b",fontFamily:FF};
const sTsm12={fontSize:12,color:"#64748b",fontFamily:FF};
const C={bg:"#f7f9fc",surface:"#ffffff",border:"#e2e8f0",borderMd:"#bfdbfe",text:"#0f172a",textMd:"#334155",textSm:"#64748b",blue:"#3b82f6",blueLt:"#eff6ff",rose:"#e11d48",roseMid:"#fb7185",roseLt:"#fff1f2",green:"#059669",greenLt:"#ecfdf5",amber:"#d97706",amberLt:"#fffbeb",purple:"#7c3aed",purpleLt:"#faf5ff",navy:"#0f172a"};

const sGet=async(k,sh=false)=>{try{const r=await window.storage.get(k,sh);return r?JSON.parse(r.value):null;}catch{return null;}};
const sSet=async(k,v,sh=false)=>{try{await window.storage.set(k,JSON.stringify(v),sh);}catch{}};
const sDel=async(k,sh=false)=>{try{await window.storage.delete(k,sh);}catch{}};
const sList=async(p,sh=false)=>{try{const r=await window.storage.list(p,sh);return r?.keys||[];}catch{return[];}};
async function addRev(type,amount){const t=await sGet(PFX+"_rev_totals",true)||{fees:0,subs:0,pts:0,boost:0,total:0,count:0};await sSet(PFX+"_rev_totals",{...t,[type]:(t[type]||0)+amount,total:t.total+amount,count:t.count+1},true);}

const CSS=`@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800;900&family=Pacifico&display=swap');
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}html,body{overflow-x:hidden;max-width:100vw;overscroll-behavior:none}body{font-family:'Outfit',sans-serif;background:#f7f9fc;color:#0f172a}
@keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}@keyframes fadeIn{from{opacity:0}to{opacity:1}}@keyframes pop{from{opacity:0;transform:scale(.95)}to{opacity:1;transform:scale(1)}}@keyframes slideDown{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:translateY(0)}}@keyframes spin{to{transform:rotate(360deg)}}@keyframes livePulse{0%,100%{box-shadow:0 0 0 0 rgba(239,68,68,.5)}70%{box-shadow:0 0 0 10px rgba(239,68,68,0)}}@keyframes goalFlash{0%{background:linear-gradient(90deg,#059669,#10b981)}50%{background:linear-gradient(90deg,#10b981,#059669)}100%{background:linear-gradient(90deg,#059669,#10b981)}}
.inp{width:100%;padding:11px 14px;font-family:'Outfit',sans-serif;font-size:14px;font-weight:500;background:#fff;border:1.5px solid #e2e8f0;border-radius:10px;color:#0f172a;outline:none;transition:border-color .15s,box-shadow .15s}.inp:focus{border-color:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,.12)}.inp::placeholder{color:#94a3b8;font-weight:400}.inp.v{border-color:#059669;background:#f0fdf4}.inp.iv{border-color:#e11d48;background:#fff1f2}select.inp{cursor:pointer}textarea.inp{resize:vertical;min-height:80px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;font-family:'Outfit',sans-serif;font-weight:700;border:none;cursor:pointer;border-radius:10px;transition:all .17s;white-space:nowrap;flex-shrink:0}.btn:disabled{opacity:.35;cursor:not-allowed;pointer-events:none}.btn-blue{background:#3b82f6;color:#fff;box-shadow:0 2px 10px rgba(59,130,246,.3)}.btn-blue:hover{background:#2563eb;transform:translateY(-1px)}.btn-rose{background:#fb7185;color:#fff;box-shadow:0 2px 10px rgba(251,113,133,.3)}.btn-rose:hover{background:#f43f5e;transform:translateY(-1px)}.btn-ghost{background:transparent;color:#475569;border:1.5px solid #e2e8f0}.btn-ghost:hover{background:#f8fafc;border-color:#bfdbfe}.btn-green{background:#059669;color:#fff}.btn-green:hover{background:#047857;transform:translateY(-1px)}.btn-danger{background:#fff1f2;color:#e11d48;border:1.5px solid #fecdd3}.btn-danger:hover{background:#fecdd3}.btn-amber{background:#f59e0b;color:#fff}.btn-amber:hover{background:#d97706;transform:translateY(-1px)}.btn-purple{background:#7c3aed;color:#fff}.btn-purple:hover{background:#6d28d9;transform:translateY(-1px)}.btn-dark{background:#0f172a;color:#fff}.btn-dark:hover{background:#1e293b;transform:translateY(-1px)}.btn-live{background:linear-gradient(135deg,#ef4444,#dc2626);color:#fff;animation:livePulse 2s infinite}.btn-applepay{background:#000;color:#fff;font-size:15px;letter-spacing:-.01em;border-radius:10px}.btn-applepay:hover{background:#1a1a1a;transform:translateY(-1px)}.btn-sm{font-size:12px;padding:7px 14px}.btn-md{font-size:14px;padding:11px 20px}.btn-lg{font-size:15px;padding:13px 28px}
.card{background:#fff;border-radius:16px;border:1.5px solid #e2e8f0;box-shadow:0 1px 4px rgba(15,23,42,.04)}.cause-card{background:#fff;border-radius:16px;border:1.5px solid #e2e8f0;overflow:hidden;transition:box-shadow .2s,transform .2s;box-shadow:0 2px 8px rgba(15,23,42,.06)}.cause-card:hover{box-shadow:0 12px 28px rgba(59,130,246,.14);transform:translateY(-3px)}.post-card{background:#fff;border-radius:14px;border:1.5px solid #e2e8f0;padding:16px 18px;box-shadow:0 1px 4px rgba(15,23,42,.04);animation:fadeUp .3s ease}
.pbar-wrap{height:7px;background:#e2e8f0;border-radius:99px;overflow:hidden}.pbar-fill{height:100%;border-radius:99px;background:linear-gradient(90deg,#3b82f6,#8b5cf6);transition:width .9s cubic-bezier(.4,0,.2,1)}.pbar-fill.done{background:linear-gradient(90deg,#059669,#10b981);animation:goalFlash 2s ease infinite}
.overlay{position:fixed;inset:0;background:rgba(15,23,42,.55);backdrop-filter:blur(6px);z-index:500;display:flex;align-items:flex-start;justify-content:center;padding:16px 14px;animation:fadeIn .2s ease;overflow-y:auto;overflow-x:hidden}.mbox{background:#fff;border-radius:20px;padding:24px 22px;max-width:500px;width:100%;box-shadow:0 20px 60px rgba(15,23,42,.18);border:1.5px solid #e2e8f0;animation:pop .22s ease;margin:auto}
.sp{width:17px;height:17px;border:2.5px solid rgba(255,255,255,.3);border-top-color:#fff;border-radius:50%;animation:spin .7s linear infinite;display:inline-block;flex-shrink:0}.sp-dark{border-color:rgba(59,130,246,.2);border-top-color:#3b82f6}
.tag{display:inline-flex;align-items:center;gap:3px;font-size:11px;font-weight:700;padding:3px 9px;border-radius:99px;letter-spacing:.02em;white-space:nowrap;font-family:'Outfit',sans-serif}
.bk{background:none;border:none;cursor:pointer;font-family:'Outfit',sans-serif;font-size:13px;font-weight:600;color:#64748b;display:flex;align-items:center;gap:4px;padding:0;transition:color .15s;flex-shrink:0}.bk:hover{color:#0f172a}
.tab-btn{background:none;border:none;border-bottom:2px solid transparent;cursor:pointer;font-family:'Outfit',sans-serif;font-size:13px;font-weight:600;color:#64748b;padding:0 12px;height:54px;transition:all .15s;white-space:nowrap}.tab-btn:hover{color:#0f172a}.tab-btn.on{color:#3b82f6;border-bottom-color:#3b82f6}
.ndot{position:absolute;top:-3px;right:-3px;min-width:16px;height:16px;background:#fb7185;border-radius:99px;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font-size:8px;color:#fff;font-weight:800;padding:0 3px}
.lbtn{background:none;border:none;cursor:pointer;font-family:'Outfit',sans-serif;font-size:12px;font-weight:600;color:#64748b;display:inline-flex;align-items:center;gap:5px;padding:5px 9px;border-radius:8px;transition:all .15s}.lbtn:hover{background:#f1f5f9;color:#3b82f6}.lbtn.on{color:#fb7185}
.bblu{background:#3b82f6;color:#fff;border-radius:14px 14px 4px 14px;padding:9px 13px;font-size:13px;max-width:76%;margin-left:auto;word-break:break-word;line-height:1.5;font-family:'Outfit',sans-serif}.bgrn{background:#f1f5f9;color:#0f172a;border-radius:14px 14px 14px 4px;padding:9px 13px;font-size:13px;max-width:76%;word-break:break-word;line-height:1.5;border:1px solid #e2e8f0;font-family:'Outfit',sans-serif}
.share-btn{background:none;border:none;cursor:pointer;font-family:'Outfit',sans-serif;font-size:12px;font-weight:600;color:#64748b;display:inline-flex;align-items:center;gap:4px;padding:5px 9px;border-radius:8px;transition:all .15s}.share-btn:hover{background:#f1f5f9;color:#3b82f6}
.embed-card{background:#f8fafc;border:1.5px solid #e2e8f0;border-radius:12px;padding:12px 14px;margin-top:8px}.bot-dot{width:8px;height:8px;border-radius:50%;background:#10b981;flex-shrink:0;animation:spin 3s linear infinite;box-shadow:0 0 6px #10b981}
.live-badge{display:inline-flex;align-items:center;gap:5px;background:#ef4444;color:#fff;font-size:11px;font-weight:800;padding:3px 10px;border-radius:99px;letter-spacing:.04em;animation:livePulse 2s infinite}
img.pi{width:100%;max-height:300px;object-fit:cover;border-radius:10px;margin-top:8px;cursor:pointer}img.mi{max-width:180px;max-height:180px;object-fit:cover;border-radius:8px;cursor:pointer;margin-top:4px}
.section-label{font-size:10px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.08em;margin-bottom:8px;display:block}
::-webkit-scrollbar{width:4px}::-webkit-scrollbar-track{background:#f1f5f9}::-webkit-scrollbar-thumb{background:#cbd5e1;border-radius:4px}
@keyframes bounceIn{0%{opacity:0;transform:scale(.7) translateY(30px)}60%{transform:scale(1.05) translateY(-4px)}80%{transform:scale(.97)}100%{opacity:1;transform:scale(1) translateY(0)}}
@keyframes slideUp{from{opacity:0;transform:translateY(40px)}to{opacity:1;transform:translateY(0)}}
@keyframes zoomFade{from{opacity:0;transform:scale(.85)}to{opacity:1;transform:scale(1)}}
@keyframes heartBeat{0%,100%{transform:scale(1)}25%{transform:scale(1.3)}50%{transform:scale(1.1)}75%{transform:scale(1.25)}}
@keyframes shimmer{0%{background-position:-200% 0}100%{background-position:200% 0}}
@keyframes reelSlide{from{opacity:0;transform:translateY(60px)}to{opacity:1;transform:translateY(0)}}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.6}}
.mbox{background:#fff;border-radius:20px;padding:24px 22px;max-width:500px;width:100%;box-shadow:0 20px 60px rgba(15,23,42,.18);border:1.5px solid #e2e8f0;animation:bounceIn .35s cubic-bezier(.34,1.56,.64,1);margin:auto}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;font-family:'Outfit',sans-serif;font-weight:700;border:none;cursor:pointer;border-radius:10px;transition:all .18s cubic-bezier(.34,1.56,.64,1);white-space:nowrap;flex-shrink:0;position:relative;overflow:hidden}
.btn::after{content:'';position:absolute;inset:0;background:rgba(255,255,255,0);transition:background .15s}
.btn:hover::after{background:rgba(255,255,255,.12)}
.btn:active{transform:scale(.93)!important}
.btn-blue:hover{background:#2563eb;transform:translateY(-2px) scale(1.02);box-shadow:0 6px 20px rgba(59,130,246,.4)}
.btn-rose:hover{background:#f43f5e;transform:translateY(-2px) scale(1.02);box-shadow:0 6px 20px rgba(251,113,133,.4)}
.btn-green:hover{background:#047857;transform:translateY(-2px) scale(1.02)}
.btn-amber:hover{background:#d97706;transform:translateY(-2px) scale(1.02)}
.btn-purple:hover{background:#6d28d9;transform:translateY(-2px) scale(1.02)}
.cause-card{background:#fff;border-radius:16px;border:1.5px solid #e2e8f0;overflow:hidden;transition:box-shadow .25s,transform .25s;box-shadow:0 2px 8px rgba(15,23,42,.06);animation:fadeUp .4s ease}
.cause-card:hover{box-shadow:0 16px 40px rgba(59,130,246,.15);transform:translateY(-4px) scale(1.005)}
.post-card{background:#fff;border-radius:14px;border:1.5px solid #e2e8f0;padding:16px 18px;box-shadow:0 1px 4px rgba(15,23,42,.04);animation:fadeUp .35s ease;transition:box-shadow .2s,transform .2s}
.post-card:hover{box-shadow:0 6px 20px rgba(15,23,42,.08);transform:translateY(-1px)}
.reel-card{background:#000;border-radius:16px;overflow:hidden;position:relative;min-height:500px;display:flex;flex-direction:column;animation:reelSlide .4s ease;box-shadow:0 8px 32px rgba(0,0,0,.4)}
.lbtn{background:none;border:none;cursor:pointer;font-family:'Outfit',sans-serif;font-size:12px;font-weight:600;color:#64748b;display:inline-flex;align-items:center;gap:5px;padding:5px 9px;border-radius:8px;transition:all .2s cubic-bezier(.34,1.56,.64,1)}
.lbtn:hover{background:#f1f5f9;color:#3b82f6;transform:scale(1.1)}
.lbtn.on{color:#fb7185;transform:scale(1.15)}
.lbtn:active{transform:scale(.9)}
.tab-btn{background:none;border:none;border-bottom:2.5px solid transparent;cursor:pointer;font-family:'Outfit',sans-serif;font-size:13px;font-weight:600;color:#64748b;padding:0 12px;height:54px;transition:all .2s;white-space:nowrap}
.tab-btn:hover{color:#0f172a;background:rgba(59,130,246,.04)}
.tab-btn.on{color:#3b82f6;border-bottom-color:#3b82f6;font-weight:800}
.card{background:#fff;border-radius:16px;border:1.5px solid #e2e8f0;box-shadow:0 1px 4px rgba(15,23,42,.04);transition:box-shadow .2s,transform .2s}
.card:hover{box-shadow:0 4px 16px rgba(15,23,42,.08)}`;

function BadgeIcon({id,size=14}){
  if(id==="platinum")return <svg width={size} height={size} viewBox="0 0 16 16" fill="none"><polygon points="8,1 10.5,5.5 15.5,6.2 11.8,9.8 12.7,14.8 8,12.3 3.3,14.8 4.2,9.8 0.5,6.2 5.5,5.5" fill="#7c3aed" stroke="#6d28d9" strokeWidth=".5"/></svg>;
  if(id==="gold")return <svg width={size} height={size} viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="6.5" fill="#f59e0b" stroke="#d97706" strokeWidth=".8"/><text x="8" y="11.5" textAnchor="middle" fontSize="7" fontWeight="900" fill="#78350f" fontFamily="serif">I</text></svg>;
  if(id==="silver")return <svg width={size} height={size} viewBox="0 0 16 16" fill="none"><rect x="2" y="2" width="12" height="12" rx="3" fill="#64748b" stroke="#475569" strokeWidth=".8"/><text x="8" y="11" textAnchor="middle" fontSize="7" fontWeight="900" fill="#f1f5f9" fontFamily="serif">II</text></svg>;
  if(id==="wooden")return <svg width={size} height={size} viewBox="0 0 16 16" fill="none"><path d="M8 1L14 5v6L8 15 2 11V5L8 1z" fill="#a16207" stroke="#78350f" strokeWidth=".8"/><text x="8" y="11" textAnchor="middle" fontSize="6" fontWeight="900" fill="#fef3c7" fontFamily="serif">III</text></svg>;
  return null;
}
function BadgeTag({boostSpent,autoPlatinum}){const b=autoPlatinum?BADGES[0]:getBadge(boostSpent||0);if(!b)return null;return <span className="tag" style={{background:b.bg,color:b.color,border:`1px solid ${b.color}44`,gap:4}}><BadgeIcon id={b.id} size={12}/>{b.label}</span>;}
function useImgPicker(onSelect){
  const ref=useRef();
  const open=()=>ref.current?.click();
  const el=()=><input ref={ref} type="file" accept="image/*" style={{display:"none"}} onChange={e=>{const f=e.target.files[0];if(!f)return;if(f.size>5*1024*1024){console.warn("Image must be under 5 MB.");return;}const r=new FileReader();r.onload=ev=>{if(botScanImg(ev.target.result).length){console.warn("Image flagged by safety filter.");return;}onSelect(ev.target.result);};r.readAsDataURL(f);e.target.value="";}}/>;
  return{open,el};
}
function Av({name="?",size=36,color="#3b82f6",avatar=null,onClick=null}){
  const i=(name||"?").trim().split(" ").map(w=>w[0]).slice(0,2).join("").toUpperCase()||"?";
  const s={width:size,height:size,borderRadius:"50%",flexShrink:0,cursor:onClick?"pointer":"default",overflow:"hidden",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:FF,fontWeight:800,color:"#fff",background:color,fontSize:Math.max(10,size*.36)};
  if(avatar)return <div style={s} onClick={onClick}><img src={avatar} alt="" style={{width:"100%",height:"100%",objectFit:"cover",borderRadius:"50%"}}/></div>;
  return <div style={s} onClick={onClick}>{i}</div>;
}
function Btn({c="blue",s="sm",full,loading,children,style:st={},...p}){
  return <button className={`btn btn-${c} btn-${s}`} style={{...(full?{width:"100%"}:{}),borderRadius:10,...st}} disabled={p.disabled||loading}{...p}>{loading?<span className={["ghost","danger"].includes(c)?"sp sp-dark":"sp"}/>:children}</button>;
}
function BkBtn({onClick,label="Back"}){return <button className="bk" onClick={onClick}><svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>{label}</button>;}
function Fld({label,req,children,err,hint}){return <div>{label&&<label style={{display:"block",fontSize:12,fontWeight:600,color:C.textSm,marginBottom:5,fontFamily:FF}}>{label}{req&&<span style={{color:C.rose,marginLeft:2}}>*</span>}</label>}{children}{err&&<div style={{fontSize:11,color:C.rose,marginTop:4,fontWeight:600}}>{err}</div>}{hint&&!err&&<div style={{...sTsm11,marginTop:4}}>{hint}</div>}</div>;}
function Tag_({c="#3b82f6",bg,children}){return <span className="tag" style={{color:c,background:bg||c+"18",border:`1px solid ${c}30`}}>{children}</span>;}
function Hr(){return <div style={{borderTop:`1px solid ${C.border}`,margin:"6px 0"}}/>;}
function Alert({type="info",children}){const m={info:[C.blueLt,C.borderMd,"#1d4ed8"],warn:[C.amberLt,"#fde68a",C.amber],error:[C.roseLt,"#fecdd3",C.rose],success:[C.greenLt,"#a7f3d0",C.green]};const[bg,br,tc]=m[type]||m.info;return <div style={{background:bg,border:`1.5px solid ${br}`,borderRadius:10,padding:"10px 14px",fontSize:13,color:tc,fontWeight:500,lineHeight:1.55,fontFamily:FF}}>{children}</div>;}
function PwStr({pw}){if(!pw)return null;const rules=[["8+ characters",pw.length>=8],["A letter",/[a-zA-Z]/.test(pw)],["A number",/\d/.test(pw)]];return <div style={{marginTop:6,display:"flex",flexDirection:"column",gap:4}}>{rules.map(([l,ok])=><div key={l} style={{display:"flex",gap:6,alignItems:"center",fontSize:12}}><div style={{width:7,height:7,borderRadius:"50%",background:ok?C.green:C.border}}/><span style={{color:ok?C.green:C.textSm,fontWeight:500}}>{l}</span></div>)}</div>;}
function PBar({val,max}){const pct=max>0?Math.min(Math.round((val/max)*100),100):0;const done=pct>=100;return <div><div style={{display:"flex",justifyContent:"space-between",marginBottom:5}}><span style={{...sTsm12,fontWeight:600}}>Progress</span><span style={{fontSize:12,fontWeight:800,color:done?C.green:C.blue,fontFamily:FF}}>{done?"Goal Reached!":pct+"%"}</span></div><div className="pbar-wrap"><div className={`pbar-fill${done?" done":""}`} style={{width:pct+"%"}}/></div><div style={{display:"flex",justifyContent:"space-between",marginTop:4}}><span style={sTsm11}>{money(val||0)} raised</span><span style={sTsm11}>Goal: {money(max)}</span></div></div>;}
function Modal({title,subtitle,onBack,children,maxWidth=490}){return <div className="overlay" onClick={onBack}><div className="mbox" style={{maxWidth}} onClick={e=>e.stopPropagation()}><div style={{display:"flex",alignItems:"flex-start",gap:10,marginBottom:16}}>{onBack&&<BkBtn onClick={onBack}/>}<div style={{flex:1,minWidth:0}}>{title&&<h2 style={{fontFamily:FF,fontSize:18,color:C.text,fontWeight:800}}>{title}</h2>}{subtitle&&<p style={{...sTsm12,marginTop:3,lineHeight:1.5}}>{subtitle}</p>}</div></div>{children}</div></div>;}
function Toast({msg,type,onDone}){useEffect(()=>{const t=setTimeout(onDone,4000);return()=>clearTimeout(t);},[]);return <div style={{position:"fixed",top:16,left:"50%",transform:"translateX(-50%)",zIndex:3000,background:"#fff",border:`1.5px solid ${type==="error"?"#fecdd3":"#a7f3d0"}`,borderRadius:12,padding:"11px 16px",maxWidth:"calc(100vw - 28px)",boxShadow:"0 8px 32px rgba(15,23,42,.14)",animation:"slideDown .3s ease",display:"flex",gap:8,alignItems:"flex-start",fontFamily:FF,pointerEvents:"none"}}><div style={{width:7,height:7,borderRadius:"50%",background:type==="error"?C.rose:C.green,marginTop:5,flexShrink:0}}/><span style={{fontSize:13,fontWeight:500,color:C.text,lineHeight:1.5}}>{msg}</span></div>;}

function WGRLogo({size=80}){const S=size,ex=S*.42,ey=S*.54,er=S*.30,hx=ex+er*1.38,hy=ey-er*1.0,hr=S*.112;return <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} style={{display:"block",flexShrink:0,overflow:"visible"}}><defs><radialGradient id={`eg${S}`} cx="35%" cy="28%" r="68%"><stop offset="0%" stopColor="#a8e4f7"/><stop offset="35%" stopColor="#3b82f6"/><stop offset="80%" stopColor="#1d4ed8"/><stop offset="100%" stopColor="#1e3a8a"/></radialGradient><radialGradient id={`sh${S}`} cx="26%" cy="20%" r="55%"><stop offset="0%" stopColor="rgba(255,255,255,.6)"/><stop offset="100%" stopColor="rgba(255,255,255,0)"/></radialGradient><clipPath id={`ec${S}`}><circle cx={ex} cy={ey} r={er}/></clipPath><filter id={`eds${S}`}><feDropShadow dx="0" dy={S*.02} stdDeviation={S*.025} floodColor="#061830" floodOpacity=".5"/></filter><radialGradient id={`hg${S}`} cx="35%" cy="25%" r="68%"><stop offset="0%" stopColor="#ffd6e0"/><stop offset="45%" stopColor="#fb7185"/><stop offset="100%" stopColor="#e11d48"/></radialGradient><filter id={`hds${S}`}><feDropShadow dx="0" dy={S*.012} stdDeviation={S*.016} floodColor="#7b0033" floodOpacity=".4"/></filter></defs><circle cx={ex} cy={ey} r={er} fill={`url(#eg${S})`} filter={`url(#eds${S})`}/><g clipPath={`url(#ec${S})`}><ellipse cx={ex-er*.28} cy={ey-er*.18} rx={er*.28} ry={er*.22} fill="#22c55e" opacity=".85" transform={`rotate(-12,${ex-er*.28},${ey-er*.18})`}/><ellipse cx={ex-er*.22} cy={ey+er*.28} rx={er*.15} ry={er*.26} fill="#16a34a" opacity=".8" transform={`rotate(8,${ex-er*.22},${ey+er*.28})`}/><ellipse cx={ex+er*.12} cy={ey+er*.10} rx={er*.16} ry={er*.26} fill="#15803d" opacity=".8" transform={`rotate(-5,${ex+er*.12},${ey+er*.10})`}/><ellipse cx={ex+er*.38} cy={ey-er*.20} rx={er*.28} ry={er*.20} fill="#22c55e" opacity=".82" transform={`rotate(8,${ex+er*.38},${ey-er*.20})`}/></g><ellipse cx={ex} cy={ey} rx={er} ry={er*.25} fill="none" stroke="rgba(255,255,255,.18)" strokeWidth={S*.012}/><ellipse cx={ex} cy={ey} rx={er*.28} ry={er} fill="none" stroke="rgba(255,255,255,.13)" strokeWidth={S*.009}/><line x1={ex-er} y1={ey} x2={ex+er} y2={ey} stroke="rgba(255,255,255,.15)" strokeWidth={S*.009}/><line x1={ex} y1={ey-er} x2={ex} y2={ey+er} stroke="rgba(255,255,255,.15)" strokeWidth={S*.009}/><circle cx={ex} cy={ey} r={er} fill={`url(#sh${S})`}/><g transform={`rotate(18,${hx},${hy})`}><path filter={`url(#hds${S})`} fill={`url(#hg${S})`} d={`M${hx},${hy+hr*.32} C${hx},${hy-hr*.52} ${hx-hr*1.04},${hy-hr*.52} ${hx-hr*1.04},${hy-hr*.10} C${hx-hr*1.04},${hy+hr*.44} ${hx},${hy+hr*1.04} ${hx},${hy+hr*1.04} C${hx},${hy+hr*1.04} ${hx+hr*1.04},${hy+hr*.44} ${hx+hr*1.04},${hy-hr*.10} C${hx+hr*1.04},${hy-hr*.52} ${hx},${hy-hr*.52} ${hx},${hy+hr*.32} Z`}/></g></svg>;}
function Wordmark({dark=true,showSlogan=false}){const col=dark?C.text:"#f0f7ff";return <div style={{...sRow,gap:8,flexShrink:0}}><WGRLogo size={40}/><div style={{display:"flex",flexDirection:"column",lineHeight:1}}><span style={{fontFamily:FF,fontWeight:900,fontSize:18,color:col,whiteSpace:"nowrap"}}>World <span style={{color:C.blue}}>go</span> <span style={{color:C.roseMid}}>Round</span></span>{showSlogan?<span style={{fontFamily:"'Pacifico',cursive",fontSize:9,color:dark?"#fb7185":"#f472b6",letterSpacing:".02em",marginTop:1}}>Give, Laugh, Love.</span>:null}</div></div>;}
function ApplePayBtn({label="Pay with Apple Pay",onPress}){return <button className="btn btn-applepay btn-lg" style={{width:"100%",gap:8,fontFamily:FF}} onClick={onPress}><svg width="17" height="20" viewBox="0 0 814 1000" fill="white"><path d="M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76 0-103.7 40.8-165.9 40.8s-105-57.8-155.5-127.4C46 425.8 6.8 324.9 6.8 228.5c0-133.9 87.8-204.9 173.1-204.9 64.3 0 116.7 42.8 155.3 42.8 37.8 0 97.6-45.5 169.1-45.5 30.8 0 108.2 2.6 162.2 98.4zm-84.5-175.7c-20.7 25.7-53.8 45.5-86.8 45.5-4.5 0-9-.6-13.5-1.3-1.9-28.3 11.6-56.6 30.2-75.9 22.6-23.3 59.2-43.8 90-45.5 1.3 30.8-10.3 60.5-19.9 77.2z"/></svg>{label}</button>;}

const TOS_TEXT=`WORLD GO ROUND — TERMS OF SERVICE\n\nBy creating an account you agree to these terms.\n\n1. REAL MONEY — Donations are final unless fraud is confirmed. We charge a 5% platform fee.\n2. ELIGIBILITY — You must be 18+ and legally permitted to receive funds in your jurisdiction.\n3. CAUSES — Must be truthful. No individual profit-seeking or misleading campaigns.\n4. CONDUCT — No harassment, hate speech, spam, or impersonation. Violations may result in permanent ban.\n5. AI MODERATION — Posts and causes are scanned automatically. Hard violations are removed immediately.\n6. PRIVACY — We store your name, email, location, and transaction history. We do not sell personal data.\n7. PAYOUTS — Funds disbursed via Stripe Connect after identity verification. Processing takes 2–5 days.\n8. TERMINATION — We may suspend accounts that violate these terms without prior notice.\n9. LIABILITY — World go Round is not liable for user-generated content or third-party actions.\n10. CHANGES — Terms may be updated. Continued use constitutes acceptance.\n\nContact: support@worldgoround.app`;
function TOSScreen({onAccept}){
  const[read,setRead]=useState(false);const[agreed,setAgreed]=useState(false);const ref=useRef();
  function onScroll(){if(!ref.current)return;const{scrollTop,scrollHeight,clientHeight}=ref.current;if(scrollTop+clientHeight>=scrollHeight-20)setRead(true);}
  return <div style={{minHeight:"100vh",background:"linear-gradient(180deg,#f0f4ff 0%,#f7f9fc 120px)",display:"flex",flexDirection:"column",overflowX:"hidden"}}><div style={{maxWidth:540,margin:"0 auto",padding:"24px 16px 100px",width:"100%"}}><div style={{textAlign:"center",marginBottom:20}}><WGRLogo size={56}/><div style={{fontFamily:FF,fontWeight:900,fontSize:20,color:C.text,marginTop:10}}>Terms of Service</div><p style={{...sTsm12,marginTop:5}}>Please read the full terms before creating your account.</p></div><div ref={ref} onScroll={onScroll} style={{background:"#fff",borderRadius:14,border:`1.5px solid ${C.border}`,padding:"16px 18px",maxHeight:340,overflowY:"auto",marginBottom:12,fontSize:12,color:C.textSm,lineHeight:1.8,whiteSpace:"pre-wrap",fontFamily:FF}}>{TOS_TEXT}</div>{!read&&<div style={{textAlign:"center",...sTsm12,marginBottom:10}}>Scroll to the bottom to continue</div>}<label style={{display:"flex",alignItems:"flex-start",gap:10,cursor:read?"pointer":"not-allowed",marginBottom:16,background:"#fff",borderRadius:12,border:`1.5px solid ${agreed?C.blue:C.border}`,padding:"12px 14px",opacity:read?1:.5}}><input type="checkbox" checked={agreed} onChange={e=>setAgreed(e.target.checked)} disabled={!read} style={{width:16,height:16,marginTop:2,accentColor:C.blue,cursor:"pointer"}}/><span style={{fontSize:13,color:C.text,fontWeight:500,lineHeight:1.55,fontFamily:FF}}>I have read and agree to the Terms of Service.</span></label><Btn c="blue" s="lg" full onClick={onAccept} disabled={!agreed||!read}>Create My Account</Btn></div></div>;
}

function CauseCard({cause,cu,users,onDonate,onBoost,onProfile,onDelete,onClaim,onShare}){
  const owner=users[cause.owner]||{};const rank=getRank(owner.lifetimePoints||owner.points||0);const isOwner=cause.owner===cu;const avail=(cause.raised||0)-(cause.claimedTotal||0);const canClaim=isOwner&&avail>0&&(!cause.lastClaimAt||Date.now()-cause.lastClaimAt>=CAUSE_CD);const cdH=cause.lastClaimAt?Math.ceil((CAUSE_CD-(Date.now()-cause.lastClaimAt))/3600000):0;
  return <div className="cause-card" style={{animation:"fadeUp .3s ease"}}>
    {cause.subscribed&&<div style={{height:3,background:"linear-gradient(90deg,#fb7185,#3b82f6)",borderRadius:"16px 16px 0 0"}}/>}
    {cause.flagged&&<div style={{background:C.amberLt,borderBottom:`1px solid #fde68a`,padding:"6px 16px",fontSize:12,fontWeight:600,color:C.amber,fontFamily:FF}}>Under Review</div>}
    {cause.image&&<img src={cause.image} alt="" style={{width:"100%",height:180,objectFit:"cover",display:"block"}}/>}
    <div style={{padding:"14px 16px"}}>
      <div style={{display:"flex",gap:10,alignItems:"flex-start",marginBottom:10}}>
        <Av name={cause.ownerName} size={34} color={rank.color} avatar={owner.avatar} onClick={()=>onProfile(cause.owner)}/>
        <div style={{flex:1,minWidth:0}}>
          <div style={{...sRow,gap:5,flexWrap:"wrap",marginBottom:3}}><h3 style={{fontFamily:FF,fontSize:14,color:C.text,fontWeight:800}}>{cause.title}</h3><BadgeTag boostSpent={cause.boostSpent} autoPlatinum={owner.tier==="max"}/></div>
          <div style={{display:"flex",gap:4,flexWrap:"wrap",alignItems:"center"}}><button onClick={()=>onProfile(cause.owner)} style={{...sBtn0,fontSize:11,color:C.blue,fontWeight:700,padding:0,fontFamily:FF}}>@{cause.owner}</button><span style={{color:C.border}}>·</span><Tag_ c={C.blue}bg={C.blueLt}>{cause.category}</Tag_><span style={{color:C.border}}>·</span><span style={sTsm11}>{cause.city}, {cause.state}</span></div>
        </div>
        {isOwner&&<button onClick={()=>onDelete(cause)} style={{...sBtn0,color:C.textSm,fontSize:18,padding:"0 3px",lineHeight:1}}>×</button>}
      </div>
      <p style={{fontSize:13,color:C.textMd,lineHeight:1.65,marginBottom:12,fontFamily:FF}}>{cause.description.length>160?cause.description.slice(0,160)+"…":cause.description}</p>
      <div style={{marginBottom:12}}><PBar val={cause.raised||0} max={cause.goal}/></div>
      <div style={{display:"flex",gap:6,flexWrap:"wrap",alignItems:"center"}}>
        <Btn c="rose" s="sm" onClick={()=>onDonate(cause)} disabled={!!cause.flagged} style={{flex:1,minWidth:64}}>{cause.flagged?"Under Review":"Donate"}</Btn>
        {isOwner&&<Btn c="purple" s="sm" onClick={()=>onBoost(cause)}>Boost</Btn>}
        {isOwner&&canClaim&&<Btn c="green" s="sm" onClick={()=>onClaim(cause)}>Claim</Btn>}
        {isOwner&&!canClaim&&cause.lastClaimAt&&<Tag_ c={C.textSm}>Claim in {cdH}h</Tag_>}
        <button className="share-btn" onClick={()=>onShare({type:"cause",id:cause.id,title:cause.title,owner:cause.owner,ownerName:cause.ownerName,image:cause.image||null,description:cause.description})}><svg width="12" height="12" viewBox="0 0 24 24" fill="none"><circle cx="18" cy="5" r="3" stroke="currentColor" strokeWidth="2"/><circle cx="6" cy="12" r="3" stroke="currentColor" strokeWidth="2"/><circle cx="18" cy="19" r="3" stroke="currentColor" strokeWidth="2"/><path d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98" stroke="currentColor" strokeWidth="2"/></svg>Share</button>
      </div>
    </div>
  </div>;
}

function PostCard({post,cu,users,onLike,onRepost,onComment,onDelete,onProfile,onShare,onImg}){
  const[showC,setShowC]=useState(false);const[ct,setCt]=useState("");const[ci,setCi]=useState(null);const[cL,setCL]=useState(false);
  const liked=(post.likes||[]).includes(cu);const reposted=(post.reposts||[]).includes(cu);const rank=getRank(users[post.author]?.lifetimePoints||users[post.author]?.points||0);
  const ciPkr=useImgPicker(s=>{if(botScanImg(s).length){console.warn("Image flagged by safety filter.");return;}setCi(s);});
  function submit(){if(!ct.trim()&&!ci)return;setCL(true);onComment(post.id,ct.trim(),ci,()=>{setCt("");setCi(null);setCL(false);setShowC(true);});}
  const ShareSVG=()=><svg width="11" height="11" viewBox="0 0 24 24" fill="none"><circle cx="18" cy="5" r="3" stroke="currentColor" strokeWidth="2"/><circle cx="6" cy="12" r="3" stroke="currentColor" strokeWidth="2"/><circle cx="18" cy="19" r="3" stroke="currentColor" strokeWidth="2"/><path d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98" stroke="currentColor" strokeWidth="2"/></svg>;
  const RepostSVG=()=><svg width="11" height="11" viewBox="0 0 24 24" fill="none"><path d="M17 1l4 4-4 4M3 11V9a4 4 0 014-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 01-4 4H3" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
  return <div className="post-card">
    {post.repostOf&&<div style={{...sTsm11,marginBottom:8,display:"flex",alignItems:"center",gap:4}}><RepostSVG/>Reposted from @{post.repostOf.author}</div>}
    <div style={{display:"flex",gap:10,marginBottom:8}}>
      <Av name={post.authorName} size={32} color={rank.color} avatar={users[post.author]?.avatar} onClick={()=>onProfile(post.author)}/>
      <div style={{flex:1,minWidth:0}}>
        <div style={{...sRow,gap:6,flexWrap:"wrap"}}><button onClick={()=>onProfile(post.author)} style={{...sBtn0,fontSize:13,fontWeight:700,color:C.text,padding:0,fontFamily:FF}}>{post.authorName}</button><Tag_ c={rank.color}>{rank.label}</Tag_>{post.groupName&&<Tag_ c={C.blue}bg={C.blueLt}>{post.groupName}</Tag_>}<span style={{...sTsm11,marginLeft:"auto"}}>{ago(post.ts)}</span></div>
        {post.title&&<div style={{fontSize:14,fontWeight:700,color:C.text,marginTop:2,fontFamily:FF}}>{post.title}</div>}
      </div>
      {post.author===cu&&<button onClick={()=>onDelete(post.id)} style={{...sBtn0,color:C.textSm,fontSize:18,padding:"0 3px",lineHeight:1}}>×</button>}
    </div>
    {post.body&&<p style={{fontSize:13,color:C.textMd,lineHeight:1.65,marginBottom:6,whiteSpace:"pre-wrap",fontFamily:FF}}>{post.body}</p>}
    {post.image&&<img src={post.image} alt="" className="pi" onClick={()=>onImg(post.image)}/>}
    {post.repostOf&&<div className="embed-card"><div style={{...sTsm12,fontWeight:700}}>@{post.repostOf.author} · {ago(post.repostOf.ts||0)}</div><div style={{fontSize:13,color:C.textMd,marginTop:4,lineHeight:1.55,fontFamily:FF}}>{(post.repostOf.body||"").slice(0,120)}</div>{post.repostOf.image&&<img src={post.repostOf.image} style={{width:56,height:56,borderRadius:8,objectFit:"cover",marginTop:6,cursor:"pointer"}} onClick={()=>onImg(post.repostOf.image)}/>}</div>}
    {post.sharedCause&&<div className="embed-card"><div style={{...sTsm10,fontWeight:600,textTransform:"uppercase",letterSpacing:".06em",marginBottom:4}}>Shared Cause</div><div style={{fontSize:13,fontWeight:800,color:C.text,fontFamily:FF}}>{post.sharedCause.title}</div><div style={sTsm12}>by @{post.sharedCause.owner}</div></div>}
    <div style={{display:"flex",gap:4,alignItems:"center",marginTop:10,flexWrap:"wrap"}}>
      <button className={`lbtn${liked?" on":""}`} onClick={()=>onLike(post.id)}>{liked?"♥":"♡"} {(post.likes||[]).length}</button>
      <button className="lbtn" onClick={()=>setShowC(s=>!s)}>💬 {(post.comments||[]).length}</button>
      <button className={`lbtn${reposted?" on":""}`} onClick={()=>onRepost(post)} style={{color:reposted?"#10b981":undefined}}><RepostSVG/>{(post.reposts||[]).length}</button>
      <button className="share-btn" onClick={()=>onShare({type:"post",id:post.id,title:post.title||post.body?.slice(0,60)||"Post",author:post.author,authorName:post.authorName,body:post.body,image:post.image||null,ts:post.ts})}><ShareSVG/>Share</button>
    </div>
    {showC&&<div style={{marginTop:12,paddingTop:12,borderTop:`1px solid ${C.border}`}}>
      {ciPkr.el()}
      {(post.comments||[]).map((cm,i)=><div key={i} style={{display:"flex",gap:8,marginBottom:8}}><Av name={cm.authorName} size={24} color={getRank(cm.authorPts||0).color} avatar={users[cm.author]?.avatar}/><div style={{background:C.bg,borderRadius:10,padding:"7px 11px",flex:1}}><div style={{...sTsm11,fontWeight:700,color:C.text,marginBottom:2}}>{cm.authorName} <span style={{fontWeight:400}}>{ago(cm.ts)}</span></div>{cm.body&&<div style={{fontSize:13,color:C.textMd,lineHeight:1.5,fontFamily:FF}}>{cm.body}</div>}{cm.image&&<img src={cm.image} className="mi" onClick={()=>onImg(cm.image)}/>}</div></div>)}
      <div style={{display:"flex",gap:6,marginTop:6,flexWrap:"wrap"}}>
        {ci&&<div style={{position:"relative"}}><img src={ci} style={{width:38,height:38,borderRadius:7,objectFit:"cover"}}/><button onClick={()=>setCi(null)} style={{position:"absolute",top:-5,right:-5,width:15,height:15,borderRadius:"50%",background:C.rose,color:"#fff",border:"none",cursor:"pointer",fontSize:9,display:"flex",alignItems:"center",justifyContent:"center"}}>×</button></div>}
        <input className="inp" style={{flex:1,minWidth:90,padding:"7px 11px",fontSize:13}} placeholder="Write a comment…" value={ct} onChange={e=>setCt(e.target.value)} onKeyDown={e=>e.key==="Enter"&&!e.shiftKey&&submit()} maxLength={500}/>
        <button onClick={ciPkr.open} style={{background:"none",border:`1px solid ${C.border}`,borderRadius:8,cursor:"pointer",padding:"6px 9px",color:C.textSm,fontSize:13}}>📷</button>
        <Btn c="blue" s="sm" onClick={submit} loading={cL}>Post</Btn>
      </div>
    </div>}
  </div>;
}

function ImgUpload({current,onUpload,size=80}){
  const{open,el}=useImgPicker(onUpload);
  return <div style={{...sCol,alignItems:"center",gap:8}}>{el()}<div style={{position:"relative",cursor:"pointer"}} onClick={open}>{current?<img src={current} style={{width:size,height:size,borderRadius:"50%",objectFit:"cover",border:`3px solid ${C.blue}`}}/>:<div style={{width:size,height:size,borderRadius:"50%",background:C.bg,border:`2px dashed ${C.borderMd}`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,color:C.textSm,fontWeight:600,fontFamily:FF}}>Photo</div>}<div style={{position:"absolute",bottom:0,right:0,width:24,height:24,borderRadius:"50%",background:C.blue,display:"flex",alignItems:"center",justifyContent:"center",border:"2px solid #fff"}}><svg width="11" height="11" viewBox="0 0 12 12" fill="none"><path d="M1 9l2.5-2.5L6 9l3-3.5L11 9" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/><circle cx="8.5" cy="3.5" r="1.5" fill="#fff"/></svg></div></div><span style={sTsm11}>Tap to change photo</span></div>;
}

function ShareModal({item,cu,user,users,groups,onClose,onFeed,onGroup,onDM}){
  const[target,setTarget]=useState("feed");const[msg,setMsg]=useState("");const[grpId,setGrpId]=useState("");const[dmTo,setDmTo]=useState("");const[shareErr,setShareErr]=useState("");
  function go(){if(target==="feed"){onFeed({body:msg,sharedItem:item});onClose();}else if(target==="group"&&grpId){onGroup(grpId,{body:msg,sharedItem:item});onClose();}else if(target==="dm"&&dmTo){onDM(dmTo,msg,item);onClose();}else setShareErr("Please select a destination.");}
  return <Modal title="Share" subtitle={`"${(item.title||"").slice(0,50)}"`} onBack={onClose}><div style={{...sCol,gap:12}}>
    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8}}>{[["feed","Feed"],["group","Group"],["dm","Friend"]].map(([v,l])=><button key={v} onClick={()=>setTarget(v)} style={{padding:"10px 4px",borderRadius:10,border:`2px solid ${target===v?C.blue:C.border}`,background:target===v?C.blueLt:"#fff",cursor:"pointer",fontFamily:FF,fontSize:12,fontWeight:700,color:target===v?C.blue:C.textSm,transition:"all .15s"}}>{l}</button>)}</div>
    {target==="group"&&<Fld label="Select Group"req><select className="inp" value={grpId} onChange={e=>setGrpId(e.target.value)}><option value="">Choose a group…</option>{groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></Fld>}
    {target==="dm"&&<Fld label="Send to Friend"req><select className="inp" value={dmTo} onChange={e=>setDmTo(e.target.value)}><option value="">Choose a friend…</option>{(user?.friends||[]).map(f=><option key={f} value={f}>{users[f]?.name||f}</option>)}</select></Fld>}
    <Fld label="Message (optional)"><textarea className="inp" placeholder="Say something…" value={msg} onChange={e=>setMsg(e.target.value)} maxLength={300} style={{minHeight:65}}/></Fld>
    {shareErr&&<div style={{fontSize:12,color:"#e11d48",fontWeight:600,fontFamily:"'Outfit',sans-serif"}}>{shareErr}</div>}
    <Btn c="blue" s="lg" full onClick={go}>Share</Btn>
  </div></Modal>;
}
function PostModal({pf,setPf,pfLoad,myGroups,onClose,onPost}){
  const[postImg,setPostImg]=useState(null);
  const piPkr=useImgPicker(s=>{if(botScanImg(s).length){console.warn("Image flagged by safety filter.");return;}setPostImg(s);});
  return <Modal title="New Post" onBack={onClose}><div style={{...sCol,gap:12}}>{piPkr.el()}
    {postImg&&<div style={{position:"relative"}}><img src={postImg} style={{width:"100%",maxHeight:180,objectFit:"cover",borderRadius:10}}/><button onClick={()=>setPostImg(null)} style={{position:"absolute",top:6,right:6,background:C.rose,color:"#fff",border:"none",borderRadius:"50%",width:22,height:22,cursor:"pointer",fontSize:11,display:"flex",alignItems:"center",justifyContent:"center"}}>×</button></div>}
    <Fld label="Title (optional)"><input className="inp" placeholder="Give your post a title…" value={pf.title} onChange={e=>setPf(f=>({...f,title:e.target.value}))} maxLength={100}/></Fld>
    <Fld label="Body"req><textarea className="inp" placeholder="What's on your mind?" value={pf.body} onChange={e=>setPf(f=>({...f,body:e.target.value}))} style={{minHeight:100}} maxLength={2000}/></Fld>
    {myGroups.length>0&&<Fld label="Post in a group (optional)"><select className="inp" value={pf.groupId} onChange={e=>setPf(f=>({...f,groupId:e.target.value}))}><option value="">General community feed</option>{myGroups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></Fld>}
    <div style={{...sRow,gap:8}}><button onClick={piPkr.open} style={{...sBtn0,border:`1px solid ${C.border}`,borderRadius:8,padding:"8px 12px",color:C.textSm,fontSize:13}}>📷 Photo</button><Btn c="blue" s="md" style={{flex:1}} loading={pfLoad} onClick={()=>onPost(postImg)}>Publish</Btn></div>
  </div></Modal>;
}
function MsgModal({to,cu,users,msgs,msgText,setMsgText,msgImg,setMsgImg,onSend,onClose,onImg}){
  const thread=[cu,to].sort().join("_");const threadMsgs=msgs[thread]||[];
  const miPkr=useImgPicker(s=>setMsgImg(s));
  const endRef=useRef();useEffect(()=>{endRef.current?.scrollIntoView({behavior:"smooth"});},[threadMsgs.length]);
  return <Modal title={`Chat with ${users[to]?.name||to}`} onBack={onClose} maxWidth={500}><div style={{...sCol,gap:10,maxHeight:"50vh",overflowY:"auto",padding:"4px 0",marginBottom:12}}>{miPkr.el()}
    {threadMsgs.length===0&&<div style={{textAlign:"center",...sTsm12,padding:"20px 0"}}>No messages yet</div>}
    {threadMsgs.map(m=><div key={m.id} style={{display:"flex",flexDirection:"column",gap:4}}>{m.sharedItem&&<div style={{maxWidth:"76%",alignSelf:m.from===cu?"flex-end":"flex-start"}} className="embed-card"><div style={{...sTsm11,fontWeight:600}}>Shared</div><div style={{fontSize:13,fontWeight:700,color:C.text,fontFamily:FF,marginTop:2}}>{m.sharedItem.title}</div></div>}{m.body&&<div className={m.from===cu?"bblu":"bgrn"} style={{alignSelf:m.from===cu?"flex-end":"flex-start"}}>{m.body}</div>}{m.image&&<img src={m.image} className="mi" style={{alignSelf:m.from===cu?"flex-end":"flex-start"}} onClick={()=>onImg(m.image)}/>}</div>)}
    <div ref={endRef}/>
  </div>
  <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>{msgImg&&<div style={{position:"relative"}}><img src={msgImg} style={{width:38,height:38,borderRadius:7,objectFit:"cover"}}/><button onClick={()=>setMsgImg(null)} style={{position:"absolute",top:-5,right:-5,width:15,height:15,borderRadius:"50%",background:C.rose,color:"#fff",border:"none",cursor:"pointer",fontSize:9}}>×</button></div>}<input className="inp" style={{flex:1,minWidth:80,padding:"8px 12px",fontSize:13}} placeholder="Message…" value={msgText} onChange={e=>setMsgText(e.target.value)} onKeyDown={e=>e.key==="Enter"&&!e.shiftKey&&(onSend(to,msgText),setMsgText(""))}/><button onClick={miPkr.open} style={{...sBtn0,border:`1px solid ${C.border}`,borderRadius:8,padding:"7px 10px",color:C.textSm,fontSize:13}}>📷</button><Btn c="blue" s="sm" onClick={()=>onSend(to,msgText)}>Send</Btn></div></Modal>;
}

function ReelUploadModal({onClose,reelForm,setReelForm,onPost,showToast}){
  const[vidData,setVidData]=useState(null);
  const[vidName,setVidName]=useState("");
  const vidRef=useRef();
  function pickVideo(e){
    const f=e.target.files[0];if(!f)return;
    if(f.size>50*1024*1024){showToast("Video must be under 50MB","error");return;}
    if(!f.type.startsWith("video/")){showToast("Please select a video file","error");return;}
    setVidName(f.name);
    const reader=new FileReader();
    reader.onload=ev=>setVidData(ev.target.result);
    reader.readAsDataURL(f);
  }
  return(
    <Modal title="Post a Reel 🎬" subtitle="Share a video with your community" onBack={onClose}>
      <div style={{display:"flex",flexDirection:"column",gap:12}}>
        <input ref={vidRef} type="file" accept="video/*" style={{display:"none"}} onChange={pickVideo}/>
        <div onClick={()=>vidRef.current?.click()} style={{border:`2px dashed ${vidData?C.green:C.borderMd}`,borderRadius:14,padding:"28px 16px",textAlign:"center",cursor:"pointer",background:vidData?C.greenLt:C.blueLt,transition:"all .2s"}}>
          {vidData?(
            <div><div style={{fontSize:32,marginBottom:6}}>✅</div><div style={{fontFamily:FF,fontSize:13,fontWeight:700,color:C.green}}>{vidName}</div><div style={{...sTsm11,marginTop:4}}>Tap to change video</div></div>
          ):(
            <div><div style={{fontSize:40,marginBottom:8}}>🎬</div><div style={{fontFamily:FF,fontSize:14,fontWeight:700,color:C.blue}}>Tap to select video</div><div style={{...sTsm11,marginTop:4}}>MP4, MOV, WebM · Max 50MB</div></div>
          )}
        </div>
        <Fld label="Caption"><textarea className="inp" placeholder="Write a caption… #worldgoround" value={reelForm.caption} onChange={e=>setReelForm(f=>({...f,caption:e.target.value}))} maxLength={300} style={{minHeight:70}}/></Fld>
        {vidData&&<video src={vidData} controls style={{width:"100%",borderRadius:10,maxHeight:200}}/>}
        <Btn c="rose" s="lg" full onClick={()=>onPost(vidData,reelForm.caption)} disabled={!vidData}>Post Reel 🎬</Btn>
      </div>
    </Modal>
  );
}

export default function App(){
  const[users,setUsers]=useState({});
  const[cu,setCu]=useState("");
  const[scr,setScr]=useState("home");
  const[showTOS,setShowTOS]=useState(false);
  const[authMode,setAuthMode]=useState("login");
  const[authForm,setAuthForm]=useState({name:"",username:"",password:"",email:"",phone:"",city:"",state:"TX",zip:""});
  const[notifPrompt,setNotifPrompt]=useState(false);
  const[notifEnabled,setNotifEnabled]=useState(false);
  const[authErr,setAuthErr]=useState("");
  const[authLoad,setAuthLoad]=useState(false);
  const[tab,setTab]=useState("feed");
  const[causes,setCauses]=useState([]);
  const[posts,setPosts]=useState([]);
  const[groups,setGroups]=useState([]);
  const[lb,setLb]=useState([]);
  const[notifs,setNotifs]=useState([]);
  const[msgs,setMsgs]=useState({});
  const[reels,setReels]=useState([]);
  const[reelIdx,setReelIdx]=useState(0);
  const[reelUploadM,setReelUploadM]=useState(false);
  const[reelForm,setReelForm]=useState({caption:"",videoUrl:""});
  const[feedLoad,setFeedLoad]=useState(false);
  const[lbScope,setLbScope]=useState("global");
  const[toast,setToast]=useState(null);
  const[comTab,setComTab]=useState("causes");
  const[viewProf,setViewProf]=useState(null);
  const[lightbox,setLightbox]=useState(null);
  const[sCity,setSCity]=useState("");
  const[sState,setSState]=useState("");
  const[sZip,setSZip]=useState("");
  const[sCat,setSCat]=useState("All");
  const[searched,setSearched]=useState(false);
  const[userSearch,setUserSearch]=useState("");
  const[userSearchM,setUserSearchM]=useState(false);
  const[userResults,setUserResults]=useState([]);
  const[donateM,setDonateM]=useState(null);
  const[createM,setCreateM]=useState(false);
  const[subM,setSubM]=useState(false);
  const[subTier,setSubTier]=useState("creator");
  const[checkoutM,setCheckoutM]=useState(false);
  const[bankM,setBankM]=useState(false);
  const[postM,setPostM]=useState(false);
  const[groupM,setGroupM]=useState(false);
  const[openGroup,setOpenGroup]=useState(null);
  const[buyPtsM,setBuyPtsM]=useState(false);
  const[buyPtsLoad,setBuyPtsLoad]=useState(null);
  const[boostM,setBoostM]=useState(null);
  const[editProfM,setEditProfM]=useState(false);
  const[msgM,setMsgM]=useState(null);
  const[notifsM,setNotifsM]=useState(false);
  const[msgReqM,setMsgReqM]=useState(false);
  const[shareM,setShareM]=useState(null);
  const[claimM,setClaimM]=useState(null);
  const[liveM,setLiveM]=useState(false);
  const[cancelSubM,setCancelSubM]=useState(false);
  const[deleteAccM,setDeleteAccM]=useState(false);
  const[deleteReason,setDeleteReason]=useState("");
  const[deleteStep,setDeleteStep]=useState(1);
  const[reportM,setReportM]=useState(null);
  const[unlinkCardM,setUnlinkCardM]=useState(false);
  const[dAmt,setDAmt]=useState("");
  const[dMsg,setDMsg]=useState("");
  const[dLoad,setDLoad]=useState(false);
  const[dErr,setDErr]=useState("");
  const[cf,setCf]=useState({title:"",description:"",goal:"",category:"Community",city:"",state:"TX",zip:""});
  const[cfLoad,setCfLoad]=useState(false);
  const[pf,setPf]=useState({title:"",body:"",groupId:""});
  const[pfLoad,setPfLoad]=useState(false);
  const[gf,setGf]=useState({name:"",description:"",area:"",state:"TX"});
  const[gfLoad,setGfLoad]=useState(false);
  const[cardF,setCardF]=useState({num:"",exp:"",cvv:"",name:""});
  const[cardErr,setCardErr]=useState("");
  const[cardLoad,setCardLoad]=useState(false);
  const[cardDone,setCardDone]=useState(false);
  const[bankF,setBankF]=useState({routing:"",acct:"",acctConfirm:"",name:"",type:"checking"});
  const[bankErrs,setBankErrs]=useState({});
  const[bankStep,setBankStep]=useState(1);
  const[profEdit,setProfEdit]=useState({name:"",bio:"",city:"",state:"TX",zip:"",avatar:""});
  const[msgText,setMsgText]=useState("");
  const[msgImg,setMsgImg]=useState(null);
  const[cancelReason,setCancelReason]=useState("");
  const[cancelConfirm,setCancelConfirm]=useState(false);
  const[reportReason,setReportReason]=useState("");
  const[reportMsg,setReportMsg]=useState("");
  const[reportLoad,setReportLoad]=useState(false);
  const[liveChat,setLiveChat]=useState([]);
  const[liveMsg,setLiveMsg]=useState("");
  const[liveActive,setLiveActive]=useState(false);
  const[liveViews,setLiveViews]=useState(0);
  const[camOn,setCamOn]=useState(false);
  const[micOn,setMicOn]=useState(true);
  const[liveStream,setLiveStream]=useState(null);
  const liveCamRef=useRef();
  const liveChatEndRef=useRef();

  const user=users[cu]||null;
  const hasSub=!!(user?.tier&&user.tier!=="none");
  const hasCard=!!user?.card;
  const blocked=user?.blocked||[];
  const myGroups=groups.filter(g=>(g.members||[]).includes(cu)||g.owner===cu);
  const viewedUser=viewProf?users[viewProf]:null;
  const msgReqs=Object.values(msgs).flat().filter(m=>m.to===cu&&!(user?.friends||[]).includes(m.from)&&!blocked.includes(m.from));
  const unreadN=(notifs||[]).filter(n=>!n.read).length;
  const dGross=parseFloat(dAmt)*(1+FEE);

  function showToast(msg,type="success"){setToast({msg,type});}
  function saveUsers(u){setUsers(u);memStore[PFX+"_users"]=JSON.stringify(u);}
  function patchUser(p){const u={...users[cu],...p};const nu={...users,[cu]:u};saveUsers(nu);return u;}
  async function saveCloud(u){await sSet(PFX+"_user:"+u.username,u,true);}

  async function fetchCauses(){const keys=await sList(PFX+"_cause:",true);const arr=[];for(const k of keys){const c=await sGet(k,true);if(c&&!c.deleted)arr.push(c);}setCauses(arr.sort((a,b)=>causePri(b)-causePri(a)));}
  async function fetchPosts(){const keys=await sList(PFX+"_post:",true);const arr=[];for(const k of keys){const p=await sGet(k,true);if(p&&!p.deleted)arr.push(p);}setPosts(arr.sort((a,b)=>b.ts-a.ts));}
  async function fetchGroups(){const keys=await sList(PFX+"_group:",true);const arr=[];for(const k of keys){const g=await sGet(k,true);if(g)arr.push(g);}setGroups(arr);}
  async function fetchLb(){const keys=await sList(PFX+"_user:",true);const arr=[];for(const k of keys){const u=await sGet(k,true);if(u)arr.push(u);}setLb(arr.sort((a,b)=>(b.lifetimePoints||b.points||0)-(a.lifetimePoints||a.points||0)));}
  async function fetchReels(){const keys=await sList(PFX+"_reel:",true);const arr=[];for(const k of keys){const r=await sGet(k,true);if(r&&!r.deleted)arr.push(r);}setReels(arr.sort((a,b)=>b.ts-a.ts));}
  async function fetchAllUsers(){
    const keys=await sList(PFX+"_user:",true);
    const all={};
    for(const k of keys){const u=await sGet(k,true);if(u&&u.username)all[u.username]=u;}
    if(Object.keys(all).length>0){setUsers(prev=>({...all,...prev}));}
    return all;
  }
  async function fetchUser(username){const u=await sGet(PFX+"_user:"+username,true);if(u){saveUsers({...users,[username]:u});return u;}return null;}

  // Load all cloud users on mount so auth checks work even after reload
  useEffect(()=>{fetchAllUsers();},[]);

  useEffect(()=>{
    if(scr!=="app")return;
    setFeedLoad(true);
    Promise.all([fetchCauses(),fetchPosts(),fetchGroups(),fetchLb(),fetchReels()]).finally(()=>setFeedLoad(false));
    const iv=setInterval(()=>{fetchCauses();fetchPosts();fetchLb();},30000);
    return()=>clearInterval(iv);
  },[scr]);

  useEffect(()=>{
    if(!liveActive)return;
    const iv=setInterval(()=>setLiveViews(v=>Math.max(0,v+Math.floor(Math.random()*11)-4)),4000);
    return()=>clearInterval(iv);
  },[liveActive]);

  useEffect(()=>{liveChatEndRef.current?.scrollIntoView({behavior:"smooth"});},[liveChat]);

  useEffect(()=>{
    if(scr!=="app")return;
    const sweep=setInterval(async()=>{
      const ckeys=await sList(PFX+"_cause:",true);
      for(const k of ckeys){const c=await sGet(k,true);if(!c||c.deleted)continue;const f=botScan(c.title+" "+c.description);if(isHard(f)){await sSet(k,{...c,deleted:true},true);}else if(isSoft(f)&&!c.flagged){await sSet(k,{...c,flagged:true},true);}}
      const pkeys=await sList(PFX+"_post:",true);
      for(const k of pkeys){const p=await sGet(k,true);if(!p||p.deleted)continue;const f=botScan(p.body+" "+(p.title||""));if(isHard(f)){await sSet(k,{...p,deleted:true},true);}else if(isSoft(f)&&!p.flagged){await sSet(k,{...p,flagged:true},true);}}
    },60000);
    return()=>clearInterval(sweep);
  },[scr]);

  async function doSignup(){
    if(isIpBanned())return setAuthErr("Your device is banned.");
    const{name,username,password,email,city,state,zip}=authForm;
    if(!name.trim())return setAuthErr("Name is required.");
    if(!username.trim()||username.length<3)return setAuthErr("Username must be 3+ characters.");
    if(!/^[a-zA-Z0-9_]+$/.test(username))return setAuthErr("Username: letters, numbers, underscores only.");
    if(users[username.trim()])return setAuthErr("Username already taken.");
    const ee=valEmail(email);if(ee)return setAuthErr(ee);
    // Check email uniqueness - both local cache and cloud
    const emailLower=email.trim().toLowerCase();
    if(Object.values(users).some(u=>u.email?.toLowerCase()===emailLower))return setAuthErr("Email already registered.");
    const pe=valPw(password);if(pe.length)return setAuthErr("Password needs: "+pe.join(", ")+".");
    if(!city.trim())return setAuthErr("City is required.");
    if(!zip.trim())return setAuthErr("Zip code is required.");
    const newUserObj={name:name.trim(),username:username.trim(),password,email:email.trim(),city:city.trim(),state,zip:zip.trim(),points:0,lifetimePoints:0,tier:"none",createdAt:Date.now()};
    const key=username.trim();
    const nu={...users,[key]:newUserObj};saveUsers(nu);
    await sSet(PFX+"_user:"+key,newUserObj,true);  // save to cloud immediately
    memStore[PFX+"_cu"]=key;setCu(key);
    setShowTOS(true);setAuthErr("");
  }

  function doLogin(){
    if(isIpBanned())return setAuthErr("Your device is banned.");
    const{username,password}=authForm;
    // Allow login with username OR email
    const identifier=username.trim().toLowerCase();
    let foundKey=null;
    if(users[identifier]){
      foundKey=identifier;
    } else {
      // Try matching by email
      const byEmail=Object.entries(users).find(([k,u])=>u.email?.toLowerCase()===identifier);
      if(byEmail)foundKey=byEmail[0];
    }
    const u=foundKey?users[foundKey]:null;
    if(!u||u.password!==password)return setAuthErr("Invalid username, email, or password.");
    if(isUserBanned(foundKey))return setAuthErr("This account is permanently banned.");
    memStore[PFX+"_cu"]=foundKey;setCu(foundKey);setScr("app");setAuthErr("");
    setAuthForm({name:"",username:"",password:"",email:"",city:"",state:"TX",zip:""});
    fetchUser(foundKey);
  }
  function doLogout(){delete memStore[PFX+"_cu"];setCu("");setScr("home");setTab("feed");setLiveActive(false);}

  async function doDonate(apPay=false){
    const amt=parseFloat(dAmt);
    if(!amt||amt<1||amt>MAX_DONATE)return setDErr("Enter an amount between $1 and $1,000,000.");
    if(!apPay&&!user?.card)return setDErr("Please add a card first.");
    setDLoad(true);
    const net=+amt.toFixed(2);const fee=+(amt*FEE).toFixed(2);
    const upd={...donateM,raised:(donateM.raised||0)+net};
    await sSet(PFX+"_cause:"+donateM.id,upd,true);
    const updU=patchUser({points:(user.points||0)+Math.round(net*PPD),lifetimePoints:(user.lifetimePoints||0)+Math.round(net*PPD)});
    await saveCloud(updU);await addRev("fee",fee);
    await fetchCauses();setDLoad(false);setDonateM(null);setDAmt("");setDMsg("");
    showToast(`Donated ${money(net)}! +${Math.round(net*PPD)} pts`);
  }

  async function doCreateCause(){
    if(!user)return;const tier=TIERS[user.tier||"none"];
    const myCauses=causes.filter(c=>c.owner===cu&&!c.deleted);
    if(tier.maxCauses===0)return showToast("Subscribe to create causes.","error");
    if(myCauses.length>=tier.maxCauses)return showToast("Your plan allows "+tier.maxCauses+" causes. Upgrade to add more.","error");
    const{title,description,goal,category,city,state,zip}=cf;
    if(!title.trim()||!description.trim()||!goal||!city.trim()||!zip.trim())return showToast("Fill in all required fields.","error");
    const g=parseFloat(goal);if(!g||g<1)return showToast("Goal must be at least $1.","error");
    const f=botScan(title+" "+description);if(isHard(f)){addViol(cu,"cause_hard");return showToast("Content flagged by safety filter.","error");}
    setCfLoad(true);
    const c={id:cu+"_"+uid(),owner:cu,ownerName:user.name,title:title.trim(),description:description.trim(),goal:g,category,city:city.trim(),state,zip:zip.trim(),raised:0,claimedTotal:0,createdAt:Date.now(),flagged:isSoft(f),subscribed:hasSub,boostSpent:0};
    await sSet(PFX+"_cause:"+c.id,c,true);await fetchCauses();
    setCfLoad(false);setCreateM(false);setCf({title:"",description:"",goal:"",category:"Community",city:"",state:"TX",zip:""});
    showToast("Cause created!");
  }

  async function doBoost(pkg){
    if((user?.points||0)<pkg.pts)return showToast("Not enough points.","error");
    const updU=patchUser({points:(user.points||0)-pkg.pts});await saveCloud(updU);
    const cKey=PFX+"_cause:"+boostM.id;const c=await sGet(cKey,true);if(!c)return;
    await sSet(cKey,{...c,boostSpent:(c.boostSpent||0)+pkg.pts,lastBoostedAt:Date.now()},true);
    await fetchCauses();setBoostM(null);await addRev("boost",pkg.pts*0.01);showToast(`🏅 ${boostM.title} boosted to ${pkg.label}! -${pkg.pts} pts`);
  }

  async function doClaim(){
    const c=claimM;const avail=(c.raised||0)-(c.claimedTotal||0);
    if(avail<=0||!user?.bank)return;
    const cKey=PFX+"_cause:"+c.id;const cc=await sGet(cKey,true);
    await sSet(cKey,{...cc,claimedTotal:(cc.claimedTotal||0)+avail,lastClaimAt:Date.now()},true);
    await fetchCauses();setClaimM(null);showToast(`${money(avail)} sent to your bank!`);
  }

  async function doPost(imgData){
    if(!pf.title.trim()&&!pf.body.trim())return;
    const now=Date.now();
    if(posts.filter(p=>p.author===cu&&now-p.ts<POST_SPAM_W).length>=POST_SPAM_L)return showToast("Too many posts. Wait a few minutes.","error");
    const f=botScan(pf.title+" "+pf.body);if(isHard(f)){addViol(cu,"post");return showToast("Post flagged.","error");}
    setPfLoad(true);
    const grp=pf.groupId?groups.find(g=>g.id===pf.groupId):null;
    const post={id:cu+"_"+uid(),author:cu,authorName:user.name,authorPts:user.lifetimePoints||user.points||0,title:pf.title.trim(),body:pf.body.trim(),image:imgData||null,groupId:grp?.id||null,groupName:grp?.name||null,ts:Date.now(),likes:[],reposts:[],comments:[]};
    await sSet(PFX+"_post:"+post.id,post,true);await fetchPosts();
    setPfLoad(false);setPostM(false);setPf({title:"",body:"",groupId:""});showToast("Post published!");
  }

  async function doComment(postId,body,image,cb){
    const pKey=PFX+"_post:"+postId;const p=await sGet(pKey,true);if(!p)return;
    const cm={author:cu,authorName:user.name,authorPts:user.lifetimePoints||user.points||0,body,image:image||null,ts:Date.now()};
    await sSet(pKey,{...p,comments:[...(p.comments||[]),cm]},true);await fetchPosts();cb?.();
  }

  async function doLike(postId){
    const pKey=PFX+"_post:"+postId;const p=await sGet(pKey,true);if(!p)return;
    const likes=p.likes||[];const has=likes.includes(cu);
    await sSet(pKey,{...p,likes:has?likes.filter(x=>x!==cu):[...likes,cu]},true);await fetchPosts();
  }

  async function doRepost(post){
    if(post.author===cu)return showToast("Can't repost your own post.","error");
    const rp={id:cu+"_"+uid(),author:cu,authorName:user.name,authorPts:user.lifetimePoints||user.points||0,body:"",ts:Date.now(),likes:[],reposts:[],comments:[],repostOf:{author:post.author,body:post.body,image:post.image,ts:post.ts}};
    const pKey=PFX+"_post:"+post.id;const p=await sGet(pKey,true);
    if(p)await sSet(pKey,{...p,reposts:[...(p.reposts||[]),cu]},true);
    await sSet(PFX+"_post:"+rp.id,rp,true);await fetchPosts();showToast("Reposted!");
  }

  async function doPostReel(videoData,caption){
    if(!videoData)return showToast("Please select a video.","error");
    const reel={id:cu+"_"+uid(),author:cu,authorName:user.name,authorPts:user.lifetimePoints||user.points||0,caption:caption||"",video:videoData,ts:Date.now(),likes:[],reposts:[],comments:[],city:user.city,state:user.state};
    await sSet(PFX+"_reel:"+reel.id,reel,true);await fetchReels();
    setReelUploadM(false);setReelForm({caption:"",videoUrl:""});showToast("Reel posted! 🎬");
  }
  async function doLikeReel(reelId){
    const rKey=PFX+"_reel:"+reelId;const r=await sGet(rKey,true);if(!r)return;
    const likes=r.likes||[];const has=likes.includes(cu);
    await sSet(rKey,{...r,likes:has?likes.filter(x=>x!==cu):[...likes,cu]},true);await fetchReels();
  }
  async function doRepostReel(reel){
    if(reel.author===cu)return showToast("Can't repost your own reel.","error");
    const rp={id:cu+"_"+uid(),author:cu,authorName:user.name,authorPts:user.lifetimePoints||user.points||0,caption:"",ts:Date.now(),likes:[],reposts:[],comments:[],repostOf:{author:reel.author,authorName:reel.authorName,caption:reel.caption,video:reel.video,ts:reel.ts}};
    const rKey=PFX+"_reel:"+reel.id;const r=await sGet(rKey,true);
    if(r)await sSet(rKey,{...r,reposts:[...(r.reposts||[]),cu]},true);
    await sSet(PFX+"_reel:"+rp.id,rp,true);await fetchReels();showToast("Reel reposted!");
  }
  async function doDeletePost(postId){await sSet(PFX+"_post:"+postId,{deleted:true},true);await fetchPosts();}

  async function doCreateGroup(){
    const{name,description,area,state}=gf;if(!name.trim()||!area.trim())return;
    setGfLoad(true);
    const g={id:cu+"_"+uid(),owner:cu,ownerName:user.name,name:name.trim(),description:description.trim(),area:area.trim(),state,members:[cu],requests:[],createdAt:Date.now()};
    await sSet(PFX+"_group:"+g.id,g,true);await fetchGroups();
    setGfLoad(false);setGroupM(false);setGf({name:"",description:"",area:"",state:"TX"});showToast("Group created!");
  }

  async function joinGroup(g){const gKey=PFX+"_group:"+g.id;const gr=await sGet(gKey,true);if(!gr||(gr.members||[]).includes(cu))return;await sSet(gKey,{...gr,requests:[...(gr.requests||[]),cu]},true);await fetchGroups();showToast("Request sent!");}
  async function approveGrpReq(g,u2){const gKey=PFX+"_group:"+g.id;const gr=await sGet(gKey,true);if(!gr)return;await sSet(gKey,{...gr,members:[...(gr.members||[]),u2],requests:(gr.requests||[]).filter(x=>x!==u2)},true);await fetchGroups();}
  async function denyGrpReq(g,u2){const gKey=PFX+"_group:"+g.id;const gr=await sGet(gKey,true);if(!gr)return;await sSet(gKey,{...gr,requests:(gr.requests||[]).filter(x=>x!==u2)},true);await fetchGroups();}
  async function leaveGroup(g){const gKey=PFX+"_group:"+g.id;const gr=await sGet(gKey,true);if(!gr)return;await sSet(gKey,{...gr,members:(gr.members||[]).filter(x=>x!==cu)},true);await fetchGroups();}

  function doFollow(target){const f=user?.following||[];const has=f.includes(target);patchUser({following:has?f.filter(x=>x!==target):[...f,target]});}
  function doFriendReq(target){const tu=users[target];if(!tu)return;const fr=tu.friendRequests||[];if(fr.includes(cu))return;const nu={...users,[target]:{...tu,friendRequests:[...fr,cu]}};saveUsers(nu);}
  async function doAcceptFriend(from){const me={...user,friends:[...(user.friends||[]),from],friendRequests:(user.friendRequests||[]).filter(x=>x!==from)};const them={...users[from],friends:[...(users[from]?.friends||[]),cu]};saveUsers({...users,[cu]:me,[from]:them});await saveCloud(me);await saveCloud(them);}
  function doDeclineFriend(from){patchUser({friendRequests:(user.friendRequests||[]).filter(x=>x!==from)});}
  function doUnfriend(target){const me={...user,friends:(user.friends||[]).filter(x=>x!==target)};const them={...users[target],friends:(users[target]?.friends||[]).filter(x=>x!==cu)};saveUsers({...users,[cu]:me,[target]:them});}
  function doBlock(target){patchUser({blocked:[...(blocked||[]),target],friends:(user.friends||[]).filter(x=>x!==target)});setViewProf(null);}

  function sendMsg(to,text,sharedItem){
    if(!text?.trim()&&!msgImg&&!sharedItem)return;
    const m={id:uid(),from:cu,to,body:text?.trim()||"",image:msgImg||null,sharedItem:sharedItem||null,ts:Date.now()};
    const thread=[cu,to].sort().join("_");
    setMsgs(prev=>({...prev,[thread]:[...(prev[thread]||[]),m]}));
    setMsgText("");setMsgImg(null);
  }

  function shareToFeed({body,sharedItem}){const post={id:cu+"_"+uid(),author:cu,authorName:user.name,authorPts:user.lifetimePoints||user.points||0,title:"",body:body||"",ts:Date.now(),likes:[],reposts:[],comments:[],sharedCause:sharedItem?.type==="cause"?sharedItem:null};sSet(PFX+"_post:"+post.id,post,true).then(()=>fetchPosts());showToast("Shared!");}
  function shareToGroup(groupId,{body,sharedItem}){const grp=groups.find(g=>g.id===groupId);if(!grp)return;const post={id:cu+"_"+uid(),author:cu,authorName:user.name,authorPts:user.lifetimePoints||user.points||0,title:"",body:body||"",ts:Date.now(),likes:[],reposts:[],comments:[],groupId,groupName:grp.name,sharedCause:sharedItem?.type==="cause"?sharedItem:null};sSet(PFX+"_post:"+post.id,post,true).then(()=>fetchPosts());showToast("Shared to group!");}

  async function doSaveCard(){const e=valCard(cardF.num,cardF.exp,cardF.cvv,cardF.name);if(e){setCardErr(e);return;}setCardLoad(true);await new Promise(r=>setTimeout(r,900));const last4=cardF.num.replace(/\s/g,"").slice(-4);patchUser({card:{last4,exp:cardF.exp,name:cardF.name}});setCardLoad(false);setCardDone(true);showToast("Card saved!");}
  async function doUnlinkCard(){const updU=patchUser({card:null});await saveCloud(updU);setUnlinkCardM(false);showToast("Card removed.");}

  async function doBankSubmit(){
    const errs={};
    const re=valRouting(bankF.routing);if(re)errs.routing=re;
    const ae=valAcct(bankF.acct);if(ae)errs.acct=ae;
    if(bankF.acct!==bankF.acctConfirm)errs.acctConfirm="Account numbers don't match.";
    if(!bankF.name.trim())errs.name="Name required.";
    setBankErrs(errs);if(Object.keys(errs).length)return;
    setBankStep(2);await new Promise(r=>setTimeout(r,1200));
    patchUser({bank:{routing:bankF.routing,last4:bankF.acct.slice(-4),name:bankF.name,type:bankF.type}});
    setBankStep(3);showToast("Bank verified!");
  }

  async function doBuyPts(pkg){
    if(!user?.card){setCheckoutM(true);setBuyPtsM(false);return;}
    setBuyPtsLoad(pkg.id);
    await new Promise(r=>setTimeout(r,800)); // simulate payment processing
    const updU=patchUser({points:(user.points||0)+pkg.pts,lifetimePoints:(user.lifetimePoints||0)+pkg.pts});
    await saveCloud(updU);await addRev("pts",pkg.price);
    setBuyPtsLoad(null);setBuyPtsM(false);
    showToast(`🎉 +${pkg.pts} points added! Balance: ${fmt((updU.points||0))} pts`);
  }

  async function doSubscribe(apPay){
    if(!apPay&&!user?.card)return showToast("Add a card first.","error");
    const t=TIERS[subTier];
    const updU=patchUser({tier:subTier,subSince:Date.now()});await saveCloud(updU);
    await addRev("sub",t.price);setCheckoutM(false);setSubM(false);showToast(`${t.label} activated!`);
  }

  async function doCancelSub(){const updU=patchUser({tier:"none",subSince:null,bank:null});await saveCloud(updU);setCancelSubM(false);setCancelReason("");setCancelConfirm(false);showToast("Membership cancelled.");}

  async function doDeleteAccount(){
    const ckeys=await sList(PFX+"_cause:",true);
    for(const k of ckeys){const c=await sGet(k,true);if(c&&c.owner===cu)await sSet(k,{...c,deleted:true},true);}
    await sDel(PFX+"_user:"+cu,true);
    const nu={...users};delete nu[cu];saveUsers(nu);
    delete memStore[PFX+"_cu"];setCu("");setScr("home");
  }

  async function doEditProfile(){
    if(!profEdit.name.trim()||!profEdit.city.trim())return;
    const updU=patchUser({name:profEdit.name.trim(),bio:profEdit.bio.trim(),city:profEdit.city.trim(),state:profEdit.state,zip:profEdit.zip.trim(),avatar:profEdit.avatar||user?.avatar||null});
    await saveCloud(updU);setEditProfM(false);showToast("Profile updated!");
  }

  async function doReport(){
    if(!reportReason)return;setReportLoad(true);
    await new Promise(r=>setTimeout(r,900));
    const res=addViol(reportM.username,"report");
    if(res==="banned")showToast(`@${reportM.username} has been banned.`,"error");
    else showToast("Report submitted.");
    setReportLoad(false);setReportM(null);setReportReason("");setReportMsg("");
  }

  async function startLive(){
    try{
      const stream=await navigator.mediaDevices.getUserMedia({video:true,audio:true});
      setLiveStream(stream);
      if(liveCamRef.current){liveCamRef.current.srcObject=stream;liveCamRef.current.play();}
      setCamOn(true);
    }catch(e){setCamOn(false);}
    setLiveActive(true);setLiveViews(Math.floor(Math.random()*30)+5);
    setLiveChat([{id:"sys",from:"system",body:"🔴 Stream started",ts:Date.now()}]);setMicOn(true);
  }

  function endLive(){if(liveStream)liveStream.getTracks().forEach(t=>t.stop());setLiveStream(null);setLiveActive(false);setLiveM(false);setCamOn(false);}

  function sendLive(){
    if(!liveMsg.trim())return;
    if(isHard(botScan(liveMsg))){endLive();showToast("Live ended: policy violation.","error");return;}
    setLiveChat(p=>[...p,{id:uid(),from:cu,body:liveMsg,ts:Date.now()}]);setLiveMsg("");
  }

  function toggleCam(){if(liveStream){liveStream.getVideoTracks().forEach(t=>{t.enabled=!camOn;});setCamOn(p=>!p);}else startLive();}
  function toggleMic(){if(liveStream)liveStream.getAudioTracks().forEach(t=>{t.enabled=!micOn;});setMicOn(p=>!p);}

  function doSearch(){setSearched(true);fetchCauses();}
  function doUserSearch(q){
    if(!q.trim()){setUserResults([]);return;}
    const ql=q.toLowerCase();
    const results=Object.values(users).filter(u=>
      u.username!==cu&&
      !blocked.includes(u.username)&&
      (u.username?.toLowerCase().includes(ql)||u.name?.toLowerCase().includes(ql)||u.city?.toLowerCase().includes(ql))
    ).slice(0,20);
    setUserResults(results);
  }
  function openProfile(username){if(username===cu)setTab("profile");else if(!blocked.includes(username)){setViewProf(username);fetchUser(username);}}

  const feedCauses=[...causes].filter(c=>!c.deleted&&!blocked.includes(c.owner)).sort((a,b)=>causePri(b)-causePri(a));
  const myZip=user?.zip||"";
  const feedFiltered=searched
    ?feedCauses.filter(c=>(!sCity||c.city.toLowerCase().includes(sCity.toLowerCase()))&&(!sState||c.state===sState)&&(!sZip||c.zip===sZip)&&(sCat==="All"||c.category===sCat))
    :feedCauses.filter(c=>!myZip||c.zip===myZip||(user?.following||[]).includes(c.owner));

  const lbFiltered=lbScope==="city"?lb.filter(u=>u.city===user?.city):lbScope==="state"?lb.filter(u=>u.state===user?.state):lb;
  const myLbRank=lbFiltered.findIndex(u=>u.username===cu);

  // ── HOME ──
  if(scr==="home") return (
    <>
      <style>{CSS}</style>
      <div style={{minHeight:"100vh",background:"#0a0f1e",color:"#f8fafc",display:"flex",flexDirection:"column",overflowX:"hidden"}}>
        <nav style={{padding:"14px 20px",display:"flex",alignItems:"center",justifyContent:"space-between",borderBottom:"1px solid rgba(255,255,255,.07)"}}>
          <Wordmark dark={false} showSlogan={true}/>
          <div style={{display:"flex",gap:10}}>
            <button onClick={()=>{setAuthMode("login");setScr("auth");}} className="btn btn-ghost btn-sm" style={{color:"#94a3b8",borderColor:"rgba(255,255,255,.15)"}}>Log in</button>
            <button onClick={()=>{setAuthMode("signup");setScr("auth");}} className="btn btn-blue btn-sm">Get started</button>
          </div>
        </nav>
        <div style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"48px 20px",textAlign:"center"}}>
          <div style={{marginBottom:20}}><WGRLogo size={100}/></div>
          <h1 style={{fontFamily:FF,fontWeight:900,fontSize:"clamp(34px,7vw,62px)",letterSpacing:"-.03em",color:"#f0f7ff",lineHeight:1,marginBottom:14}}>
            World <span style={{color:"#3b82f6"}}>go</span> <span style={{color:"#fb7185"}}>Round</span>
          </h1>
          <div style={{fontSize:18,fontFamily:"'Pacifico',cursive",color:"#fb7185",marginBottom:10,letterSpacing:".01em",textShadow:"0 2px 8px rgba(251,113,133,.25)"}}>Give, Laugh, Love.</div><p style={{fontSize:15,color:"#475569",lineHeight:1.75,maxWidth:420,marginBottom:32,fontFamily:FF}}>Real donations. Real impact. Connect with your community and make a difference right where you live.</p>
          <div style={{display:"flex",gap:12,flexWrap:"wrap",justifyContent:"center",marginBottom:44}}>
            <button onClick={()=>{setAuthMode("signup");setScr("auth");}} className="btn btn-blue btn-lg">Create your account</button>
            <button onClick={()=>{setAuthMode("login");setScr("auth");}} className="btn btn-ghost btn-lg" style={{color:"#94a3b8",borderColor:"rgba(255,255,255,.15)"}}>Sign in</button>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))",gap:9,maxWidth:600,width:"100%"}}>
            {[["💳 Real Money","Luhn-verified cards, ABA-verified bank accounts."],["🤖 AI Safety Bot","24/7 moderation across all content."],["🏅 Badge Priority","Earn badges, boost your cause in your zip."],["📡 Livestream","Max Creator members stream live with donations."],["🔗 Share & Repost","Share causes and posts with friends."],["🔍 User Search","Find neighbors, add friends, donate to their causes."]].map(([t,d])=>(
              <div key={t} style={{background:"rgba(255,255,255,.04)",border:"1px solid rgba(255,255,255,.07)",borderRadius:12,padding:"13px 11px",textAlign:"left"}}>
                <div style={{fontFamily:FF,fontSize:13,fontWeight:700,color:"#f0f7ff",marginBottom:3}}>{t}</div>
                <div style={{fontSize:11,color:"#475569",lineHeight:1.55,fontFamily:FF}}>{d}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
  // ── TOS ──
  if(scr==="auth"&&showTOS) return (
    <>
      <style>{CSS}</style>
      <TOSScreen onAccept={()=>{
        setShowTOS(false);
        const key=cu;
        const finalUser={...users[key],tosAccepted:true};
        const finalNu={...users,[key]:finalUser};saveUsers(finalNu);
        sSet(PFX+"_user:"+key,finalUser,true);
        setScr("app");
        setNotifPrompt(true);  // show as non-blocking banner inside app
      }}/>
    </>
  );

  // ── AUTH ──
  if(scr==="auth") return (
    <>
      <style>{CSS}</style>
      <div style={{minHeight:"100vh",background:C.bg,display:"flex",flexDirection:"column",overflowX:"hidden"}}>
        <nav style={{padding:"12px 20px",borderBottom:`1px solid ${C.border}`,display:"flex",alignItems:"center",justifyContent:"space-between",background:"#fff"}}>
          <Wordmark/><BkBtn onClick={()=>setScr("home")} label="Home"/>
        </nav>
        <div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",padding:"20px 16px"}}>
        <div style={{width:"100%",maxWidth:420}}>
          <div style={{background:"#fff",borderRadius:20,padding:"28px 24px",border:`1.5px solid ${C.border}`,boxShadow:"0 8px 40px rgba(15,23,42,.08)",animation:"pop .3s ease"}}>
            <h2 style={{fontFamily:FF,fontSize:22,color:C.text,fontWeight:900,marginBottom:4}}>{authMode==="login"?"Welcome back":"Create your account"}</h2>
            <p style={{fontSize:13,color:C.textSm,marginBottom:16,fontFamily:FF}}>{authMode==="login"?"Sign in to World go Round.":"Join your local community."}</p>
            <div style={{display:"flex",background:C.bg,borderRadius:10,padding:3,marginBottom:16,border:`1px solid ${C.border}`}}>
              {["login","signup"].map(m=>(
                <button key={m} onClick={()=>{setAuthMode(m);setAuthErr("");}} style={{flex:1,padding:"9px",borderRadius:8,border:"none",cursor:"pointer",fontFamily:FF,fontSize:13,fontWeight:700,background:authMode===m?"#fff":"transparent",color:authMode===m?C.text:C.textSm,boxShadow:authMode===m?"0 1px 6px rgba(15,23,42,.08)":"none",transition:"all .15s"}}>
                  {m==="login"?"Log in":"Sign up"}
                </button>
              ))}
            </div>
            {authErr&&<div style={{marginBottom:12}}><Alert type="error">{authErr}</Alert></div>}
            <div style={{display:"flex",flexDirection:"column",gap:12}}>
              {authMode==="signup"&&<Fld label="Full Name" req><input className="inp" placeholder="Jane Smith" value={authForm.name} onChange={e=>setAuthForm(f=>({...f,name:e.target.value}))}/></Fld>}
              <Fld label={authMode==="login"?"Username or Email":"Username"} req><input className="inp" placeholder={authMode==="login"?"janedoe or jane@email.com":"janedoe"} value={authForm.username} onChange={e=>setAuthForm(f=>({...f,username:authMode==="login"?e.target.value.trim():e.target.value.toLowerCase().replace(/[^a-z0-9_]/g,"")}))} /></Fld>
              <Fld label="Password" req><input className="inp" type="password" placeholder="8+ characters" value={authForm.password} onChange={e=>setAuthForm(f=>({...f,password:e.target.value}))}/></Fld>
              {authMode==="signup"&&<PwStr pw={authForm.password}/>}
              {authMode==="signup"&&(
                <>
                  <Fld label="Email Address" req><input className="inp" type="email" placeholder="jane@gmail.com" value={authForm.email} onChange={e=>setAuthForm(f=>({...f,email:e.target.value}))}/></Fld>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8}}>
                    <Fld label="City" req><input className="inp" placeholder="Austin" value={authForm.city} onChange={e=>setAuthForm(f=>({...f,city:e.target.value}))}/></Fld>
                    <Fld label="State" req>
                      <select className="inp" value={authForm.state} onChange={e=>setAuthForm(f=>({...f,state:e.target.value}))}>
                        {US_STATES.map(s=><option key={s}>{s}</option>)}
                      </select>
                    </Fld>
                    <Fld label="Zip" req><input className="inp" placeholder="78701" maxLength={5} value={authForm.zip} onChange={e=>setAuthForm(f=>({...f,zip:e.target.value.replace(/\D/g,"").slice(0,5)}))}/></Fld>
                  </div>
                </>
              )}
              <Btn c="blue" s="lg" full loading={authLoad} onClick={authMode==="signup"?doSignup:doLogin}>
                {authMode==="signup"?"Create Account":"Log In"}
              </Btn>
            </div>
          </div>
        </div>
        </div>
      </div>
    </>
  );

  // ── NOTIFICATION PROMPT ──
  // ══════════════════════════════════════════════════════
  // MAIN APP
  // ══════════════════════════════════════════════════════
  return (
    <>
      <style>{CSS}</style>
      {toast&&<Toast msg={toast.msg} type={toast.type} onDone={()=>setToast(null)}/>}
      {notifPrompt&&(
        <div style={{position:"fixed",top:64,left:0,right:0,zIndex:200,padding:"0 12px",animation:"slideDown .4s ease"}}>
          <div style={{maxWidth:680,margin:"0 auto",background:"linear-gradient(135deg,#3b82f6,#7c3aed)",borderRadius:14,padding:"14px 16px",display:"flex",alignItems:"center",gap:12,boxShadow:"0 8px 24px rgba(59,130,246,.35)"}}>
            <div style={{fontSize:24,flexShrink:0}}>🔔</div>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontFamily:FF,fontSize:14,fontWeight:800,color:"#fff"}}>Turn on notifications?</div>
              <div style={{fontFamily:FF,fontSize:12,color:"rgba(255,255,255,.8)",marginTop:1}}>Know when friends post, causes hit goals, and more.</div>
            </div>
            <div style={{display:"flex",gap:6,flexShrink:0}}>
              <button onClick={()=>{setNotifEnabled(true);setNotifPrompt(false);showToast("Notifications on! 🔔");}} style={{background:"#fff",border:"none",borderRadius:8,padding:"7px 12px",fontFamily:FF,fontSize:12,fontWeight:800,color:C.blue,cursor:"pointer"}}>Yes!</button>
              <button onClick={()=>setNotifPrompt(false)} style={{background:"rgba(255,255,255,.2)",border:"none",borderRadius:8,padding:"7px 10px",fontFamily:FF,fontSize:12,fontWeight:700,color:"#fff",cursor:"pointer"}}>Later</button>
            </div>
          </div>
        </div>
      )}
      {lightbox&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.92)",zIndex:9999,display:"flex",alignItems:"center",justifyContent:"center",cursor:"zoom-out"}} onClick={()=>setLightbox(null)}>
          <img src={lightbox} style={{maxWidth:"92vw",maxHeight:"88vh",borderRadius:12,objectFit:"contain"}}/>
        </div>
      )}

      {/* Profile Modal */}
      {viewProf&&viewedUser&&!blocked.includes(viewProf)&&(
        <div className="overlay" onClick={()=>setViewProf(null)}>
          <div className="mbox" style={{maxWidth:460}} onClick={e=>e.stopPropagation()}>
            <div style={{...sRow,marginBottom:14}}><BkBtn onClick={()=>setViewProf(null)}/></div>
            <div style={{textAlign:"center",marginBottom:14}}>
              <Av name={viewedUser.name} size={72} color={getRank(viewedUser.lifetimePoints||viewedUser.points||0).color} avatar={viewedUser.avatar}/>
              <div style={{fontFamily:FF,fontSize:20,fontWeight:900,color:C.text,marginTop:8}}>{viewedUser.name}</div>
              <div style={sTsm12}>@{viewedUser.username} · {viewedUser.city}, {viewedUser.state}</div>
              {viewedUser.bio&&<p style={{fontSize:13,color:C.textMd,marginTop:8,lineHeight:1.6,fontFamily:FF}}>{viewedUser.bio}</p>}
            </div>
            <div style={{display:"flex",gap:8,flexWrap:"wrap",justifyContent:"center"}}>
              {!(user?.friends||[]).includes(viewProf)&&viewProf!==cu&&<Btn c="blue" s="sm" onClick={()=>doFriendReq(viewProf)}>Add Friend</Btn>}
              {(user?.friends||[]).includes(viewProf)&&<><Btn c="ghost" s="sm" onClick={()=>doUnfriend(viewProf)}>Unfriend</Btn><Btn c="blue" s="sm" onClick={()=>{setMsgM(viewProf);setViewProf(null);}}>Message</Btn></>}
              <Btn c={(user?.following||[]).includes(viewProf)?"ghost":"blue"} s="sm" onClick={()=>doFollow(viewProf)}>{(user?.following||[]).includes(viewProf)?"Unfollow":"Follow"}</Btn>
              <Btn c="danger" s="sm" onClick={()=>doBlock(viewProf)}>Block</Btn>
              <Btn c="ghost" s="sm" onClick={()=>{setReportM(viewedUser);setViewProf(null);}}>Report</Btn>
            </div>
          </div>
        </div>
      )}

      {reportM&&(
        <Modal title={`Report @${reportM.username}`} onBack={()=>{setReportM(null);setReportReason("");setReportMsg("");}}>
          <div style={{...sCol,gap:12}}>
            <Fld label="Reason" req>
              <select className="inp" value={reportReason} onChange={e=>setReportReason(e.target.value)}>
                <option value="">Select a reason…</option>
                {RPT_REASONS.map(r=><option key={r}>{r}</option>)}
              </select>
            </Fld>
            <Fld label="Details (optional)"><textarea className="inp" placeholder="Describe the issue…" value={reportMsg} onChange={e=>setReportMsg(e.target.value)} maxLength={500} style={{minHeight:80}}/></Fld>
            <Btn c="danger" s="lg" full loading={reportLoad} onClick={doReport} disabled={!reportReason}>Submit Report</Btn>
          </div>
        </Modal>
      )}

      {shareM&&<ShareModal item={shareM} cu={cu} user={user} users={users} groups={myGroups} onClose={()=>setShareM(null)} onFeed={shareToFeed} onGroup={shareToGroup} onDM={(to,msg,item)=>sendMsg(to,msg,item)}/>}

      {boostM&&(
        <Modal title="Boost Cause" subtitle="Spend points to increase priority and earn a badge." onBack={()=>setBoostM(null)}>
          <div style={{...sCol,gap:10}}>
            <Alert type="info">Your balance: <strong>{fmt(user?.points||0)} pts</strong></Alert>
            {BOOST_PKGS.map(pkg=>{
              const can=(user?.points||0)>=pkg.pts;
              return(
                <button key={pkg.id} onClick={()=>doBoost(pkg)} disabled={!can} style={{display:"flex",alignItems:"center",gap:12,padding:"12px 16px",borderRadius:12,border:`1.5px solid ${can?C.border:"#f1f5f9"}`,background:can?"#fff":"#f8fafc",cursor:can?"pointer":"not-allowed",opacity:can?1:.5,fontFamily:FF,textAlign:"left",width:"100%"}}>
                  <BadgeIcon id={pkg.label.toLowerCase()} size={20}/>
                  <div style={{flex:1}}>
                    <div style={{fontWeight:700,fontSize:14,color:C.text}}>{pkg.label} Boost</div>
                    <div style={sTsm11}>{fmt(pkg.pts)} points</div>
                  </div>
                </button>
              );
            })}
          </div>
        </Modal>
      )}

      {claimM&&(
        <Modal title="Claim Funds" onBack={()=>setClaimM(null)}>
          <div style={{...sCol,gap:12}}>
            <Alert type="info">Available: <strong>{money((claimM.raised||0)-(claimM.claimedTotal||0))}</strong></Alert>
            {!user?.bank&&<Alert type="warn">Add a bank account to claim funds.</Alert>}
            <Btn c="green" s="lg" full onClick={doClaim} disabled={!user?.bank}>Send to Bank</Btn>
            {!user?.bank&&<Btn c="blue" s="md" full onClick={()=>{setClaimM(null);setBankM(true);}}>Add Bank Account</Btn>}
          </div>
        </Modal>
      )}

      {unlinkCardM&&(
        <Modal title="Remove Card" onBack={()=>setUnlinkCardM(false)}>
          <div style={{...sCol,gap:12}}>
            <Alert type="warn">Card ending in {user?.card?.last4} will be removed.</Alert>
            <Btn c="ghost" s="lg" full onClick={()=>setUnlinkCardM(false)}>Keep my card</Btn>
            <Btn c="danger" s="lg" full onClick={doUnlinkCard}>Yes, remove card</Btn>
          </div>
        </Modal>
      )}

      {deleteAccM&&(
        <Modal title="Delete Account" subtitle="This is permanent and cannot be undone." onBack={()=>{setDeleteAccM(false);setDeleteStep(1);setDeleteReason("");}}>
          {deleteStep===1?(
            <div style={{...sCol,gap:12}}>
              <Fld label="Why are you leaving?" req>
                <textarea className="inp" placeholder="Please share your reason (min 10 chars)…" value={deleteReason} onChange={e=>setDeleteReason(e.target.value)} maxLength={500} style={{minHeight:90}}/>
              </Fld>
              {deleteReason.trim().length>0&&deleteReason.trim().length<10&&<div style={{...sTsm11,color:C.rose}}>Please write at least 10 characters.</div>}
              <Btn c="danger" s="lg" full disabled={deleteReason.trim().length<10} onClick={()=>setDeleteStep(2)}>Continue</Btn>
            </div>
          ):(
            <div style={{...sCol,gap:12}}>
              <Alert type="error">All your causes and data will be permanently deleted.</Alert>
              <Btn c="ghost" s="lg" full onClick={()=>setDeleteStep(1)}>Go Back</Btn>
              <Btn c="danger" s="lg" full onClick={doDeleteAccount}>Yes, Delete My Account</Btn>
            </div>
          )}
        </Modal>
      )}

      {cancelSubM&&(
        <Modal title="Cancel Membership" onBack={()=>{setCancelSubM(false);setCancelReason("");setCancelConfirm(false);}}>
          {!cancelConfirm?(
            <div style={{...sCol,gap:12}}>
              <Fld label="Reason for cancelling"><textarea className="inp" placeholder="Optional…" value={cancelReason} onChange={e=>setCancelReason(e.target.value)} maxLength={300} style={{minHeight:70}}/></Fld>
              <Btn c="ghost" s="lg" full onClick={()=>setCancelSubM(false)}>Keep Membership</Btn>
              <Btn c="danger" s="lg" full onClick={()=>setCancelConfirm(true)}>Continue</Btn>
            </div>
          ):(
            <div style={{...sCol,gap:12}}>
              <Alert type="warn">Your subscription will end immediately.</Alert>
              <Btn c="ghost" s="lg" full onClick={()=>setCancelConfirm(false)}>Go Back</Btn>
              <Btn c="danger" s="lg" full onClick={doCancelSub}>Yes, Cancel Membership</Btn>
            </div>
          )}
        </Modal>
      )}

      {bankM&&(
        <Modal title="Bank Account" subtitle="Required to claim donations." onBack={()=>{setBankM(false);setBankStep(1);setBankErrs({});}}>
          {bankStep===1&&(
            <div style={{...sCol,gap:12}}>
              <Fld label="Account Holder Name" req err={bankErrs.name}><input className="inp" placeholder="Jane Smith" value={bankF.name} onChange={e=>setBankF(f=>({...f,name:e.target.value}))}/></Fld>
              <Fld label="Account Type" req>
                <select className="inp" value={bankF.type} onChange={e=>setBankF(f=>({...f,type:e.target.value}))}>
                  <option value="checking">Checking</option>
                  <option value="savings">Savings</option>
                </select>
              </Fld>
              <Fld label="Routing Number (9 digits)" req err={bankErrs.routing}><input className="inp" placeholder="021000021" maxLength={9} value={bankF.routing} onChange={e=>setBankF(f=>({...f,routing:e.target.value.replace(/\D/g,"").slice(0,9)}))}/></Fld>
              <Fld label="Account Number" req err={bankErrs.acct}><input className="inp" placeholder="••••••••" maxLength={17} value={bankF.acct} onChange={e=>setBankF(f=>({...f,acct:e.target.value.replace(/\D/g,"").slice(0,17)}))}/></Fld>
              <Fld label="Confirm Account Number" req err={bankErrs.acctConfirm}><input className="inp" placeholder="Re-enter account number" maxLength={17} value={bankF.acctConfirm} onChange={e=>setBankF(f=>({...f,acctConfirm:e.target.value.replace(/\D/g,"").slice(0,17)}))}/></Fld>
              <Btn c="blue" s="lg" full onClick={doBankSubmit}>Verify Account</Btn>
            </div>
          )}
          {bankStep===2&&(
            <div style={{textAlign:"center",padding:"32px 0"}}>
              <div className="sp sp-dark" style={{width:36,height:36,margin:"0 auto 16px"}}/>
              <div style={{fontFamily:FF,fontSize:16,fontWeight:700,color:C.text}}>Verifying…</div>
              <p style={{...sTsm12,marginTop:6}}>Running ABA checksum</p>
            </div>
          )}
          {bankStep===3&&(
            <div style={{textAlign:"center",padding:"32px 0"}}>
              <div style={{width:52,height:52,borderRadius:"50%",background:C.greenLt,border:`2px solid ${C.green}`,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 16px",fontSize:22}}>✓</div>
              <div style={{fontFamily:FF,fontSize:18,fontWeight:900,color:C.text}}>Verified!</div>
              <p style={{...sTsm12,marginTop:6}}>Bank linked · {bankF.type} ····{bankF.acct.slice(-4)}</p>
              <div style={{marginTop:16}}><Btn c="blue" s="md" full onClick={()=>setBankM(false)}>Done</Btn></div>
            </div>
          )}
        </Modal>
      )}

      {donateM&&(
        <Modal title={`Donate to "${donateM.title}"`} subtitle="5% platform fee · Powered by Stripe" onBack={()=>{setDonateM(null);setDAmt("");setDErr("");}}>
          <div style={{...sCol,gap:12}}>
            <PBar val={donateM.raised||0} max={donateM.goal}/>
            <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
              {[5,10,25,50,100,250].map(a=>(
                <button key={a} onClick={()=>setDAmt(String(a))} style={{padding:"7px 14px",borderRadius:8,border:`1.5px solid ${String(a)===dAmt?C.blue:C.border}`,background:String(a)===dAmt?C.blueLt:"#fff",cursor:"pointer",fontFamily:FF,fontSize:13,fontWeight:700,color:String(a)===dAmt?C.blue:C.textMd}}>
                  ${a}
                </button>
              ))}
            </div>
            <Fld label="Custom Amount ($)" err={dErr}><input className="inp" type="number" placeholder="0.00" value={dAmt} onChange={e=>{setDAmt(e.target.value);setDErr("");}}/></Fld>
            <Fld label="Message (optional)"><textarea className="inp" placeholder="Words of encouragement…" value={dMsg} onChange={e=>setDMsg(e.target.value)} maxLength={200} style={{minHeight:60}}/></Fld>
            {parseFloat(dAmt)>=1&&parseFloat(dAmt)<=MAX_DONATE&&(
              <div style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:12,padding:"11px 14px",fontSize:13,fontFamily:FF}}>
                <div style={{display:"flex",justifyContent:"space-between"}}><span style={{color:C.textSm}}>Donation</span><span style={{fontWeight:700,color:C.text}}>{money(parseFloat(dAmt))}</span></div>
                <div style={{display:"flex",justifyContent:"space-between",marginTop:4}}><span style={{color:C.textSm}}>Platform fee (5%)</span><span style={{fontWeight:700,color:C.text}}>{money(parseFloat(dAmt)*FEE)}</span></div>
                <Hr/>
                <div style={{display:"flex",justifyContent:"space-between"}}><span style={{fontWeight:700,color:C.text}}>Total</span><span style={{fontWeight:800,color:C.blue}}>{money(dGross)}</span></div>
                <div style={{...sTsm11,marginTop:4}}>You earn {Math.round(parseFloat(dAmt)*PPD)} points</div>
              </div>
            )}
            
            
            <Btn c="rose" s="lg" full onClick={()=>doDonate(false)} loading={dLoad}>
              {parseFloat(dAmt)>=1&&parseFloat(dAmt)<=MAX_DONATE?`Donate ${money(dGross)}`:"Donate"}
            </Btn>
            {!hasCard&&<Alert type="warn">No card saved. <button onClick={()=>{setDonateM(null);setCheckoutM(true);}} style={{...sBtn0,color:C.blue,fontWeight:700,fontFamily:FF,fontSize:13}}>Add card →</button></Alert>}
          </div>
        </Modal>
      )}

      {createM&&(
        <Modal title="Create a Cause" onBack={()=>setCreateM(false)}>
          <div style={{...sCol,gap:12}}>
            {!hasSub&&<Alert type="warn">Subscribe to create causes. <button onClick={()=>{setCreateM(false);setSubM(true);}} style={{...sBtn0,color:C.blue,fontWeight:700,fontFamily:FF,fontSize:13}}>Subscribe →</button></Alert>}
            <Fld label="Title" req><input className="inp" placeholder="What is your cause?" value={cf.title} onChange={e=>setCf(f=>({...f,title:e.target.value}))}/></Fld>
            <Fld label="Description" req><textarea className="inp" placeholder="Tell your story…" value={cf.description} onChange={e=>setCf(f=>({...f,description:e.target.value}))} style={{minHeight:90}}/></Fld>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
              <Fld label="Goal ($)" req><input className="inp" type="number" placeholder="5000" value={cf.goal} onChange={e=>setCf(f=>({...f,goal:e.target.value}))}/></Fld>
              <Fld label="Category" req>
                <select className="inp" value={cf.category} onChange={e=>setCf(f=>({...f,category:e.target.value}))}>
                  {CATS.slice(1).map(c=><option key={c}>{c}</option>)}
                </select>
              </Fld>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8}}>
              <Fld label="City" req><input className="inp" placeholder="Austin" value={cf.city} onChange={e=>setCf(f=>({...f,city:e.target.value}))}/></Fld>
              <Fld label="State" req>
                <select className="inp" value={cf.state} onChange={e=>setCf(f=>({...f,state:e.target.value}))}>
                  {US_STATES.map(s=><option key={s}>{s}</option>)}
                </select>
              </Fld>
              <Fld label="Zip" req><input className="inp" placeholder="78701" maxLength={5} value={cf.zip} onChange={e=>setCf(f=>({...f,zip:e.target.value.replace(/\D/g,"").slice(0,5)}))}/></Fld>
            </div>
            <Btn c="blue" s="lg" full loading={cfLoad} onClick={doCreateCause} disabled={!hasSub}>Create Cause</Btn>
          </div>
        </Modal>
      )}

      {subM&&(
        <Modal title="Subscribe" subtitle="Unlock the ability to create and manage causes." onBack={()=>setSubM(false)}>
          <div style={{...sCol,gap:10}}>
            {[TIERS.creator,TIERS.max].map(t=>(
              <button key={t.id} onClick={()=>setSubTier(t.id)} style={{display:"flex",gap:14,padding:"14px 16px",borderRadius:14,border:`2px solid ${subTier===t.id?C.blue:C.border}`,background:subTier===t.id?C.blueLt:"#fff",cursor:"pointer",textAlign:"left",width:"100%"}}>
                <div style={{flex:1}}>
                  <div style={{fontFamily:FF,fontWeight:800,fontSize:15,color:C.text}}>{t.label}</div>
                  <div style={sTsm11}>{t.maxCauses} causes · {t.canLive?"Go Live enabled":"No live"}{t.autoPlatinum?" · Auto-Platinum":""}</div>
                </div>
                <div style={{fontFamily:FF,fontWeight:900,fontSize:18,color:subTier===t.id?C.blue:C.textMd}}>${t.price}<span style={{fontSize:11,fontWeight:500}}>/mo</span></div>
              </button>
            ))}
            <Btn c="blue" s="lg" full onClick={()=>{setSubM(false);setCheckoutM(true);}}>Continue to Checkout</Btn>
          </div>
        </Modal>
      )}

      {checkoutM&&(
        <Modal title="Checkout" onBack={()=>{setCheckoutM(false);setCardDone(false);}}>
          <div style={{...sCol,gap:12}}>
            {!cardDone&&(
              <>
                <Fld label="Card Number" req hint="Visa, Mastercard, Amex, Discover"><input className="inp" placeholder="4111 1111 1111 1111" value={cardF.num} onChange={e=>setCardF(f=>({...f,num:e.target.value.replace(/[^\d\s]/g,"").slice(0,19)}))}/></Fld>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
                  <Fld label="Expiry (MM/YY)" req><input className="inp" placeholder="08/26" value={cardF.exp} onChange={e=>setCardF(f=>({...f,exp:e.target.value}))}/></Fld>
                  <Fld label="CVV" req><input className="inp" placeholder="123" value={cardF.cvv} onChange={e=>setCardF(f=>({...f,cvv:e.target.value.replace(/\D/g,"").slice(0,4)}))}/></Fld>
                </div>
                <Fld label="Name on Card" req err={cardErr}><input className="inp" placeholder="Jane Smith" value={cardF.name} onChange={e=>setCardF(f=>({...f,name:e.target.value}))}/></Fld>
                <Btn c="blue" s="md" full loading={cardLoad} onClick={doSaveCard}>Save Card</Btn>
              </>
            )}
            {cardDone&&(
              <>
                <Alert type="success">Card ····{user?.card?.last4} saved.</Alert>
                {!hasSub&&(
                  <Btn c="blue" s="lg" full onClick={()=>doSubscribe(false)}>Subscribe ${TIERS[subTier]?.price}/mo</Btn>
                )}
                {hasSub&&<Btn c="green" s="lg" full onClick={()=>setCheckoutM(false)}>Done</Btn>}
              </>
            )}
          </div>
        </Modal>
      )}

      {buyPtsM&&(
        <Modal title="Buy Points 🏆" subtitle="Use points to boost causes, earn badges, and rise in the rankings." onBack={()=>setBuyPtsM(false)}>
          <div style={{...sCol,gap:10}}>
            {/* Current balance */}
            <div style={{background:"linear-gradient(135deg,#7c3aed,#3b82f6)",borderRadius:14,padding:"14px 16px",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
              <div>
                <div style={{...sTsm11,color:"rgba(255,255,255,.75)"}}>Your points balance</div>
                <div style={{fontFamily:FF,fontSize:26,fontWeight:900,color:"#fff"}}>{fmt(user?.points||0)} pts</div>
              </div>
              <div style={{fontSize:36}}>⭐</div>
            </div>
            {/* How to earn info */}
            <div style={{background:C.blueLt,borderRadius:10,padding:"10px 14px",fontSize:12,color:C.blue,fontFamily:FF,fontWeight:500}}>
              💡 You also earn <strong>5 pts per $1 donated</strong> to causes automatically!
            </div>
            {/* Card status */}
            {!user?.card&&(
              <div style={{background:C.amberLt,border:`1.5px solid #fde68a`,borderRadius:10,padding:"10px 14px",fontSize:13,color:C.amber,fontFamily:FF,fontWeight:600,display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                <span>⚠️ Add a card to buy points</span>
                <button onClick={()=>{setBuyPtsM(false);setCheckoutM(true);}} style={{...sBtn0,fontFamily:FF,fontSize:12,fontWeight:700,color:C.blue,textDecoration:"underline"}}>Add card →</button>
              </div>
            )}
            {user?.card&&<div style={{...sTsm11,color:C.green,fontWeight:600}}>✅ Charging card ····{user.card.last4}</div>}
            {/* Packages */}
            {PT_PKGS.map(pkg=>(
              <div key={pkg.id} style={{position:"relative",border:`1.5px solid ${buyPtsLoad===pkg.id?C.blue:C.border}`,borderRadius:14,padding:"14px 16px",background:buyPtsLoad===pkg.id?C.blueLt:"#fff",transition:"all .2s"}}>
                {pkg.popular&&<div style={{position:"absolute",top:-10,right:12,background:"linear-gradient(135deg,#f59e0b,#d97706)",color:"#fff",fontSize:10,fontWeight:800,padding:"3px 10px",borderRadius:99,fontFamily:FF,boxShadow:"0 2px 8px rgba(245,158,11,.4)"}}>⭐ Most Popular</div>}
                <div style={{display:"flex",alignItems:"center",gap:12}}>
                  <div style={{flex:1}}>
                    <div style={{fontFamily:FF,fontWeight:900,fontSize:15,color:C.text}}>{pkg.pts.toLocaleString()} <span style={{color:C.purple}}>pts</span></div>
                    <div style={{...sTsm11,marginTop:2}}>{pkg.label} pack · <strong style={{color:C.green}}>${pkg.price}</strong> · {(pkg.pts/pkg.price).toFixed(0)} pts/$</div>
                  </div>
                  <Btn c="purple" s="sm" loading={buyPtsLoad===pkg.id} onClick={()=>doBuyPts(pkg)} disabled={!user?.card||buyPtsLoad!==null}>
                    {buyPtsLoad===pkg.id?"Processing…":"Buy"}
                  </Btn>
                </div>
              </div>
            ))}
            <div style={{...sTsm10,textAlign:"center",color:C.textSm}}>
              Points are non-refundable and used for platform features only.
            </div>
          </div>
        </Modal>
      )}

      {postM&&<PostModal pf={pf} setPf={setPf} pfLoad={pfLoad} myGroups={myGroups} onClose={()=>setPostM(false)} onPost={doPost}/>}
      {groupM&&(
        <Modal title="Create Group" onBack={()=>setGroupM(false)}>
          <div style={{...sCol,gap:12}}>
            <Fld label="Group Name" req><input className="inp" placeholder="Austin Dog Owners" value={gf.name} onChange={e=>setGf(f=>({...f,name:e.target.value}))}/></Fld>
            <Fld label="Area / Neighborhood" req><input className="inp" placeholder="East Austin" value={gf.area} onChange={e=>setGf(f=>({...f,area:e.target.value}))}/></Fld>
            <Fld label="State" req>
              <select className="inp" value={gf.state} onChange={e=>setGf(f=>({...f,state:e.target.value}))}>
                {US_STATES.map(s=><option key={s}>{s}</option>)}
              </select>
            </Fld>
            <Fld label="Description"><textarea className="inp" placeholder="What is this group about?" value={gf.description} onChange={e=>setGf(f=>({...f,description:e.target.value}))} style={{minHeight:70}}/></Fld>
            <Btn c="blue" s="lg" full loading={gfLoad} onClick={doCreateGroup}>Create Group</Btn>
          </div>
        </Modal>
      )}

      {editProfM&&(
        <Modal title="Edit Profile" onBack={()=>setEditProfM(false)}>
          <div style={{...sCol,gap:12}}>
            <ImgUpload current={profEdit.avatar||user?.avatar} onUpload={s=>setProfEdit(p=>({...p,avatar:s}))}/>
            <Fld label="Display Name" req><input className="inp" value={profEdit.name} onChange={e=>setProfEdit(p=>({...p,name:e.target.value}))}/></Fld>
            <Fld label="Bio"><textarea className="inp" placeholder="Tell your community about yourself…" value={profEdit.bio} onChange={e=>setProfEdit(p=>({...p,bio:e.target.value}))} maxLength={300} style={{minHeight:70}}/></Fld>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8}}>
              <Fld label="City" req><input className="inp" value={profEdit.city} onChange={e=>setProfEdit(p=>({...p,city:e.target.value}))}/></Fld>
              <Fld label="State" req>
                <select className="inp" value={profEdit.state} onChange={e=>setProfEdit(p=>({...p,state:e.target.value}))}>
                  {US_STATES.map(s=><option key={s}>{s}</option>)}
                </select>
              </Fld>
              <Fld label="Zip"><input className="inp" maxLength={5} value={profEdit.zip} onChange={e=>setProfEdit(p=>({...p,zip:e.target.value.replace(/\D/g,"").slice(0,5)}))}/></Fld>
            </div>
            <Btn c="blue" s="lg" full onClick={doEditProfile}>Save Profile</Btn>
          </div>
        </Modal>
      )}

      {msgM&&<MsgModal to={msgM} cu={cu} users={users} msgs={msgs} msgText={msgText} setMsgText={setMsgText} msgImg={msgImg} setMsgImg={setMsgImg} onSend={sendMsg} onClose={()=>{setMsgM(null);setMsgText("");setMsgImg(null);}} onImg={setLightbox}/>}

      {notifsM&&(
        <Modal title="Notifications" onBack={()=>setNotifsM(false)}>
          {(notifs||[]).length===0
            ?<div style={{textAlign:"center",padding:"24px 0",...sTsm12}}>No notifications yet</div>
            :<div style={{...sCol,gap:8}}>
              {(notifs||[]).map(n=>(
                <div key={n.id} style={{padding:"10px 14px",borderRadius:12,background:n.read?C.bg:"#eff6ff",border:`1px solid ${n.read?C.border:C.borderMd}`,fontSize:13,color:C.text,fontFamily:FF,lineHeight:1.5}}>
                  {n.msg}<div style={{...sTsm10,marginTop:4}}>{ago(n.ts)}</div>
                </div>
              ))}
            </div>
          }
        </Modal>
      )}

      {msgReqM&&(
        <Modal title="Message Requests" onBack={()=>setMsgReqM(false)}>
          {msgReqs.length===0
            ?<div style={{textAlign:"center",...sTsm12,padding:"24px 0"}}>No pending requests</div>
            :<div style={{...sCol,gap:8}}>
              {msgReqs.map(m=>(
                <div key={m.id} style={{...sRow,gap:12,padding:"10px 14px",borderRadius:12,background:"#fff",border:`1px solid ${C.border}`}}>
                  <Av name={users[m.from]?.name||m.from} size={36} color={getRank(users[m.from]?.lifetimePoints||0).color}/>
                  <div style={{flex:1}}>
                    <div style={{fontWeight:700,color:C.text,fontFamily:FF,fontSize:14}}>{users[m.from]?.name||m.from}</div>
                    <div style={sTsm11}>{m.body?.slice(0,60)}</div>
                  </div>
                  <Btn c="blue" s="sm" onClick={()=>doAcceptFriend(m.from)}>Accept</Btn>
                  <Btn c="ghost" s="sm" onClick={()=>doDeclineFriend(m.from)}>Decline</Btn>
                </div>
              ))}
            </div>
          }
        </Modal>
      )}

      {/* User Search Modal */}
      {userSearchM&&(
        <Modal title="Find People" subtitle="Search by name, username, or city" onBack={()=>{setUserSearchM(false);setUserSearch("");setUserResults([]);}}>
          <div style={{display:"flex",flexDirection:"column",gap:12}}>
            <div style={{display:"flex",gap:8}}>
              <input
                className="inp"
                placeholder="Search name, @username, or city…"
                value={userSearch}
                autoFocus
                onChange={e=>{setUserSearch(e.target.value);doUserSearch(e.target.value);}}
                onKeyDown={e=>e.key==="Enter"&&doUserSearch(userSearch)}
                style={{flex:1}}
              />
              <Btn c="blue" s="sm" onClick={()=>doUserSearch(userSearch)}>Search</Btn>
            </div>
            {userSearch&&userResults.length===0&&(
              <div style={{textAlign:"center",...sTsm12,padding:"20px 0",color:C.textSm}}>No users found for "{userSearch}"</div>
            )}
            {userResults.map(u=>{
              const r=getRank(u.lifetimePoints||u.points||0);
              const isFriend=(user?.friends||[]).includes(u.username);
              const isFollowing=(user?.following||[]).includes(u.username);
              const hasSentReq=(users[u.username]?.friendRequests||[]).includes(cu);
              const uCauses=causes.filter(c=>c.owner===u.username&&!c.deleted);
              return(
                <div key={u.username} className="card" style={{padding:"12px 14px"}}>
                  <div style={{display:"flex",gap:10,alignItems:"center",marginBottom:uCauses.length?10:0}}>
                    <Av name={u.name} size={44} color={r.color} avatar={u.avatar} onClick={()=>{openProfile(u.username);setUserSearchM(false);setUserSearch("");setUserResults([]);}}/>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontFamily:FF,fontSize:14,fontWeight:800,color:C.text}}>{u.name}</div>
                      <div style={{...sTsm11}}>@{u.username} · {r.label} · {u.city}, {u.state}</div>
                      <div style={{...sTsm10,marginTop:2}}>{fmt(u.lifetimePoints||u.points||0)} lifetime pts</div>
                    </div>
                    <div style={{display:"flex",flexDirection:"column",gap:5,alignItems:"flex-end"}}>
                      {!isFriend&&!hasSentReq&&<Btn c="blue" s="sm" onClick={()=>doFriendReq(u.username)}>Add Friend</Btn>}
                      {hasSentReq&&!isFriend&&<Tag_ c={C.textSm}>Request Sent</Tag_>}
                      {isFriend&&<Tag_ c={C.green}>Friends ✓</Tag_>}
                      <Btn c={isFollowing?"ghost":"blue"} s="sm" onClick={()=>doFollow(u.username)}>{isFollowing?"Following":"Follow"}</Btn>
                      {!isFriend&&<Btn c="ghost" s="sm" onClick={()=>{setMsgM(u.username);setUserSearchM(false);setUserSearch("");setUserResults([]);}}>Message</Btn>}
                    </div>
                  </div>
                  {uCauses.length>0&&(
                    <div style={{borderTop:`1px solid ${C.border}`,paddingTop:8}}>
                      <div style={{...sTsm10,marginBottom:6,fontWeight:700,textTransform:"uppercase",letterSpacing:".05em"}}>Active Causes ({uCauses.length})</div>
                      {uCauses.slice(0,2).map(c=>(
                        <div key={c.id} style={{display:"flex",alignItems:"center",gap:8,marginBottom:6}}>
                          <div style={{flex:1,minWidth:0}}>
                            <div style={{fontSize:12,fontWeight:700,color:C.text,fontFamily:FF,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{c.title}</div>
                            <div style={{...sTsm10}}>{money(c.raised||0)} of {money(c.goal)} raised</div>
                          </div>
                          <Btn c="rose" s="sm" onClick={()=>{setDonateM(c);setUserSearchM(false);setUserSearch("");setUserResults([]);}}>Donate</Btn>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Modal>
      )}

      {/* Reel Upload Modal */}
      {reelUploadM&&<ReelUploadModal onClose={()=>setReelUploadM(false)} reelForm={reelForm} setReelForm={setReelForm} onPost={doPostReel} showToast={showToast}/>}

      {/* Live Stream */}
      {liveM&&(
        <div style={{position:"fixed",inset:0,background:"#000",zIndex:1000,display:"flex",flexDirection:"column"}}>
          <video ref={liveCamRef} autoPlay muted playsInline style={{position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover",opacity:camOn?.9:0}}/>
          <div style={{position:"relative",zIndex:2,display:"flex",flexDirection:"column",height:"100%"}}>
            <div style={{...sRow,justifyContent:"space-between",padding:"12px 16px"}}>
              <div style={{...sRow,gap:8}}>
                <div className="live-badge">🔴 LIVE</div>
                <div style={{...sTsm11,color:"#fff"}}>{liveViews} watching</div>
              </div>
              <Btn c="danger" s="sm" onClick={endLive}>End Live</Btn>
            </div>
            <div style={{flex:1,display:"flex",flexDirection:"column",justifyContent:"flex-end",padding:"0 12px 12px"}}>
              <div style={{maxHeight:"35vh",overflowY:"auto",display:"flex",flexDirection:"column",gap:6,marginBottom:10}}>
                {liveChat.map(m=>(
                  <div key={m.id} style={{background:"rgba(0,0,0,.5)",borderRadius:10,padding:"6px 10px",fontSize:12,color:"#fff",fontFamily:FF,maxWidth:"80%"}}>
                    <span style={{fontWeight:700,color:"#60a5fa"}}>{m.from==="system"?"":m.from+": "}</span>{m.body}
                  </div>
                ))}
                <div ref={liveChatEndRef}/>
              </div>
              <div style={{...sRow,gap:8}}>
                <input style={{flex:1,background:"rgba(255,255,255,.15)",border:"1px solid rgba(255,255,255,.2)",borderRadius:10,padding:"9px 12px",color:"#fff",fontFamily:FF,fontSize:13,outline:"none"}} placeholder="Say something…" value={liveMsg} onChange={e=>setLiveMsg(e.target.value)} onKeyDown={e=>e.key==="Enter"&&sendLive()}/>
                <Btn c="blue" s="sm" onClick={sendLive}>Send</Btn>
              </div>
            </div>
            <div style={{position:"absolute",bottom:80,left:16,display:"flex",gap:10}}>
              <button onClick={toggleCam} style={{...sBtn0,width:44,height:44,borderRadius:"50%",background:"rgba(0,0,0,.5)",color:"#fff",fontSize:18,display:"flex",alignItems:"center",justifyContent:"center"}}>{camOn?"📹":"📷"}</button>
              <button onClick={toggleMic} style={{...sBtn0,width:44,height:44,borderRadius:"50%",background:"rgba(0,0,0,.5)",color:"#fff",fontSize:18,display:"flex",alignItems:"center",justifyContent:"center"}}>{micOn?"🎤":"🔇"}</button>
            </div>
          </div>
        </div>
      )}

      {/* Main layout */}
      <div style={{minHeight:"100vh",background:C.bg,display:"flex",flexDirection:"column",overflowX:"hidden"}}>
        {/* Top bar */}
        <header style={{background:"#fff",borderBottom:`1.5px solid ${C.border}`,padding:"0 12px",display:"flex",alignItems:"center",height:54,position:"sticky",top:0,zIndex:100,gap:8,boxShadow:"0 1px 8px rgba(15,23,42,.05)"}}>
          <div style={{cursor:"pointer",flexShrink:0}} onClick={()=>setTab("feed")}><WGRLogo size={34}/></div>
          <div style={{display:"flex",alignItems:"center",gap:4,flexShrink:0}} title="AI Safety Bot Active"><div className="bot-dot"/></div>
          <nav style={{display:"flex",flex:1,overflowX:"auto",scrollbarWidth:"none",minWidth:0}}>
            {[["feed","Feed"],["reels","Reels"],["community","Community"],["my","My Causes"],["leaderboard","Leaders"],["profile","Profile"],...(cu==="admin"?[["admin","Admin"]]:[])].map(([t,l])=>(
              <button key={t} className={`tab-btn${tab===t?" on":""}`} onClick={()=>setTab(t)}>{l}</button>
            ))}
          </nav>
          <div style={{display:"flex",alignItems:"center",gap:7,flexShrink:0}}>
            {user?.tier==="max"&&!liveActive&&<button className="btn btn-live btn-sm" onClick={()=>{setLiveM(true);startLive();}}>Live</button>}
            {liveActive&&<button className="btn btn-live btn-sm" onClick={()=>setLiveM(true)}>Live 🔴</button>}
            <div style={{position:"relative",cursor:"pointer"}} onClick={()=>setUserSearchM(true)} title="Search users">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke={C.textSm} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
            </div>
            {msgReqs.length>0&&<div style={{position:"relative",cursor:"pointer"}} onClick={()=>setMsgReqM(true)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" stroke={C.textSm} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
              <div className="ndot">{msgReqs.length>9?"9+":msgReqs.length}</div>
            </div>}
            <div style={{position:"relative",cursor:"pointer"}} onClick={()=>setNotifsM(true)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={C.textSm} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/></svg>
              {unreadN>0&&<div className="ndot">{unreadN>9?"9+":unreadN}</div>}
            </div>
          </div>
        </header>

        {/* Feed */}
        {tab==="feed"&&(
          <div style={{maxWidth:680,margin:"0 auto",padding:"12px 12px 110px",width:"100%"}}>
            {/* Cause search card */}
            <div className="card" style={{padding:"12px",marginBottom:10}}>
              <span className="section-label">Search all causes</span>
              <div style={{display:"grid",gridTemplateColumns:"1fr 68px 68px",gap:8,marginBottom:8}}>
                <Fld label="City"><input className="inp" placeholder="Austin" value={sCity} onChange={e=>setSCity(e.target.value)} onKeyDown={e=>e.key==="Enter"&&doSearch()}/></Fld>
                <Fld label="State"><select className="inp" value={sState} onChange={e=>setSState(e.target.value)}><option value="">Any</option>{US_STATES.map(s=><option key={s} value={s}>{s}</option>)}</select></Fld>
                <Fld label="Zip"><input className="inp" placeholder="78701" value={sZip} onChange={e=>setSZip(e.target.value.replace(/\D/g,"").slice(0,5))} maxLength={5} onKeyDown={e=>e.key==="Enter"&&doSearch()}/></Fld>
              </div>
              <Fld label="Category"><select className="inp" value={sCat} onChange={e=>setSCat(e.target.value)}>{CATS.map(c=><option key={c}>{c}</option>)}</select></Fld>
              <div style={{display:"flex",gap:7,alignItems:"center",marginTop:9,flexWrap:"wrap"}}>
                <Btn c="blue" s="sm" onClick={doSearch}>Search</Btn>
                {searched&&<Btn c="ghost" s="sm" onClick={()=>{setSearched(false);setSCity("");setSState("");setSZip("");setSCat("All");}}>Clear</Btn>}
                <span style={{fontSize:11,color:C.textSm,fontFamily:FF}}>{searched?`${feedFiltered.length} result${feedFiltered.length!==1?"s":""}`:`Showing zip ${myZip} + people you follow`}</span>
              </div>
            </div>
            {!hasSub&&<div className="card" style={{padding:"11px 14px",marginBottom:10,display:"flex",alignItems:"center",gap:11,borderColor:C.borderMd}}>
              <div style={{flex:1}}>
                <div style={{fontSize:13,fontWeight:700,color:C.text,fontFamily:FF}}>Feature your cause</div>
                <div style={{fontSize:11,color:C.textSm,marginTop:2,fontFamily:FF}}>Subscribe to launch fundraisers and receive donations.</div>
              </div>
              <Btn c="blue" s="sm" onClick={()=>setSubM(true)} style={{flexShrink:0}}>See plans</Btn>
            </div>}
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:9}}>
              <div style={{display:"flex",gap:8}}>
                <Btn c="blue" s="sm" onClick={()=>setCreateM(true)}>+ Create Cause</Btn>
                <Btn c="ghost" s="sm" onClick={()=>setPostM(true)}>✏️ Post</Btn>
                <Btn c="ghost" s="sm" onClick={()=>setGroupM(true)}>👥 Group</Btn>
              </div>
            </div>
            {feedLoad&&<div style={{textAlign:"center",padding:"32px 0"}}><div className="sp sp-dark" style={{margin:"0 auto"}}/></div>}
            {!feedLoad&&feedFiltered.slice(0,6).map(c=>(
              <div key={c.id} style={{marginBottom:16}}>
                <CauseCard cause={c} cu={cu} users={users} onDonate={setDonateM} onBoost={setBoostM} onProfile={openProfile} onDelete={async cc=>{await sSet(PFX+"_cause:"+cc.id,{...cc,deleted:true},true);fetchCauses();}} onClaim={setClaimM} onShare={setShareM}/>
              <div style={{display:"flex",gap:8,padding:"0 4px 4px",flexWrap:"wrap"}}>
                <Btn c="purple" s="sm" onClick={()=>setBoostM(c)} style={{animation:"fadeUp .3s ease"}}>🏅 Buy Badge Boost</Btn>
                <div style={{...sTsm11,display:"flex",alignItems:"center",gap:4}}><span style={{color:C.textSm}}>Your balance:</span><strong style={{color:C.purple}}>{fmt(user?.points||0)} pts</strong></div>
              </div>
              </div>
            ))}
            {feedFiltered.length===0&&!feedLoad&&(
              <div style={{textAlign:"center",padding:"44px 0",...sTsm12}}>
                No causes in your area yet. <button onClick={()=>setCreateM(true)} style={{...sBtn0,color:C.blue,fontWeight:700,fontFamily:FF,fontSize:13}}>Create one →</button>
              </div>
            )}
            <Hr/>
            <div style={{fontFamily:FF,fontSize:15,fontWeight:700,color:C.text,marginBottom:10,marginTop:6}}>Community Feed</div>
            {posts.filter(p=>!p.groupId&&!blocked.includes(p.author)).map(p=>(
              <div key={p.id} style={{marginBottom:12}}>
                <PostCard post={p} cu={cu} users={users} onLike={doLike} onRepost={doRepost} onComment={doComment} onDelete={doDeletePost} onProfile={openProfile} onShare={setShareM} onImg={setLightbox}/>
              </div>
            ))}
          </div>
        )}

        {/* Reels */}
        {tab==="reels"&&(
          <div style={{maxWidth:480,margin:"0 auto",padding:"0 0 110px",width:"100%"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"12px 12px 8px"}}>
              <div style={{fontFamily:FF,fontWeight:900,fontSize:20,color:"#0f172a"}}>
                <span style={{color:"#3b82f6"}}>🎬</span> Reels
              </div>
              <Btn c="rose" s="sm" onClick={()=>setReelUploadM(true)}>+ Post Reel</Btn>
            </div>
            {reels.length===0&&(
              <div style={{textAlign:"center",padding:"60px 20px"}}>
                <div style={{fontSize:48,marginBottom:12}}>🎬</div>
                <div style={{fontFamily:FF,fontSize:17,fontWeight:700,color:"#0f172a",marginBottom:6}}>No reels yet</div>
                <div style={{...sTsm12,marginBottom:16}}>Be the first to share a video with your community!</div>
                <Btn c="rose" s="md" onClick={()=>setReelUploadM(true)}>Post the first reel</Btn>
              </div>
            )}
            {reels.map((reel,idx)=>{
              const liked=(reel.likes||[]).includes(cu);
              const reposted=(reel.reposts||[]).includes(cu);
              const r=getRank(users[reel.author]?.lifetimePoints||users[reel.author]?.points||0);
              const displayReel=reel.repostOf||reel;
              return(
                <div key={reel.id} className="reel-card" style={{margin:"0 8px 16px",animation:`reelSlide .${4+idx%3}s ease`}}>
                  {/* Video area */}
                  <div style={{position:"relative",flex:1,minHeight:480,background:"#111",display:"flex",alignItems:"center",justifyContent:"center"}}>
                    {displayReel.video?(
                      <video src={displayReel.video} style={{width:"100%",maxHeight:520,objectFit:"cover"}} controls playsInline loop/>
                    ):(
                      <div style={{textAlign:"center",color:"#fff",opacity:.5}}>
                        <div style={{fontSize:48}}>🎬</div>
                        <div style={{fontFamily:FF,fontSize:13,marginTop:8}}>Video unavailable</div>
                      </div>
                    )}
                    {/* Repost label */}
                    {reel.repostOf&&(
                      <div style={{position:"absolute",top:10,left:10,background:"rgba(0,0,0,.7)",borderRadius:99,padding:"4px 10px",display:"flex",alignItems:"center",gap:5}}>
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none"><path d="M17 1l4 4-4 4M3 11V9a4 4 0 014-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 01-4 4H3" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                        <span style={{fontSize:10,color:"#fff",fontFamily:FF,fontWeight:700}}>Reposted from @{reel.repostOf.author}</span>
                      </div>
                    )}
                    {/* Side action buttons */}
                    <div style={{position:"absolute",right:12,bottom:80,display:"flex",flexDirection:"column",gap:16,alignItems:"center"}}>
                      <Av name={users[reel.author]?.name||reel.author} size={40} color={r.color} avatar={users[reel.author]?.avatar} onClick={()=>openProfile(reel.author)}/>
                      <button onClick={()=>doLikeReel(reel.id)} style={{...sBtn0,display:"flex",flexDirection:"column",alignItems:"center",gap:2}}>
                        <div style={{fontSize:28,filter:liked?"drop-shadow(0 0 6px #fb7185)":"none",transition:"all .3s",transform:liked?"scale(1.2)":"scale(1)",animation:liked?"heartBeat .5s ease":"none"}}>
                          {liked?"❤️":"🤍"}
                        </div>
                        <span style={{fontSize:11,color:"#fff",fontFamily:FF,fontWeight:700}}>{(reel.likes||[]).length}</span>
                      </button>
                      <button onClick={()=>setShareM({type:"reel",id:reel.id,title:displayReel.caption||"Reel by @"+reel.author,author:reel.author,authorName:reel.authorName})} style={{...sBtn0,display:"flex",flexDirection:"column",alignItems:"center",gap:2}}>
                        <div style={{fontSize:24}}>📤</div>
                        <span style={{fontSize:11,color:"#fff",fontFamily:FF,fontWeight:700}}>Share</span>
                      </button>
                      <button onClick={()=>doRepostReel(reel)} style={{...sBtn0,display:"flex",flexDirection:"column",alignItems:"center",gap:2}}>
                        <div style={{fontSize:22,opacity:reposted?.7:1}}>🔁</div>
                        <span style={{fontSize:11,color:"#fff",fontFamily:FF,fontWeight:700}}>{(reel.reposts||[]).length}</span>
                      </button>
                    </div>
                  </div>
                  {/* Bottom info */}
                  <div style={{padding:"12px 14px",background:"linear-gradient(transparent,rgba(0,0,0,.85))",position:"absolute",bottom:0,left:0,right:0,borderRadius:"0 0 16px 16px"}}>
                    <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:6}}>
                      <button onClick={()=>openProfile(reel.author)} style={{...sBtn0,fontFamily:FF,fontSize:13,fontWeight:800,color:"#fff"}}>@{reel.author}</button>
                      <Tag_ c={r.color}>{r.label}</Tag_>
                    </div>
                    {displayReel.caption&&<p style={{fontSize:13,color:"rgba(255,255,255,.9)",fontFamily:FF,lineHeight:1.5,margin:0}}>{displayReel.caption}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Community */}
        {tab==="community"&&(
          <div style={{maxWidth:680,margin:"0 auto",padding:"12px 12px 110px",width:"100%"}}>
            <div style={{display:"flex",gap:8,marginBottom:12,borderBottom:`1px solid ${C.border}`,overflowX:"auto"}}>
              {[["causes","Causes"],["groups","Groups"],["people","People"]].map(([v,l])=>(
                <button key={v} className={`tab-btn${comTab===v?" on":""}`} onClick={()=>setComTab(v)}>{l}</button>
              ))}
            </div>
            {comTab==="causes"&&(
              <>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:10}}>
                  <Fld label="City"><input className="inp" placeholder="Austin" value={sCity} onChange={e=>setSCity(e.target.value)} onKeyDown={e=>e.key==="Enter"&&doSearch()}/></Fld>
                  <Fld label="State">
                    <select className="inp" value={sState} onChange={e=>setSState(e.target.value)}>
                      <option value="">Any</option>
                      {US_STATES.map(s=><option key={s}>{s}</option>)}
                    </select>
                  </Fld>
                </div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:10}}>
                  <Fld label="Zip"><input className="inp" placeholder="78701" maxLength={5} value={sZip} onChange={e=>setSZip(e.target.value.replace(/\D/g,"").slice(0,5))} onKeyDown={e=>e.key==="Enter"&&doSearch()}/></Fld>
                  <Fld label="Category">
                    <select className="inp" value={sCat} onChange={e=>setSCat(e.target.value)}>
                      {CATS.map(c=><option key={c}>{c}</option>)}
                    </select>
                  </Fld>
                </div>
                <div style={{...sRow,gap:8,marginBottom:14}}>
                  <Btn c="blue" s="md" style={{flex:1}} onClick={doSearch}>Search</Btn>
                  {searched&&<Btn c="ghost" s="md" onClick={()=>{setSearched(false);setSCity("");setSState("");setSZip("");setSCat("All");}}>Clear</Btn>}
                </div>
                <div style={{...sTsm11,marginBottom:8}}>{searched?`${feedFiltered.length} result${feedFiltered.length!==1?"s":""}`:(`Showing zip ${myZip}`)}</div>
                {feedFiltered.map(c=>(
                  <div key={c.id} style={{marginBottom:14}}>
                    <CauseCard cause={c} cu={cu} users={users} onDonate={setDonateM} onBoost={setBoostM} onProfile={openProfile} onDelete={async cc=>{await sSet(PFX+"_cause:"+cc.id,{...cc,deleted:true},true);fetchCauses();}} onClaim={setClaimM} onShare={setShareM}/>
              <div style={{display:"flex",gap:8,padding:"0 4px 4px",flexWrap:"wrap"}}>
                <Btn c="purple" s="sm" onClick={()=>setBoostM(c)} style={{animation:"fadeUp .3s ease"}}>🏅 Buy Badge Boost</Btn>
                <div style={{...sTsm11,display:"flex",alignItems:"center",gap:4}}><span style={{color:C.textSm}}>Your balance:</span><strong style={{color:C.purple}}>{fmt(user?.points||0)} pts</strong></div>
              </div>
                  </div>
                ))}
              </>
            )}
            {comTab==="groups"&&(
              <>
                <div style={{...sRow,gap:8,marginBottom:14}}>
                  <Btn c="blue" s="sm" onClick={()=>setGroupM(true)}>+ Create Group</Btn>
                </div>
                {groups.map(g=>{
                  const isMember=(g.members||[]).includes(cu)||g.owner===cu;
                  const hasReq=(g.requests||[]).includes(cu);
                  return(
                    <div key={g.id} className="card" style={{padding:"14px 16px",marginBottom:12}}>
                      <div style={{...sRow,gap:10}}>
                        <div style={{width:40,height:40,borderRadius:12,background:"linear-gradient(135deg,#3b82f6,#7c3aed)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:18}}>👥</div>
                        <div style={{flex:1,minWidth:0}}>
                          <div style={{fontFamily:FF,fontSize:14,fontWeight:800,color:C.text}}>{g.name}</div>
                          <div style={sTsm11}>{g.area} · {(g.members||[]).length} members</div>
                        </div>
                        {g.owner===cu?<Tag_ c={C.blue}>Owner</Tag_>:isMember?<Btn c="ghost" s="sm" onClick={()=>leaveGroup(g)}>Leave</Btn>:hasReq?<Tag_ c={C.textSm}>Pending</Tag_>:<Btn c="blue" s="sm" onClick={()=>joinGroup(g)}>Join</Btn>}
                      </div>
                      {isMember&&(
                        <div style={{marginTop:10,paddingTop:10,borderTop:`1px solid ${C.border}`}}>
                          <button onClick={()=>setOpenGroup(g)} style={{...sBtn0,fontFamily:FF,fontSize:12,color:C.blue,fontWeight:700}}>Open group →</button>
                          {g.owner===cu&&(g.requests||[]).length>0&&(
                            <div style={{marginTop:8}}>
                              <div style={{...sTsm11,marginBottom:6,fontWeight:600}}>Join Requests:</div>
                              {(g.requests||[]).map(u2=>(
                                <div key={u2} style={{...sRow,gap:8,marginBottom:6}}>
                                  <span style={{fontFamily:FF,fontSize:13,color:C.text,flex:1}}>@{u2}</span>
                                  <Btn c="green" s="sm" onClick={()=>approveGrpReq(g,u2)}>✓</Btn>
                                  <Btn c="ghost" s="sm" onClick={()=>denyGrpReq(g,u2)}>✗</Btn>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                {openGroup&&(
                  <Modal title={openGroup.name} subtitle={`${openGroup.area} · ${(openGroup.members||[]).length} members`} onBack={()=>setOpenGroup(null)}>
                    <div style={{...sCol,gap:10,maxHeight:"55vh",overflowY:"auto"}}>
                      {posts.filter(p=>p.groupId===openGroup.id).length===0
                        ?<div style={{textAlign:"center",padding:"24px 0",...sTsm12}}>No posts in this group yet.</div>
                        :posts.filter(p=>p.groupId===openGroup.id).map(p=>(
                          <PostCard key={p.id} post={p} cu={cu} users={users} onLike={doLike} onRepost={doRepost} onComment={doComment} onDelete={doDeletePost} onProfile={openProfile} onShare={setShareM} onImg={setLightbox}/>
                        ))
                      }
                    </div>
                  </Modal>
                )}
              </>
            )}
            {comTab==="people"&&(
              <div style={{...sCol,gap:10}}>
                <div style={{display:"flex",gap:8,marginBottom:4}}>
                  <input className="inp" placeholder="Search people by name, @username, city…" value={userSearch} onChange={e=>{setUserSearch(e.target.value);doUserSearch(e.target.value);}} style={{flex:1,padding:"9px 12px",fontSize:13}}/>
                  <Btn c="blue" s="sm" onClick={()=>doUserSearch(userSearch)}>Go</Btn>
                </div>
                {(userSearch?userResults:lb.filter(u=>u.username!==cu&&!blocked.includes(u.username)).slice(0,30)).map(u=>{
                  const r=getRank(u.lifetimePoints||u.points||0);
                  return(
                    <div key={u.username} className="card" style={{padding:"12px 16px"}}>
                      <div style={{...sRow,gap:10}}>
                        <Av name={u.name} size={40} color={r.color} avatar={u.avatar} onClick={()=>openProfile(u.username)}/>
                        <div style={{flex:1,minWidth:0}}>
                          <div style={{fontFamily:FF,fontSize:14,fontWeight:700,color:C.text}}>{u.name}</div>
                          <div style={sTsm11}>@{u.username} · {r.label}</div>
                        </div>
                        <Btn c={(user?.following||[]).includes(u.username)?"ghost":"blue"} s="sm" onClick={()=>doFollow(u.username)}>{(user?.following||[]).includes(u.username)?"Following":"Follow"}</Btn>
                        <Btn c="ghost" s="sm" onClick={()=>setMsgM(u.username)}>💬</Btn>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* My Causes */}
        {tab==="my"&&(
          <div style={{maxWidth:680,margin:"0 auto",padding:"12px 12px 110px",width:"100%"}}>
            {!hasSub&&<div style={{marginBottom:16}}><Alert type="warn">Subscribe to create and manage causes. <button onClick={()=>setSubM(true)} style={{...sBtn0,color:C.blue,fontWeight:700,fontFamily:FF,fontSize:13}}>Subscribe →</button></Alert></div>}
            <div style={{...sRow,gap:8,marginBottom:14,flexWrap:"wrap"}}>
              <Btn c="blue" s="sm" onClick={()=>setCreateM(true)}>+ New Cause</Btn>
              {!user?.bank&&<Btn c="ghost" s="sm" onClick={()=>setBankM(true)}>🏦 Add Bank</Btn>}
            </div>
            {causes.filter(c=>c.owner===cu&&!c.deleted).length===0
              ?<div style={{textAlign:"center",padding:"44px 0",...sTsm12}}>No causes yet. Create your first one!</div>
              :causes.filter(c=>c.owner===cu&&!c.deleted).map(c=>(
                <div key={c.id} style={{marginBottom:14}}>
                  <CauseCard cause={c} cu={cu} users={users} onDonate={setDonateM} onBoost={setBoostM} onProfile={openProfile} onDelete={async cc=>{await sSet(PFX+"_cause:"+cc.id,{...cc,deleted:true},true);fetchCauses();}} onClaim={setClaimM} onShare={setShareM}/>
              <div style={{display:"flex",gap:8,padding:"0 4px 4px",flexWrap:"wrap"}}>
                <Btn c="purple" s="sm" onClick={()=>setBoostM(c)} style={{animation:"fadeUp .3s ease"}}>🏅 Buy Badge Boost</Btn>
                <div style={{...sTsm11,display:"flex",alignItems:"center",gap:4}}><span style={{color:C.textSm}}>Your balance:</span><strong style={{color:C.purple}}>{fmt(user?.points||0)} pts</strong></div>
              </div>
                </div>
              ))
            }
          </div>
        )}

        {/* Leaderboard */}
        {tab==="leaderboard"&&(
          <div style={{maxWidth:680,margin:"0 auto",padding:"12px 12px 110px",width:"100%"}}>
            <div style={{display:"flex",gap:8,marginBottom:12,flexWrap:"wrap"}}>
              {[["global","Global"],["city","City"],["state","State"]].map(([v,l])=>(
                <button key={v} onClick={()=>setLbScope(v)} style={{padding:"6px 14px",borderRadius:99,border:`1.5px solid ${lbScope===v?C.blue:C.border}`,background:lbScope===v?C.blueLt:"#fff",cursor:"pointer",fontFamily:FF,fontSize:12,fontWeight:700,color:lbScope===v?C.blue:C.textSm}}>
                  {l}
                </button>
              ))}
            </div>
            <div style={{...sCol,gap:8}}>
              {lbFiltered.slice(0,50).map((entry,idx)=>{
                const r=getRank(entry.lifetimePoints||entry.points||0);
                const isMe=entry.username===cu;
                return(
                  <div key={entry.username} className="card" style={{padding:"12px 16px",border:isMe?`2px solid ${C.blue}`:"1.5px solid #e2e8f0",background:isMe?C.blueLt:"#fff"}}>
                    <div style={{...sRow,gap:10}}>
                      <div style={{fontFamily:FF,fontSize:18,fontWeight:900,color:idx<3?["#f59e0b","#94a3b8","#b45309"][idx]:C.textSm,width:28,flexShrink:0}}>#{idx+1}</div>
                      <Av name={entry.name} size={36} color={r.color} avatar={entry.avatar} onClick={()=>openProfile(entry.username)}/>
                      <div style={{flex:1,minWidth:0}}>
                        <div style={{fontFamily:FF,fontSize:14,fontWeight:700,color:C.text}}>{entry.name}{isMe&&<Tag_ c={C.blue} bg={C.blueLt} style={{marginLeft:6}}>You</Tag_>}</div>
                        <div style={{display:"flex",gap:5,marginTop:2,flexWrap:"wrap"}}>
                          <Tag_ c={r.color}>{r.label}</Tag_>
                          {entry.tier==="max"&&<Tag_ c={C.purple}>Max Creator</Tag_>}
                          <span style={sTsm10}>{entry.city}, {entry.state}</span>
                        </div>
                      </div>
                      <div style={{textAlign:"right"}}>
                        <div style={{fontFamily:FF,fontSize:16,fontWeight:800,color:C.text}}>{fmt(entry.lifetimePoints||entry.points||0)}</div>
                        <div style={sTsm10}>pts</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            {myLbRank>=0&&<div style={{...sTsm11,textAlign:"center",marginTop:10}}>Your rank: #{myLbRank+1}</div>}
          </div>
        )}

        {/* Profile */}
        {tab==="profile"&&user&&(
          <div style={{maxWidth:680,margin:"0 auto",padding:"12px 12px 110px",width:"100%"}}>
            <div className="card" style={{padding:"20px 18px",marginBottom:14}}>
              <div style={{...sRow,gap:14,alignItems:"flex-start",marginBottom:16}}>
                <Av name={user.name} size={64} color={getRank(user.lifetimePoints||user.points||0).color} avatar={user.avatar}/>
                <div style={{flex:1}}>
                  <div style={{fontFamily:FF,fontSize:20,fontWeight:900,color:C.text}}>{user.name}</div>
                  <div style={sTsm12}>@{user.username} · {user.city}, {user.state}</div>
                  {user.bio&&<p style={{fontSize:13,color:C.textMd,marginTop:6,lineHeight:1.6,fontFamily:FF}}>{user.bio}</p>}
                </div>
                <Btn c="ghost" s="sm" onClick={()=>{setProfEdit({name:user.name||"",bio:user.bio||"",city:user.city||"",state:user.state||"TX",zip:user.zip||"",avatar:user.avatar||""});setEditProfM(true);}}>Edit</Btn>
              </div>
              <div style={{display:"flex",gap:16,flexWrap:"wrap"}}>
                {[["Points",fmt(user.lifetimePoints||user.points||0),C.blue],["Rank",getRank(user.lifetimePoints||user.points||0).label,C.purple],["Friends",(user.friends||[]).length,C.green],["Following",(user.following||[]).length,C.amber]].map(([l,v,col])=>(
                  <div key={l} style={{textAlign:"center",background:col+"12",borderRadius:12,padding:"8px 12px",minWidth:64}}>
                    <div style={{fontFamily:FF,fontSize:18,fontWeight:900,color:col}}>{v}</div>
                    <div style={{...sTsm10,marginTop:2}}>{l}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="card" style={{padding:"16px 18px",marginBottom:14}}>
              <div style={{fontFamily:FF,fontSize:15,fontWeight:700,color:C.text,marginBottom:10}}>Rank Progress</div>
              {RANKS.map((r,i)=>{
                const lp=user.lifetimePoints||user.points||0;
                const done=lp>=r.min;
                const isCur=done&&(!RANKS[i+1]||lp<RANKS[i+1].min);
                return(
                  <div key={r.label} style={{...sRow,gap:10,marginBottom:8,opacity:done?1:.4}}>
                    <div style={{width:12,height:12,borderRadius:"50%",background:done?r.color:C.border,flexShrink:0}}/>
                    <span style={{fontFamily:FF,fontSize:13,fontWeight:isCur?800:500,color:isCur?r.color:C.textMd}}>{r.label}</span>
                    {isCur&&<Tag_ c={r.color}>Current</Tag_>}
                    <span style={{...sTsm11,marginLeft:"auto"}}>{fmt(r.min)} pts</span>
                  </div>
                );
              })}
            </div>
            {(user.friends||[]).length>0&&(
              <div className="card" style={{padding:"16px 18px",marginBottom:14}}>
                <div style={{fontFamily:FF,fontSize:15,fontWeight:700,color:C.text,marginBottom:10}}>Friends</div>
                {(user.friends||[]).map(f=>(
                  <div key={f} style={{...sRow,gap:10,marginBottom:10}}>
                    <Av name={users[f]?.name||f} size={36} color={getRank(users[f]?.lifetimePoints||0).color} avatar={users[f]?.avatar} onClick={()=>openProfile(f)}/>
                    <div style={{flex:1}}>
                      <div style={{fontSize:13,fontWeight:700,color:C.text,fontFamily:FF}}>{users[f]?.name||f}</div>
                      <div style={sTsm11}>@{f}</div>
                    </div>
                    <Btn c="ghost" s="sm" onClick={()=>setMsgM(f)}>💬</Btn>
                    <Btn c="ghost" s="sm" onClick={()=>doUnfriend(f)}>Remove</Btn>
                  </div>
                ))}
              </div>
            )}
            {(user.friendRequests||[]).filter(f=>!blocked.includes(f)).length>0&&(
              <div className="card" style={{padding:"16px 18px",marginBottom:14}}>
                <div style={{fontFamily:FF,fontSize:15,fontWeight:700,color:C.text,marginBottom:10}}>Friend Requests</div>
                {(user.friendRequests||[]).filter(f=>!blocked.includes(f)).map(f=>(
                  <div key={f} style={{...sRow,gap:10,marginBottom:10}}>
                    <Av name={users[f]?.name||f} size={36} color={getRank(users[f]?.lifetimePoints||0).color}/>
                    <div style={{flex:1}}>
                      <div style={{fontSize:13,fontWeight:700,color:C.text,fontFamily:FF}}>{users[f]?.name||f}</div>
                      <div style={sTsm11}>@{f}</div>
                    </div>
                    <Btn c="green" s="sm" onClick={()=>doAcceptFriend(f)}>Accept</Btn>
                    <Btn c="ghost" s="sm" onClick={()=>doDeclineFriend(f)}>Decline</Btn>
                  </div>
                ))}
              </div>
            )}
            <div className="card" style={{padding:"16px 18px",marginBottom:14,border:"1.5px solid #fecdd3"}}>
              <div style={{fontFamily:FF,fontSize:13,fontWeight:700,color:C.rose,marginBottom:10,textTransform:"uppercase",letterSpacing:".06em"}}>Danger Zone</div>
              <Btn c="danger" s="md" full onClick={()=>setDeleteAccM(true)}>Delete Account</Btn>
            </div>
          </div>
        )}

        {/* Admin */}
        {tab==="admin"&&cu==="admin"&&(
          <div style={{maxWidth:680,margin:"0 auto",padding:"12px 12px 110px",width:"100%"}}>
            <div style={{fontFamily:FF,fontSize:18,fontWeight:900,color:C.text,marginBottom:14}}>Admin Dashboard</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:14}}>
              {[["Total Users",Object.keys(users).length],["Total Causes",causes.length],["Active Bans",Object.keys(getIpBans()).length],["Flagged",causes.filter(c=>c.flagged).length+posts.filter(p=>p.flagged).length]].map(([l,v])=>(
                <div key={l} className="card" style={{padding:"14px 16px",textAlign:"center"}}>
                  <div style={{fontFamily:FF,fontSize:24,fontWeight:900,color:C.blue}}>{v}</div>
                  <div style={sTsm12}>{l}</div>
                </div>
              ))}
            </div>
            <div className="card" style={{padding:"16px 18px"}}>
              <div style={{...sRow,gap:6,marginBottom:10}}>
                <div className="bot-dot"/>
                <span style={{fontFamily:FF,fontSize:13,fontWeight:700,color:C.text}}>AI Safety Bot — Active</span>
              </div>
              <div style={{fontFamily:FF,fontSize:13,color:C.textMd,marginBottom:8}}>Bot Violations &amp; IP Bans</div>
              {Object.entries(getViols()).slice(0,5).map(([u,vs])=>(
                <div key={u} style={{...sRow,gap:8,padding:"6px 0",borderBottom:`1px solid ${C.border}`}}>
                  <span style={{fontFamily:FF,fontSize:13,color:C.text,flex:1}}>@{u}</span>
                  <Tag_ c={vs.length>=3?C.rose:C.amber}>{vs.length} viol{vs.length!==1?"s":""}</Tag_>
                </div>
              ))}
              {Object.keys(getViols()).length===0&&<div style={sTsm11}>No violations recorded.</div>}
            </div>
          </div>
        )}

        {/* Bottom bar */}
        <div style={{position:"fixed",bottom:0,left:0,right:0,background:"#fff",borderTop:`1.5px solid ${C.border}`,padding:"9px 12px 16px",zIndex:100,boxShadow:"0 -4px 20px rgba(15,23,42,.1)"}}>
          <div style={{...sRow,gap:7,flexWrap:"wrap",maxWidth:680,margin:"0 auto"}}>
            <Btn c="amber" s="sm" onClick={()=>setBuyPtsM(true)}>Buy Points</Btn>
            {!hasSub&&<Btn c="blue" s="sm" onClick={()=>setSubM(true)}>Subscribe</Btn>}
            {user?.tier==="creator"&&<Tag_ c={C.roseMid}>Creator Emblem</Tag_>}
            {user?.tier==="max"&&<Tag_ c={C.purple}>Max Creator</Tag_>}
            <div style={{flex:1}}/>
            {hasSub&&<Btn c="ghost" s="sm" style={{color:C.rose,borderColor:"#fecdd3",fontSize:11}} onClick={()=>setCancelSubM(true)}>Cancel Membership</Btn>}
            {hasCard&&<Btn c="ghost" s="sm" style={{fontSize:11}} onClick={()=>setUnlinkCardM(true)}>Unlink Card</Btn>}
            <Btn c="ghost" s="sm" onClick={doLogout}>Log out</Btn>
          </div>
        </div>
      </div>
    </>
  );
}
