'use strict';
const CONFIG=Object.freeze({URL:'https://bozbqapqikcsoumhxljg.supabase.co',KEY:'sb_publishable_lDERj21pBmGQw5XPIublAQ_M-_a0uEJ',ID:'ftomon-mahjong7',POLL:10000});
const SEATS=['E','S','W','N'], LABEL={E:'東',S:'南',W:'西',N:'北'}, COL={E:'east_score',S:'south_score',W:'west_score',N:'north_score'}, ROUNDS=[1,2,3,4,5,6], TABLES=[1,2,3,4,5];
const $=id=>document.getElementById(id), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tableName=t=>String.fromCharCode(64+t)+'卓';
const fmt=v=>v==null?'—':`${v>0?'+':''}${Number(v).toFixed(1)}`;
const cls=v=>v>0?'positive':v<0?'negative':'';
const scoreHtml=v=>`<span class="score-value ${cls(v)}">${fmt(v)}</span>`;
const tenths=v=>Math.round(Number(v)*10);
const validScore=v=>v!==null&&v!==''&&Number.isFinite(Number(v))&&Math.abs(Number(v))<=999999.9&&Math.abs(Number(v)*10-tenths(v))<1e-6;
const goodScore=s=>SEATS.every(k=>validScore(s[COL[k]]))&&SEATS.reduce((a,k)=>a+tenths(s[COL[k]]),0)===0;
function makeClient(admin=false){if(!window.supabase)throw Error('接続ライブラリを読み込めません。再読み込みしてください。');return window.supabase.createClient(CONFIG.URL,CONFIG.KEY,{auth:{persistSession:admin,autoRefreshToken:admin,detectSessionInUrl:false,storageKey:'ftomon-mahjong7-admin'}})}
async function fetchData(sb){
 const q=(t,c)=>sb.from(t).select(c).eq('tournament_id',CONFIG.ID);
 const res=await Promise.all([q('participants','player_code,display_name,slot_no').order('slot_no'),q('rounds','round_no,published,started').order('round_no'),q('matchups','round_no,table_no,seat,player_code'),q('table_scores','round_no,table_no,east_score,south_score,west_score,north_score,score_total,updated_at')]);
 for(const r of res)if(r.error)throw r.error;
 const [players,rounds,matches,scores]=res.map(r=>r.data);
 const d={players,rounds,matches,scores}; validateData(d);return d;
}
function validateData(d){
 if(d.players.length!==20||new Set(d.players.map(p=>p.player_code)).size!==20||d.rounds.length!==6||new Set(d.rounds.map(r=>r.round_no)).size!==6)throw Error('大会データの件数が不正です');
 for(const r of ROUNDS){const rows=d.matches.filter(m=>m.round_no===r), round=d.rounds.find(x=>x.round_no===r);if(!round|| (round.published?(rows.length!==20||new Set(rows.map(m=>m.player_code)).size!==20||TABLES.some(t=>SEATS.some(s=>rows.filter(m=>m.table_no===t&&m.seat===s).length!==1))):rows.length!==0))throw Error('組み合わせ更新中です。再取得してください');}
 if(d.matches.some(m=>!d.players.some(p=>p.player_code===m.player_code))||new Set(d.scores.map(s=>`${s.round_no}-${s.table_no}`)).size!==d.scores.length||d.scores.some(s=>!goodScore(s)||Number(s.score_total)!==0||!d.matches.some(m=>m.round_no===s.round_no&&m.table_no===s.table_no)))throw Error('得点の整合性を確認できません');
}
const player=(d,c)=>d.players.find(p=>p.player_code===c)?.display_name??'未登録';
const match=(d,r,t)=>SEATS.map(seat=>d.matches.find(m=>m.round_no===r&&m.table_no===t&&m.seat===seat)).filter(Boolean);
const score=(d,r,t)=>d.scores.find(s=>s.round_no===r&&s.table_no===t);
const count=(d,r)=>d.scores.filter(s=>s.round_no===r&&goodScore(s)).length;
function status(d,r){const n=count(d,r),complete=ROUNDS.filter(x=>x<=r).every(x=>count(d,x)===5);return {n,label:n===0?'未開始':complete?(r===6?'最終確定':'確定'):'暫定',complete}}
function playerScore(d,c,r){const m=d.matches.find(x=>x.round_no===r&&x.player_code===c);const s=m&&score(d,r,m.table_no);return s?Number(s[COL[m.seat]]):null}
function ranking(d,r){const a=d.players.map(p=>{const values=ROUNDS.slice(0,r).map(x=>playerScore(d,p.player_code,x));return {p,values,total:values.reduce((sum,v)=>sum+(v==null?0:tenths(v)),0)/10}}).sort((a,b)=>b.total-a.total||a.p.slot_no-b.p.slot_no);let rank=0;return a.map((x,i)=>({...x,rank:rank=i&&x.total===a[i-1].total?rank:i+1}));}
function tableCard(d,r,t,action=''){const m=match(d,r,t),s=score(d,r,t);return `<article class="table-card"><div class="table-card-head"><h3>${tableName(t)}</h3><span class="table-score-state ${s?'status-ok':''}">${s?'入力済み':'未入力'}</span></div>${m.map(x=>`<div class="seat-row"><span class="seat-mark">${LABEL[x.seat]}</span><span class="player-name">${esc(player(d,x.player_code))}</span>${scoreHtml(s?Number(s[COL[x.seat]]):null)}</div>`).join('')}${action}</article>`;}
function nowText(){return new Date().toLocaleTimeString('ja-JP',{hour12:false})}
function drawMatches(draw){const order=draw.seat_mode==='north-first'?[3,2,1,0]:[0,1,2,3];return TABLES.map(t=>order.map((n,i)=>({seat:SEATS[i],code:draw.ranked_players[(t-1)*4+n],rank:(t-1)*4+n+1})));}

// 年代は第1回戦の固定卓を所属グループとする。氏名変更後も参加者IDで集計。
const AGE_LABELS=['70・80代','60代','50代','40代','20・30代'];
function ageRanking(d,r){
 const groups=TABLES.map(t=>{const codes=match(d,1,t).map(m=>m.player_code);const total=codes.reduce((a,c)=>a+ROUNDS.slice(0,r).reduce((sum,x)=>{const v=playerScore(d,c,x);return sum+(v===null?0:tenths(v))},0),0)/10;return {t,label:AGE_LABELS[t-1],codes,total};}).sort((a,b)=>b.total-a.total||a.t-b.t);
 let rank=0;return groups.map((g,i)=>({...g,rank:rank=i&&g.total===groups[i-1].total?rank:i+1}));
}
