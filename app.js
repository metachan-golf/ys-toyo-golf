'use strict';
const $=id=>document.getElementById(id), db=supabase.createClient(GOLF_CONFIG.url,GOLF_CONFIG.key);
let me=null,members=[],rounds=[],answers=[],busy=false,lastLoaded=null;
const statuses=['仮予約','開催確定','中止'];
function storedStatus(s){return ({'参加募集中':'仮予約','開催':'開催確定','終了':'開催終了'})[s]||s;}
function effectiveStatus(r,day=today()){return r.play_date<day||storedStatus(r.status)==='開催終了'?'終了':statusLabel(storedStatus(r.status));}
function msg(s,error=false){$('message').textContent=s;$('message').className=error?'error':'';}
function check(r){if(r.error)throw r.error;return r.data;}
function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function button(text,fn,cls='secondary'){const b=node('button',text,cls);b.type='button';b.onclick=()=>run(fn);return b;}
async function run(fn){if(busy)return;busy=true;try{await fn();}catch(e){msg(e.message||String(e),true);}finally{busy=false;}}
function today(){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());}
function dateLabel(d){return new Date(d+'T12:00:00+09:00').toLocaleDateString('ja-JP',{timeZone:'Asia/Tokyo',month:'long',day:'numeric',weekday:'short'});}
function time(t){return t?t.slice(0,5):'';}
function answerFor(r,m){return answers.find(a=>a.round_id===r.id&&a.member_id===m.id);}
const ysNames=['前田','黒岩','黒坂','長島','中山','竹原','晝間','皆川','森川','高野','木之下','神戸','鈴木優樹','大橋'];
function extraYs(r){return r.ys_players||[];}
function extraGuests(r){return r.named_guests||[];}
function guestName(g){return g.name+'（'+(members.find(m=>m.id===g.owner)?.name||'紹介者不明')+'）';}
function count(r){return answers.filter(a=>a.round_id===r.id&&a.answer==='○').reduce((n,a)=>n+1+Number(a.guests||0),0)+extraYs(r).length+extraGuests(r).length;}
function extraSummary(r){return [extraYs(r).length?'ワイズ月例メンバー：'+extraYs(r).join('、'):'',extraGuests(r).length?'ゲスト：'+extraGuests(r).map(guestName).join('、'):''].filter(Boolean).join(' / ');}
function participantEditor(r,card){
 if(!Array.isArray(r.ys_players)||!Array.isArray(r.named_guests))throw Error('Supabaseの09_round_participants.sqlを先に実行してください。');
 const mine=answerFor(r,me), panel=node('div',undefined,'participant-editor');let selected=mine?.answer||'';
 const localError=node('p','','error');const choices=node('div',undefined,'answer participant-choices');
 for(const [v,t] of [['○','○ 参加'],['△','△ 調整'],['×','× 不参加'],['','未回答']]){const b=node('button',t,'secondary'+(v===selected?' selected':''));b.type='button';b.onclick=()=>{selected=v;for(const x of choices.children)x.classList.toggle('selected',x===b);};choices.append(b);}
 panel.append(node('strong','本人の参加回答'),choices);
 const yroot=node('div'),groot=node('div');let ys=[...extraYs(r)], gs=extraGuests(r).map(g=>({...g}));while(ys.length<2)ys.push('');while(gs.length<2)gs.push({owner:'',name:''});
 function paintYs(){yroot.replaceChildren();ys.forEach((v,i)=>{const row=node('div',undefined,'participant-row'),sel=node('select');sel.setAttribute('aria-label','ワイズ月例メンバー '+(i+1));sel.append(new Option('メンバーを選択',''),...ysNames.filter(n=>n===v||!ys.includes(n)).map(n=>new Option(n,n)));sel.value=v;sel.onchange=()=>{ys[i]=sel.value;paintYs();};const del=node('button','×','secondary');del.type='button';del.setAttribute('aria-label','ワイズ月例メンバー削除');del.onclick=()=>{ys.splice(i,1);while(ys.length<2)ys.push('');paintYs();};row.append(sel,del);yroot.append(row);});const add=node('button','＋ メンバー追加','secondary');add.type='button';add.disabled=ys.length>=ysNames.length;add.onclick=()=>{ys.push('');paintYs();};yroot.append(add);}
 function paintGuests(){groot.replaceChildren();gs.forEach((g,i)=>{const row=node('div',undefined,'participant-row guest-row'),sel=node('select'),inp=node('input');sel.setAttribute('aria-label','紹介者 '+(i+1));sel.append(new Option('紹介者',''),...sortedMembers().map(m=>new Option(m.name,m.id)));sel.value=g.owner;sel.onchange=()=>{g.owner=sel.value;};inp.placeholder='ゲスト氏名';inp.setAttribute('aria-label','ゲスト氏名 '+(i+1));inp.maxLength=80;inp.value=g.name;inp.oninput=()=>{g.name=inp.value;};const del=node('button','×','secondary');del.type='button';del.setAttribute('aria-label','ゲスト削除');del.onclick=()=>{gs.splice(i,1);while(gs.length<2)gs.push({owner:'',name:''});paintGuests();};row.append(sel,inp,del);groot.append(row);});if(gs.length<4){const add=node('button','＋ ゲスト追加','secondary');add.type='button';add.onclick=()=>{gs.push({owner:'',name:''});paintGuests();};groot.append(add);}}
 paintYs();paintGuests();panel.append(node('strong','ワイズ月例メンバー'),yroot,node('strong','ゲスト（最大4名）'),groot);
 const legacy=node('input');legacy.type='number';legacy.min='0';legacy.max=String(mine?.guests||0);legacy.value=String(mine?.guests||0);if(mine?.guests){const l=node('label','旧ゲスト人数（氏名登録へ移した分を減らす）');l.append(legacy);panel.append(l);}
 const comment=node('input');comment.placeholder='コメント（任意）';comment.maxLength=200;comment.value=mine?.comment||'';panel.append(comment,localError);
 const actions=node('div',undefined,'participant-row');actions.append(button('保存する',async()=>{try{localError.textContent='';if(gs.some(g=>Boolean(g.owner)!==Boolean(g.name.trim())))throw Error('ゲストの紹介者と氏名を入力してください。');const named=gs.filter(g=>g.owner&&g.name.trim()).map(g=>({owner:g.owner,name:g.name.trim()}));check(await db.rpc('save_round_participants',{p_round:r.id,p_answer:selected||null,p_comment:comment.value,p_legacy:selected==='○'?Number(legacy.value):0,p_ys:ys.filter(Boolean),p_guests:named,p_old_ys:extraYs(r),p_old_guests:extraGuests(r),p_old_updated:mine?.updated_at||null}));await load();msg('参加者を保存しました。');document.getElementById('round-'+r.id)?.scrollIntoView({block:'nearest'});}catch(e){localError.textContent=e.message||String(e);}},'primary'),button('閉じる',async()=>panel.remove()));panel.append(actions);card.append(panel);
}

