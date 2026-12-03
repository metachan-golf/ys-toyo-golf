/* Separate, single-use tokens for login and current-password verification. */
'use strict';
window.GolfCaptcha=(()=>{
 const key=String(window.GOLF_TURNSTILE_SITE_KEY||'').trim();
 const states={login:{section:'login',form:'loginForm'},change:{section:'passwordGate',form:'passwordChangeForm'}};
 let loading=null;
 const el=id=>document.getElementById(id);
 function status(s,text,retry=false){el('captcha-'+s.name+'-status').textContent=text;el('captcha-'+s.name+'-retry').hidden=!retry;}
 function load(){
  if(window.turnstile)return Promise.resolve();
  if(loading)return loading;
  loading=new Promise((resolve,reject)=>{
   const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;
   let settled=false;const finish=(ok)=>{if(settled)return;settled=true;clearTimeout(timer);if(ok&&window.turnstile)resolve();else{script.remove();reject(Error('CAPTCHAの読み込みに失敗しました。'));}};
   const timer=setTimeout(()=>finish(false),20000);script.onload=()=>finish(true);script.onerror=()=>finish(false);document.head.append(script);
  }).catch(e=>{loading=null;throw e;});return loading;
 }
 function visible(s){return !el(s.section).hidden&&!el(s.form).hidden;}
 function remove(s){s.token='';s.generation++;s.pending=false;if(s.id!=null){try{window.turnstile.remove(s.id);}catch{}s.id=null;} }
 async function render(s){
  if(!key||!visible(s)||s.pending||s.id!=null)return;
  s.pending=true;const generation=++s.generation;status(s,'安全確認を実行しています…');
  try{await load();if(generation!==s.generation||!visible(s))return;
   s.id=window.turnstile.render(el('captcha-'+s.name+'-widget'),{sitekey:key,theme:'light',size:'flexible',language:'ja',appearance:'interaction-only',callback:t=>{if(generation!==s.generation)return;s.token=t;status(s,'安全確認が完了しました。');},'expired-callback':()=>{if(generation!==s.generation)return;s.token='';status(s,'安全確認の有効期限が切れました。',true);},'error-callback':()=>{if(generation!==s.generation)return;s.token='';status(s,'安全確認に失敗しました。再試行してください。',true);},'timeout-callback':()=>{if(generation!==s.generation)return;s.token='';status(s,'安全確認がタイムアウトしました。',true);}});
  }catch{if(generation===s.generation)status(s,'安全確認を読み込めません。通信環境を確認してください。',true);}
  finally{if(generation===s.generation)s.pending=false;}
 }
 function sync(){if(!key)return;for(const s of Object.values(states)){if(visible(s)){el('captcha-'+s.name).hidden=false;render(s);}else{remove(s);el('captcha-'+s.name).hidden=true;}}}
 for(const [name,s] of Object.entries(states)){Object.assign(s,{name,id:null,token:'',pending:false,generation:0});el('captcha-'+name+'-retry').onclick=()=>{remove(s);render(s);};}
 if(key){const observer=new MutationObserver(sync);for(const s of Object.values(states)){observer.observe(el(s.section),{attributes:true,attributeFilter:['hidden']});observer.observe(el(s.form),{attributes:true,attributeFilter:['hidden']});}sync();}
 return {take(name){if(!key)return '';const s=states[name];if(!s.token)throw Error('安全確認が完了してから操作してください。');const token=s.token;s.token='';return token;},reset(name){if(!key)return;const s=states[name];remove(s);if(visible(s))render(s);}};
})();