function upcoming(){const day=today();return rounds.filter(r=>effectiveStatus(r,day)!=='終了');}
// Published Japanese public holidays (including substitute/citizens' holidays), 2026–2027.
const companionHolidays=new Set(['2026-01-01','2026-01-12','2026-02-11','2026-02-23','2026-03-20','2026-04-29','2026-05-03','2026-05-04','2026-05-05','2026-05-06','2026-07-20','2026-08-11','2026-09-21','2026-09-22','2026-09-23','2026-10-12','2026-11-03','2026-11-23','2027-01-01','2027-01-11','2027-02-11','2027-02-23','2027-03-21','2027-03-22','2027-04-29','2027-05-03','2027-05-04','2027-05-05','2027-07-19','2027-08-11','2027-09-20','2027-09-23','2027-10-11','2027-11-03','2027-11-23']);
function companionFee(date){const d=new Date(date+'T00:00:00Z');const y=d.getUTCFullYear(),m=d.getUTCMonth()+1,w=d.getUTCDay();const low=m<=2||(m>=7&&m<=9);const weekday=low?6400:7520,holiday=low?10570:14220;if(w===0||w===6||companionHolidays.has(date))return {amount:holiday,label:'土日祝'};if(y!==2026&&y!==2027)return {amount:null,weekday,holiday,label:'祝日未確認'};return {amount:weekday,label:'平日'};}
function companionFeeText(r){if(isMonthly(r)||r.status==='中止')return '';const f=companionFee(r.play_date),yen=n=>n.toLocaleString('ja-JP')+'円';return 'メンバー同伴料金（昼食付）：'+(f.amount===null?'平日 '+yen(f.weekday)+'／土日祝 '+yen(f.holiday)+'（祝日要確認）':yen(f.amount)+'／人（'+f.label+'）');}
function isMonthly(r){return /^MONTHLY-\d{4}-\d{2}$/.test(r.id);}
function roundLabel(r){return isMonthly(r)?'トーヨー月例 '+time(r.time1)+'（予定）':r.course+' '+time(r.time1)+(r.time2?' / '+time(r.time2):'');}
function bookerName(r){if(isMonthly(r))return '対象外';return members.find(m=>m.id===r.booker_id)?.name||'未設定';}
function daysBefore(r,n){const d=new Date(r.play_date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-n);return d.toISOString().slice(0,10);}
function cancelDate(r){return daysBefore(r,1);}
function responseDate(r){return isMonthly(r)?(r.deadline||r.play_date):cancelDate(r);}
function statusLabel(status){return status==='開催確定'?'開催':status==='開催終了'?'終了':status==='参加募集中'?'仮予約':status;}
function needsCancelCheck(r){return !isMonthly(r)&&['仮予約','参加募集中','中止'].includes(r.status);}
function warningText(r){if(!needsCancelCheck(r))return '';const d=cancelDate(r);return (today()>d?'期限経過：':today()===d?'本日が最終確定期限：':'最終確定期限：')+d+'（予約者がゴルフ場で人数・組数・取消を確認）';}
function planningPanel(r){if(isMonthly(r)||r.status==='中止')return null;const box=node('div',undefined,'planning-panel');const n=count(r),min=r.time2?6:3,short=Math.max(0,min-n),maybe=answers.filter(a=>a.round_id===r.id&&a.answer==='△').length;box.append(node('strong','確定参加 '+n+'名 ／ 調整中 '+maybe+'名'),node('p',(r.time2?'2組の目安：6名':'1組の目安：3名')+(short?' ／ あと'+short+'名':' ／ 人数目安達成'),short?'planning-short':'yes'),node('p','参加回答期限：'+responseDate(r)+' ／ 最終確定：'+cancelDate(r)));if(storedStatus(r.status)==='仮予約'&&today()>=responseDate(r)){box.append(node('strong',today()>=cancelDate(r)?'最終判断が必要です':n>=min?'開催判断が必要です':n===5&&r.time2?'追加募集・ゴルフ場へ相談':'組数・開催可否を判断してください','planning-short'));}return box;}

// Calendar links are generated locally; no automatic synchronization.
function calIndividualEligible(r){return storedStatus(r.status)==='開催確定'&&r.play_date>=today();}
function calEligible(r){return calIndividualEligible(r)&&answerFor(r,me)?.answer==='○';}
function calEntry(r){const start=new Date(r.play_date+'T'+time(r.time1)+':00+09:00');const end=new Date(start.getTime()+390*60000);const stamp=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');return {start:stamp(start),end:stamp(end),title:isMonthly(r)?'トーヨー月例':'トーヨーCC ラウンド',description:roundLabel(r)+'\nhttps://metachan.jp/ys-toyo-golf/'};}
function icsEscape(v){return String(v).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');}
function icsCal(rs){const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');const data=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//ys TOYO//Golf//JA','CALSCALE:GREGORIAN',...rs.flatMap(r=>{const e=calEntry(r);return ['BEGIN:VEVENT','UID:'+icsEscape(r.id)+'@metachan.jp','DTSTAMP:'+stamp,'DTSTART:'+e.start,'DTEND:'+e.end,'SUMMARY:'+icsEscape(e.title),'LOCATION:トーヨーカントリークラブ','DESCRIPTION:'+icsEscape(e.description),'END:VEVENT'];}),'END:VCALENDAR',''].join('\r\n');const url=URL.createObjectURL(new Blob([data],{type:'text/calendar;charset=utf-8'}));const link=node('a');link.href=url;link.download='toyo-golf.ics';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function calendarButtons(r){const e=calEntry(r),wrap=node('div',undefined,'calendar-links');const g=node('a','Googleカレンダー','button secondary');g.href='https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',text:e.title,dates:e.start+'/'+e.end,details:e.description,location:'トーヨーカントリークラブ'});g.target='_blank';g.rel='noopener noreferrer';wrap.append(g,button('iPhone・ICS',async()=>icsCal([r])));return wrap;}

const overviewPage=location.pathname.endsWith('/overview.html');
const adminPage=location.pathname.endsWith('/admin.html');
const activityPage=location.pathname.endsWith('/activity.html');
$('schedulePage').hidden=overviewPage||adminPage||activityPage;$('overview').hidden=!overviewPage;
$('share').hidden=adminPage||activityPage;$('answerLegend').hidden=adminPage||activityPage;
const activeLink=document.querySelector('.page-nav a[href="'+(activityPage?'activity.html':adminPage?'admin.html':overviewPage?'overview.html':'index.html')+'"]');activeLink?.setAttribute('aria-current','page');
function visibleRounds(){return upcoming().filter(r=>$('month').value==='all'||r.play_date.startsWith($('month').value));}
async function load(){const [m,r,a]=await Promise.all([db.from('members').select('*'),db.from('rounds').select('*').order('play_date').order('time1'),db.from('attendance').select('*')]);members=check(m).map(x=>({...x,name:x.name.replace(/さん$/,'')}));rounds=check(r);answers=check(a);lastLoaded=new Date();const booker=$('booker').value;$('booker').replaceChildren(new Option('選択してください',''),...sortedMembers().map(m=>new Option(m.name,m.id)));$('booker').value=booker;const old=$('month').value;const months=[...new Set(upcoming().map(r=>r.play_date.slice(0,7)))];$('month').replaceChildren(new Option('すべて','all'),...months.map(m=>new Option(m.replace('-','年')+'月',m)));$('month').value=months.includes(old)||old==='all'?old:(months.find(m=>m>=today().slice(0,7))||months[0]||'all');const target=new URLSearchParams(location.search).get('round');if(target&&!overviewPage&&upcoming().some(r=>r.id===target)){const r=upcoming().find(r=>r.id===target);$('month').value=r.play_date.slice(0,7);history.replaceState(null,'',location.pathname);render();document.getElementById('round-'+target)?.scrollIntoView();}else render();}
async function session(){const s=check(await db.auth.getSession()).session;$('club').hidden=true;$('login').hidden=false;me=null;clearPasswordAdmin();clearActivity();$('adminMenu').hidden=true;$('activityMenu').hidden=true;$('admin').hidden=true;$('schedulePage').hidden=overviewPage||adminPage||activityPage;members=[];rounds=[];answers=[];$('rounds').replaceChildren();$('overviewTable').replaceChildren();$('overviewUpdated').textContent='';$('csvNotice').textContent='';$('saveNotice').textContent='';$('deleteNotice').textContent='';lastLoaded=null;$('passwordGate').hidden=true;$('passwordChangeForm').reset();if(!s)return;const gate=check(await db.rpc('golf_password_status'));if(gate==='relogin'){await db.auth.signOut({scope:'local'});msg('パスワードが更新されました。新しいパスワードでログインしてください。');return;}if(gate!=='ok'){$('login').hidden=true;$('passwordGate').hidden=false;$('passwordChangeForm').hidden=gate!=='change';$('passwordGateNotice').textContent=gate==='change'?'新しいパスワードを設定してください。':'パスワード変更処理中です。管理者へご連絡ください。';return;}const m=check(await db.from('members').select('*').eq('id',s.user.id).maybeSingle());if(!m){await db.auth.signOut();throw Error('会員登録がありません。管理者へご連絡ください。');}me=m;$('who').textContent=m.name.replace(/さん$/,'')+(m.admin?'（管理者）':'');$('adminMenu').hidden=!m.admin;$('activityMenu').hidden=!m.admin;$('admin').hidden=!m.admin||!adminPage;$('schedulePage').hidden=overviewPage||activityPage||(adminPage&&!m.admin);$('login').hidden=true;$('club').hidden=false;if((adminPage||activityPage)&&!m.admin){msg('管理者専用ページです。',true);return;}if(activityPage){members=check(await db.from('members').select('*')).map(x=>({...x,name:x.name.replace(/さん$/,'')}));await recordActivity(true);await showActivity();return;}void recordActivity(true);await load();$('booker').value=me.id;if(adminPage)await showPasswordAdmin();}
function sortedMembers(){const order=['谷中','森山','青木','遠藤'];return [...members].sort((a,b)=>(order.includes(a.name)?order.indexOf(a.name):99)-(order.includes(b.name)?order.indexOf(b.name):99)||a.name.localeCompare(b.name,'ja'));}
function renderOverview(){
 const root=$('overviewTable');root.replaceChildren();
 const people=sortedMembers();const table=node('table',undefined,'overview-table');
 const caption=node('caption','本日以降の参加回答一覧');table.append(caption);
 const head=node('thead'),hr=node('tr');
 for(const label of ['日程',...people.map(m=>m.name),'参加人数']){const th=node('th',label);th.scope='col';hr.append(th);}head.append(hr);table.append(head);
 const body=node('tbody');
 for(const r of upcoming()){const row=node('tr');if(r.status==='中止')row.className='cancelled';
  const day=node('th');day.scope='row';const link=node('a',r.play_date.slice(0,4)+'年 '+dateLabel(r.play_date),'date-link');link.href='index.html?round='+encodeURIComponent(r.id);day.append(link,node('small',roundLabel(r)),node('small',statusLabel(r.status)));row.append(day);
  for(const m of people){const a=answerFor(r,m);const v=a?.answer||'－';const td=node('td',v,v==='○'?'yes':v==='△'?'maybe':v==='×'?'no':'unanswered');td.title=v==='○'?'参加可能':v==='△'?'調整中':v==='×'?'不参加':'未回答';if(a?.guests)td.append(node('small','＋'+a.guests+'名'));row.append(td);}
  const n=count(r);const totalCell=node('td',n+' / '+r.capacity,n>r.capacity?'no':'total');if(extraSummary(r))totalCell.append(node('small',extraSummary(r)));row.append(totalCell);body.append(row);
 }table.append(body);root.append(table);if(!upcoming().length)root.append(node('p','登録された予約はありません。'));
 $('overviewUpdated').textContent=lastLoaded?'最終取得：'+lastLoaded.toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):'';
}
function renderAdmin(){const root=$('rounds');root.replaceChildren();if(!me?.admin)return;for(const r of visibleRounds()){const card=node('article');card.id='round-'+r.id;const head=node('div',undefined,'toolbar');head.append(node('h2',dateLabel(r.play_date)),node('span',statusLabel(r.status),'status'));card.append(head,node('p',roundLabel(r)+(isMonthly(r)?'':'　定員 '+r.capacity+'名')),node('p','予約者：'+bookerName(r)),node('p','参加予定 '+count(r)+' / '+r.capacity+'名'));if(!isMonthly(r)&&r.status!=='中止')card.append(node('p','回答・取消期限：'+responseDate(r),'muted'));if(needsCancelCheck(r))card.append(node('p',warningText(r),'cancel-reminder'));if(r.notes)card.append(node('p',r.notes));const fee=companionFeeText(r);if(fee)card.append(node('p',fee,'companion-fee'));if(extraSummary(r))card.append(node('p',extraSummary(r)));const actions=node('div',undefined,'round-admin-actions');if(!isMonthly(r)&&storedStatus(r.status)==='仮予約'){if(r.time2&&count(r)<=4)actions.append(button('1組へ変更（編集）',async()=>{edit(r);$('time2').value='';$('capacity').value='4';$('admin').scrollIntoView({behavior:'smooth'});saveMsg('ゴルフ場で組数・料金変更を確認後、保存してください。');}));actions.append(button('開催に変更（編集）',async()=>{edit(r);$('status').value='開催確定';$('admin').scrollIntoView({behavior:'smooth'});saveMsg('ゴルフ場との調整後、保存してください。');}),button('中止に変更（編集）',async()=>{edit(r);$('status').value='中止';$('admin').scrollIntoView({behavior:'smooth'});saveMsg('ゴルフ場で取消手続き後、保存してください。');}));}actions.append(button('予約を編集',async()=>{edit(r);$('admin').scrollIntoView({behavior:'smooth'});}),button('予約を削除',async()=>{await deleteRound(r);},'danger-button'));card.append(actions);root.append(card);}if(!root.children.length)root.append(node('p','表示する予約はありません。'));}
function render(){if(adminPage){renderAdmin();return;}if(overviewPage){renderOverview();return;}const root=$('rounds');root.replaceChildren();for(const r of visibleRounds()){const card=node('article');card.id='round-'+r.id;const head=node('div',undefined,'toolbar');head.append(node('h2',dateLabel(r.play_date)),node('span',statusLabel(r.status),'status'));card.append(head,node('p',roundLabel(r)+(isMonthly(r)?'':'　'+(r.time2?2:1)+'組')),node('p','参加予定 '+count(r)+' / '+r.capacity+'名'+(count(r)>r.capacity?'（定員超過・要調整）':'')));if(!isMonthly(r))card.append(node('p','予約者：'+bookerName(r)));if(!isMonthly(r)&&r.status!=='中止')card.append(node('p','回答・取消期限：'+responseDate(r),'muted'));if(isMonthly(r)&&r.deadline)card.append(node('p','回答期限：'+r.deadline,'muted'));if(r.notes)card.append(node('p',r.notes));const fee=companionFeeText(r);if(fee)card.append(node('p',fee,'companion-fee'));for(const m of sortedMembers()){const a=answerFor(r,m),row=node('div',undefined,'member');row.append(node('span',m.name),node('strong',(a?.answer||'－')+(a?.guests?' ＋旧ゲスト'+a.guests+'名':'')+(a?.comment?'　'+a.comment:''),a?.answer==='○'?'yes':a?.answer==='△'?'maybe':a?.answer==='×'?'no':'unanswered'));card.append(row);}if(extraYs(r).length)card.append(node('p','ワイズ月例メンバー：'+extraYs(r).join('、')));if(extraGuests(r).length)card.append(node('p','ゲスト：'+extraGuests(r).map(guestName).join('、')));if(calIndividualEligible(r)&&!overviewPage)card.append(calendarButtons(r));if(!overviewPage&&effectiveStatus(r)!=='終了'&&r.status!=='中止'&&(today()<=responseDate(r))){card.append(button('参加登録・編集',async()=>{const old=card.querySelector('.participant-editor');if(old)old.remove();else participantEditor(r,card);},'primary participant-open'));}if(!overviewPage&&storedStatus(r.status)==='仮予約'&&r.play_date>=today()){card.append(button('開催に変更',async()=>{const min=r.time2?6:3;const warning=count(r)<min?'\n人数目安に達していません。ゴルフ場の組数・料金条件を確認してください。':'';if(!confirm('開催に変更しますか？ 現在 '+count(r)+'名。'+warning+'\nゴルフ場への予約変更は自動では行われません。'))return;check(await db.rpc('confirm_golf_round',{p_round:r.id}));await load();msg('開催に変更しました。');},'secondary participant-confirm'));}root.append(card);}if(!root.children.length)root.append(node('p','表示する予約はありません。'));}
async function deleteRound(r){
 if(!me?.admin)throw Error('管理者専用です。');
 const label=r.play_date+' '+roundLabel(r);
 if(!confirm(label+' の予約を完全に削除しますか？\nこの日程の全員の参加回答・コメントも削除され、元に戻せません。\nゴルフ場側のキャンセルは別途必要です。'))return;
 const notice=$('deleteNotice');notice.textContent='削除処理中…';notice.className='csv-success';
 let deleted=false;
 try{
  const data=check(await db.from('rounds').delete().eq('id',r.id).select('id'));
  if(data.length!==1)throw Error('削除できませんでした。管理者権限または予約の存在を確認してください。');
  deleted=true;
  if($('rid').value===r.id)clearForm();
  rounds=rounds.filter(x=>x.id!==r.id);answers=answers.filter(x=>x.round_id!==r.id);render();
  await load();notice.textContent=label+' の予約を削除しました。';
 }catch(e){notice.className='csv-error';notice.textContent=(deleted?'削除済みですが画面更新に失敗しました：':'削除エラー：')+[e.message,e.details,e.hint,e.code].filter(Boolean).join(' / ');}
 notice.scrollIntoView({block:'nearest'});
}
function edit(r){$('saveNotice').textContent='';for(const [k,v] of Object.entries({rid:r.id,booker:r.booker_id||'',date:r.play_date,course:r.course,time1:time(r.time1),time2:time(r.time2),capacity:r.capacity,status:storedStatus(r.status),deadline:isMonthly(r)?(r.deadline||''):responseDate(r),notes:r.notes||''}))$(k).value=v;}
function clearForm(){$('roundForm').reset();$('rid').value='';$('booker').value=me?.id||'';}
function validate(r,{legacyCsv=false}={}){
 const fail=t=>{throw Error(t+'（予約ID：'+r.id+'）');};
 const validDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
 const validTime=t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
 if(!/^[A-Za-z0-9_-]{1,80}$/.test(r.id))fail('予約IDが不正です。');
 if(!validDate(r.play_date))fail('プレー日を正しく指定してください。');
 if(!['OUT','IN'].includes(r.course))fail('コースを指定してください。');
 if(!validTime(r.time1))fail('1組目の時刻を正しく指定してください。');
 if(r.time2&&!validTime(r.time2))fail('2組目の時刻を正しく指定してください。');
 if(!Number.isInteger(r.capacity)||r.capacity<1||r.capacity>(r.time2?8:4))fail('定員は'+(r.time2?'1〜8':'1〜4')+'名で指定してください。');
 if(r.booker_id&&!members.some(m=>m.id===r.booker_id))fail('予約者を確認してください。');
 if(!statuses.includes(r.status)&&!(legacyCsv&&r.status==='開催終了'&&r.play_date<today()))fail('予約状態を確認してください。');
 if(!isMonthly(r))r.deadline=responseDate(r);
 if(r.deadline&&(!validDate(r.deadline)||r.deadline>r.play_date))fail('回答期限はプレー日以前の日付を指定してください。');
 return r;
}
function parseCSV(s,delimiter=','){s=s.replace(/^\uFEFF/,'');let rows=[],row=[],cell='',q=false;for(let i=0;i<s.length;i++){let c=s[i];if(q){if(c==='"'&&s[i+1]==='"'){cell+='"';i++;}else if(c==='"')q=false;else cell+=c;}else if(c==='"'&&cell==='')q=true;else if(c===delimiter){row.push(cell);cell='';}else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(cell);if(row.some(x=>x!==''))rows.push(row);row=[];cell='';}else cell+=c;}if(q)throw Error('CSVの引用符が閉じていません。');row.push(cell);if(row.some(x=>x!==''))rows.push(row);return rows;}
const headers=['予約ID','プレー日','コース','1組目','2組目','定員','状態','回答期限','備考','予約者'];
async function readCSV(file){
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(bytes[0]===255&&bytes[1]===254)return new TextDecoder('utf-16le',{fatal:true}).decode(bytes);
 if(bytes[0]===254&&bytes[1]===255)return new TextDecoder('utf-16be',{fatal:true}).decode(bytes);
 try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch(e){try{return new TextDecoder('shift_jis',{fatal:true}).decode(bytes);}catch(e){throw Error('文字コードを判定できません。ExcelでCSV UTF-8として保存してください。');}}
}
function csvRows(text){
 const candidates=[',','\t',';'].map(delimiter=>{try{const rows=parseCSV(text,delimiter).filter(row=>row.some(v=>v.trim()!==''));const h=(rows[0]||[]).map(v=>v.trim().normalize('NFKC'));return {rows,score:headers.slice(0,7).filter(k=>h.includes(k)).length};}catch(error){return {error,score:-1};}}).sort((a,b)=>b.score-a.score);
 const best=candidates[0];if(best.error)throw best.error;const rows=best.rows;
 const [raw,...rs]=rows;if(!raw)throw Error('CSVが空です。');
 const h=raw.map(v=>v.replace(/^\uFEFF/,'').trim().normalize('NFKC'));
 const required=headers.slice(0,7);const missing=required.filter(v=>!h.includes(v));
 if(missing.length)throw Error('不足している見出し：'+missing.join('、')+'。読み取った見出し：'+h.join(' / '));
 if(new Set(h.filter(Boolean)).size!==h.filter(Boolean).length)throw Error('見出しが重複しています。');
 if(!rs.length)throw Error('予約データがありません。');
 const seen=new Set();
 const normalize=d=>d.trim().normalize('NFKC').replaceAll('/','-').replace(/^(\d{4})-(\d{1,2})-(\d{1,2})$/,(_,y,m,d)=>y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0'));
 const normalizeTime=t=>t.trim().normalize('NFKC').replace(/^(\d{1,2}):(\d{2})(?::00)?$/,(_,h,m)=>h.padStart(2,'0')+':'+m);
 return rs.map((v,i)=>{try{
  if(v.length>h.length&&v.slice(h.length).some(x=>x.trim()))throw Error('見出しのない追加列にデータがあります。');
  const get=k=>v[h.indexOf(k)]??'';
  const id=get('予約ID').trim();
  const r={id,play_date:normalize(get('プレー日')),course:get('コース').trim().normalize('NFKC').toUpperCase(),time1:normalizeTime(get('1組目')),time2:normalizeTime(get('2組目'))||null,capacity:Number(get('定員').trim().normalize('NFKC')),status:storedStatus(get('状態').trim())};
  if(h.includes('回答期限'))r.deadline=normalize(get('回答期限'))||null;
  if(h.includes('備考'))r.notes=get('備考');
  if(h.includes('予約者')&&get('予約者').trim()){const name=get('予約者').trim();const m=members.find(m=>m.name.replace(/さん$/,'')===name.replace(/さん$/,''));if(!m)throw Error('予約者が不明です：'+name);r.booker_id=m.id;}
  if(seen.has(id))throw Error('予約IDが重複しています：'+id);seen.add(id);return validate(r,{legacyCsv:true});
 }catch(e){throw Error('データ行 '+(i+1)+'：'+e.message);}});
}
function download(name,text){const url=URL.createObjectURL(new Blob(['\uFEFF'+text],{type:'text/csv;charset=utf-8'}));const a=node('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function quote(v){let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
$('loginForm').onsubmit=e=>{e.preventDefault();run(async()=>{const captchaToken=GolfCaptcha.take('login');try{check(await db.auth.signInWithPassword({email:$('loginMember').value+'@ys-toyo.example',password:$('password').value,...(captchaToken?{options:{captchaToken}}:{})}));}finally{GolfCaptcha.reset('login');}$('password').value='';await session();if(me)msg('ログインしました。');});};
$('logout').onclick=()=>run(async()=>{check(await db.auth.signOut());await session();msg('ログアウトしました。');});$('reload').onclick=()=>run(load);$('overviewReload').onclick=()=>run(load);$('month').onchange=render;$('clearForm').onclick=()=>{clearForm();$('saveNotice').textContent='';};
function saveMsg(text,error=false){const n=$('saveNotice');n.textContent=text;n.className=error?'csv-error':'csv-success';}
$('roundForm').onsubmit=async e=>{
 e.preventDefault();
 if(busy){saveMsg('別の処理が実行中です。完了後に再実行してください。',true);return;}
 busy=true;$('saveRound').disabled=true;let saved=false;
 try{
  if(!me?.admin)throw Error('管理者専用です。');
  saveMsg('入力内容を確認中…');
  const r=validate({id:$('rid').value||crypto.randomUUID(),booker_id:$('booker').value||null,play_date:$('date').value,course:$('course').value,time1:$('time1').value,time2:$('time2').value||null,capacity:Number($('capacity').value),status:$('status').value,deadline:$('deadline').value||null,notes:$('notes').value});
  if(!isMonthly(r)&&!r.booker_id)throw Error('予約者を指定してください。');
  saveMsg('予約を保存中…');
  const before=rounds.find(x=>x.id===r.id);
  if(before&&storedStatus(before.status)!=='開催確定'&&storedStatus(r.status)==='開催確定'){r.confirmed_by=me.id;r.confirmed_at=new Date().toISOString();}else if(storedStatus(r.status)!=='開催確定'){r.confirmed_by=null;r.confirmed_at=null;}check(await db.from('rounds').upsert(r));saved=true;
  clearForm();await load();
  $('month').value=r.play_date.slice(0,7);render();
  saveMsg(r.play_date+' の予約を保存しました。参加状況一覧も更新しました。');
 }catch(e){saveMsg((saved?'保存済みですが画面更新に失敗しました：':'予約を保存できませんでした：')+([e.message,e.details,e.hint,e.code].filter(Boolean).join(' / ')||String(e)),true);}
 finally{busy=false;$('saveRound').disabled=false;$('saveNotice').scrollIntoView({block:'nearest'});}
};
// CSV import: show progress and results beside the file picker.
const csvNotice=$('csvNotice');
function csvMsg(text,error=false){csvNotice.textContent=text;csvNotice.className=error?'csv-error':'csv-success';}
$('importCsv').onclick=async()=>{
 if(busy){csvMsg('別の処理が実行中です。完了後に再実行してください。',true);return;}
 busy=true;$('importCsv').disabled=true;
 let saved=false;
 try{
  if(!me?.admin)throw Error('管理者専用です。');
  const f=$('csvFile').files[0];if(!f)throw Error('CSVファイルを選択してください。');
  csvMsg('CSVを確認中…');
  const rs=csvRows(await readCSV(f));
  const current=check(await db.from('rounds').select('*'));
  const existing=rs.filter(r=>current.some(x=>x.id===r.id)).length;
  if(!confirm(`${rs.length}件を取り込みます（既存ID更新 ${existing}件、新規 ${rs.length-existing}件）。実行しますか？`)){csvMsg('取り込みを中止しました。');return;}
  csvMsg('データベースに保存中…');
  const merged=rs.map(r=>{const old=current.find(x=>x.id===r.id);if(!old&&!r.booker_id&&!isMonthly(r))throw Error('新規予約の予約者を指定してください：'+r.id);return {deadline:old?.deadline??null,notes:old?.notes??'',booker_id:old?.booker_id??null,...r,status:r.status==='開催終了'&&old&&old.play_date<today()?old.status:r.status};});
  check(await db.from('rounds').upsert(merged,{onConflict:'id'}));saved=true;
  await load();$('month').value='all';render();
  csvMsg(`取り込み完了：${rs.length}件（既存更新 ${existing}件、新規 ${rs.length-existing}件）。本日以降の日程を表示しています。`);
  $('csvFile').value='';
 }catch(e){const detail=[e.message,e.details,e.hint,e.code].filter(Boolean).join(' / ')||String(e);csvMsg((saved?'保存済みですが画面更新に失敗しました：':'取り込みエラー：')+detail,true);}
 finally{busy=false;$('importCsv').disabled=false;csvNotice.scrollIntoView({block:'nearest'});}
};
$('exportCsv').onclick=()=>run(async()=>{await load();download('reservations.csv',[headers,...rounds.map(r=>[r.id,r.play_date,r.course,time(r.time1),time(r.time2),r.capacity,effectiveStatus(r),isMonthly(r)?r.deadline:responseDate(r),r.notes,r.booker_id?bookerName(r):''])].map(r=>r.map(quote).join(',')).join('\r\n'));});
$('share').onclick=()=>run(async()=>{const text='【トーヨーCC 参加予定】\n'+visibleRounds().map(r=>dateLabel(r.play_date)+' '+roundLabel(r)+' '+statusLabel(r.status)+'\n予約者：'+bookerName(r)+(needsCancelCheck(r)?'\n'+warningText(r):'')+'\n'+members.map(m=>{const a=answerFor(r,m);return m.name+'：'+(a?.answer||'－')+(a?.guests?' ＋ゲスト'+a.guests:'');}).join('\n')+(extraSummary(r)?'\n'+extraSummary(r):'')+(companionFeeText(r)?'\n'+companionFeeText(r):'')).join('\n\n');await navigator.clipboard.writeText(text);msg('LINE共有用テキストをコピーしました。');});
let displayedDay=today();function refreshDay(){if(me&&!activityPage&&!busy&&today()!==displayedDay){run(async()=>{await load();displayedDay=today();});}}document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDay();});setInterval(refreshDay,60000);
// Member monitoring: only authenticated, password-verified sessions; server owns identity/time.
let activityEpoch=0, activityPending=false, activityVisitRecorded=false, activityHiddenAt=0;
function clearActivity(){
 activityEpoch++;activityVisitRecorded=false;activityHiddenAt=0;
 const section=$('activitySection');
 if(section){section.hidden=true;$('activityList').replaceChildren();$('activityHistory').replaceChildren();$('activityNotice').textContent='';$('activityHistoryNotice').textContent='';}
}
function deviceType(){const u=navigator.userAgent;return /Android/i.test(u)?'Android':/iPhone|iPad|iPod/i.test(u)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'iPhone/iPad':/Windows|Macintosh|Linux|CrOS/i.test(u)?'PC':'その他';}
function activityAccessAllowed(){return !!me&&(!(adminPage||activityPage)||me.admin);}
async function recordActivity(visit=false){
 if(!activityAccessAllowed()||document.hidden||activityPending)return;
 const epoch=activityEpoch;activityPending=true;
 try{
  const summary=await db.rpc('record_member_activity',{p_device:deviceType()});
  if(summary.error)console.warn('利用状況記録:',summary.error.message);
  if(epoch!==activityEpoch||!activityAccessAllowed())return;
  if(visit||!activityVisitRecorded){
   const history=await db.rpc('record_member_access_history',{p_device:deviceType(),p_page:activityPage?'activity':adminPage?'admin':overviewPage?'overview':'schedule'});
   if(history.error)console.warn('アクセス履歴記録:',history.error.message);
   else if(epoch===activityEpoch)activityVisitRecorded=true;
  }
 }catch(e){console.warn('利用状況記録:',e.message);}finally{activityPending=false;}
}
async function showActivity(){
 if(!activityPage||!me?.admin)return;
 const epoch=activityEpoch,uid=me.id,valid=()=>epoch===activityEpoch&&me?.id===uid&&me.admin;
 const root=$('activityList'),historyRoot=$('activityHistory');
 $('activitySection').hidden=false;
 root.replaceChildren();historyRoot.replaceChildren();
 $('activityNotice').textContent='取得中…';$('activityHistoryNotice').textContent='取得中…';
 const pageLabels={schedule:'予約一覧',overview:'参加状況',admin:'予約管理',activity:'利用状況'};
 const [summary,history]=await Promise.allSettled([db.rpc('get_member_activity'),db.rpc('get_member_access_history')]);
 if(!valid())return;
 try{
  const rows=check(summary.status==='fulfilled'?summary.value:{error:summary.reason});
  for(const m of sortedMembers()){
   const r=rows.find(x=>x.member_id===m.id),card=node('div',undefined,'activity-card');
   card.append(node('strong',m.name),node('span',r?.recent?'直近5分以内にアクセス':r?.last_access?'アクセス記録あり':'アクセス未記録','muted'),node('div','最終ログイン：'+activityDate(r?.last_sign_in)),node('div','最終アクセス：'+activityDate(r?.last_access)),node('div','確認したログイン回数：'+(r?.login_count??0)+' 回'),node('div','最終利用端末：'+(r?.device||'未記録')));
   root.append(card);
  }
  $('activityNotice').textContent='取得：'+activityDate(new Date());
 }catch(e){$('activityNotice').textContent='利用状況を取得できません。管理者は旧06_member_activity.sqlの導入状況と接続をご確認ください。';console.warn(e.message);}
 try{
  const rows=check(history.status==='fulfilled'?history.value:{error:history.reason});
  if(!rows.length){historyRoot.append(node('p','アクセス履歴はまだありません。','muted'));}
  else{
   const table=node('table',undefined,'overview-table activity-history-table'),head=node('thead'),tr=node('tr');
   for(const label of ['アクセス日時（日本時間）','メンバー','ページ','端末'])tr.append(node('th',label));
   head.append(tr);table.append(head);const body=node('tbody');
   for(const r of rows){const row=node('tr');for(const cell of [activityDate(r.accessed_at),r.member_name,pageLabels[r.page]||'その他',r.device||'その他'])row.append(node('td',cell));body.append(row);}
   table.append(body);historyRoot.append(table);
  }
  $('activityHistoryNotice').textContent='最新'+rows.length+'件（最大200件）';
 }catch(e){$('activityHistoryNotice').textContent='時系列履歴を取得できません。管理者は14_member_access_history.sqlの導入状況と接続をご確認ください。';console.warn(e.message);}
}
$('activityReload')?.addEventListener('click',()=>run(async()=>{await recordActivity();await showActivity();}));
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){activityHiddenAt=Date.now();return;}
 const resumed=activityHiddenAt&&Date.now()-activityHiddenAt>=120000;activityHiddenAt=0;
 if(resumed)activityVisitRecorded=false;
 void recordActivity();
});
setInterval(()=>{if(!document.hidden)void recordActivity();},120000);
function activityDate(v){return v?new Date(v).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):'未記録';}
function clearPasswordAdmin(){const pw=$('passwordAdminSection');if(pw){$('passwordAdminContent').replaceChildren();pw.hidden=true;pw.open=false;}}
async function showPasswordAdmin(){const pw=$('passwordAdminSection');if(!pw||!me?.admin)return;const uid=me.id,root=$('passwordAdminContent');root.replaceChildren();pw.hidden=false;try{await passwordAdminControls(root,uid);}catch(e){if(me?.id===uid)root.replaceChildren(node('p','パスワード管理情報を取得できません：'+e.message,'error'));}}
$('calendarAll')?.addEventListener('click',()=>run(async()=>{const rs=upcoming().filter(calEligible);if(!rs.length)throw Error('開催確定・参加回答済みの予定がありません。');icsCal(rs);}));

// Forced password change and admin reset. The Edge Function verifies authority server-side.
function strongPassword(p){return /^[\x21-\x7e]{6,72}$/.test(p)&&/[a-z]/.test(p)&&/[A-Z]/.test(p)&&/[0-9]/.test(p);}
async function passwordRequest(body){
 const result=await db.functions.invoke('password-management',{body});
 if(result.error){let detail='パスワード処理に失敗しました。接続・設定を確認してください。';try{const r=await result.error.context?.json();if(typeof r?.error==='string')detail=r.error;}catch{}throw Error(detail);}
 if(!result.data?.ok)throw Error('パスワード処理に失敗しました。');return result.data;
}
$('passwordChangeForm').onsubmit=e=>{e.preventDefault();run(async()=>{
 const cur=$('currentPassword').value,pw=$('newPassword').value,again=$('confirmPassword').value;
 if(!strongPassword(pw))throw Error('半角6文字以上、英大文字・小文字・数字を各1文字以上含めてください（8文字以上推奨）。');
 if(pw!==again)throw Error('新しいパスワードと確認入力が一致しません。');
 if(cur===pw)throw Error('現在とは異なるパスワードを設定してください。');
 const captchaToken=GolfCaptcha.take('change');try{await passwordRequest({action:'self',current_password:cur,new_password:pw,...(captchaToken?{captcha_token:captchaToken}:{})});}finally{GolfCaptcha.reset('change');$('passwordChangeForm').reset();}
 // Password update can invalidate the previous Auth session; always return to sign-in.
 try{await db.auth.signOut({scope:'local'});}catch{}
 $('passwordGate').hidden=true;$('club').hidden=true;$('login').hidden=false;me=null;
 msg('パスワードを変更しました。新しいパスワードでログインしてください。');
 });};
$('passwordGateLogout').onclick=()=>run(async()=>{check(await db.auth.signOut({scope:'local'}));await session();msg('ログアウトしました。');});
async function passwordAdminControls(root,uid){
 if(!me?.admin||me.id!==uid)return;
 const states=check(await db.rpc('golf_password_admin_status'));if(me?.id!==uid)return;
 const section=node('div',undefined,'password-admin');section.append(node('h3','パスワード管理'),node('p','パスワードを忘れた場合などに使用してください。仮パスワードは本人へ個別に伝えてください。リセット後は変更が必要です。','muted'));
 for(const m of sortedMembers().filter(x=>!x.admin)){
  const state=states.find(x=>x.member_id===m.id),card=node('article',undefined,'password-member');
  const details=node('div',undefined,'password-member-details');details.append(node('strong',m.name),node('p',state?.pending?'変更処理中':state?.required?'パスワード変更待ち':state?.changed_at?'変更済み':'変更必須なし','muted'));
  if(state?.changed_at)details.append(node('small','最終変更：'+activityDate(state.changed_at)));
  if(state?.reset_at)details.append(node('small','最終リセット：'+activityDate(state.reset_at)));
  card.append(details);
  const result=node('div',undefined,'password-result');result.hidden=true;
  card.append(button('パスワードリセット',async()=>{
   if(!me?.admin)throw Error('管理者専用です。');
   if(!confirm(m.name+' さんの現在のパスワードを無効にし、仮パスワードを発行しますか？'))return;
   result.replaceChildren();result.hidden=true;
   const r=await passwordRequest({action:'reset',member_id:m.id});
   if(typeof r.temporary_password!=='string')throw Error('仮パスワードを取得できませんでした。再発行してください。');
   const secret=node('input');secret.type='text';secret.readOnly=true;secret.value=r.temporary_password;secret.autocomplete='off';secret.setAttribute('aria-label','仮パスワード');
   const copy=node('button','コピー','secondary');copy.type='button';copy.onclick=async()=>{try{await navigator.clipboard.writeText(secret.value);msg('仮パスワードをコピーしました。本人へ個別に伝えてください。');}catch{secret.select();msg('仮パスワードを選択しました。手動でコピーしてください。');}};
   const close=node('button','閉じる','secondary');close.type='button';close.onclick=()=>{secret.value='';result.replaceChildren();result.hidden=true;run(showPasswordAdmin);};
   result.append(node('p','発行した仮パスワード（この画面でのみ表示）'),secret,copy,close);result.hidden=false;
   msg(m.name+' さんのリセットが完了しました。');
  }),result);section.append(card);
 }
 root.append(section);
}
let checkingPasswordGate=false;
async function refreshPasswordGate(){if(!me||document.hidden||busy||checkingPasswordGate)return;checkingPasswordGate=true;try{const status=check(await db.rpc('golf_password_status'));if(status!=='ok')await run(session);}catch(e){console.warn('パスワード状態を確認できません。');}finally{checkingPasswordGate=false;}}
setInterval(refreshPasswordGate,30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshPasswordGate();});

run(session);

// Monthly competition: stable IDs; update only future provisional monthly status.
function monthlySeries(){const rows=[];for(let i=0;i<13;i++){const d=new Date(Date.UTC(2026,11+i,1));const y=d.getUTCFullYear(),m=d.getUTCMonth()+1;const day=15+(7-d.getUTCDay())%7;const ym=String(y)+'-'+String(m).padStart(2,'0');rows.push({id:'MONTHLY-'+ym,play_date:ym+'-'+String(day).padStart(2,'0'),course:'OUT',time1:'07:30',time2:null,capacity:4,status:'開催確定',deadline:null,notes:'トーヨー月例（開始時刻は仮設定・コース未定）。各自で競技申込。',booker_id:null});}return rows;}
const monthlyButton=$('addMonthly');
if(monthlyButton)monthlyButton.onclick=()=>run(async()=>{
 if(!me?.admin)throw Error('管理者専用です。');
 const all=monthlySeries(),day=today(),ids=new Set(all.map(r=>r.id));
 const existing=check(await db.from('rounds').select('id,play_date,notes,status'));
 const missing=all.filter(r=>r.play_date>=day&&!existing.some(x=>x.id===r.id||(x.play_date===r.play_date&&/月例/.test(x.notes||''))));
 const pending=existing.filter(r=>ids.has(r.id)&&r.play_date>=day&&storedStatus(r.status)==='仮予約');
 if(!missing.length&&!pending.length){msg('追加・変更対象の月例はありません。');return;}
 if(!confirm('トーヨー月例：新規開催 '+missing.length+'件、仮予約から開催へ変更 '+pending.length+'件。開始時刻は仮設定（新規07:30）。既存の時刻・参加回答・中止は維持します。'))return;
 let added=0,updated=0;
 if(missing.length)added=check(await db.from('rounds').upsert(missing.map(r=>validate(r)),{onConflict:'id',ignoreDuplicates:true}).select('id')).length;
 if(pending.length)updated=check(await db.from('rounds').update({status:'開催確定'}).in('id',pending.map(r=>r.id)).in('status',['仮予約','参加募集中']).gte('play_date',day).select('id')).length;
 await load();$('month').value='all';render();msg('トーヨー月例：新規 '+added+'件、開催へ変更 '+updated+'件。');
});


