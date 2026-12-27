// Online telephone interface. The approved voice SDK loads only after explicit consent.
(()=>{'use strict';
 const d=document; if(!d.querySelector('meta[name="rona-online-call-candidate"][content="gated"]'))return;
 const t={
 ru:{call:'Звонок онлайн',title:'Звонок онлайн',desc:'Связь с голосовым помощником RONA Trade прямо из браузера.',state:'Сервис готовится к подключению',consent:'Для звонка потребуется ваше согласие на использование микрофона.',start:'Подключение пока недоступно',note:'Звонок не начнётся автоматически.',close:'Закрыть'},
 en:{call:'Call online',title:'Call online',desc:'Connect to the RONA Trade voice assistant directly in your browser.',state:'Service is being prepared',consent:'A call will require your consent to microphone access.',start:'Connection not available yet',note:'The call will never start automatically.',close:'Close'},
 zh:{call:'在线通话',title:'在线通话',desc:'直接通过浏览器联系 RONA Trade 语音助手。',state:'服务正在准备中',consent:'开始通话前需要您同意使用麦克风。',start:'暂时无法连接',note:'不会自动发起通话。',close:'关闭'},
 ar:{call:'اتصال عبر الإنترنت',title:'اتصال عبر الإنترنت',desc:'تواصل مع مساعد RONA Trade الصوتي مباشرةً من متصفحك.',state:'يجري إعداد الخدمة',consent:'يتطلب الاتصال موافقتك على استخدام الميكروفون.',start:'الاتصال غير متاح حاليًا',note:'لن تبدأ المكالمة تلقائيًا.',close:'إغلاق'}
 }[d.documentElement.lang.slice(0,2)];if(!t)return;
 const phone='<span class="rona-online-call__phone" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6.7 2.8c.7-.3 1.5 0 1.8.7l2 4.3c.3.6.1 1.4-.5 1.8l-1.6 1.2a14 14 0 0 0 4.8 4.8l1.2-1.6c.4-.6 1.2-.8 1.8-.5l4.3 2c.7.3 1 1.1.7 1.8l-.9 2.8a2.3 2.3 0 0 1-2.5 1.5C9.4 20.6 3.4 14.6 2.4 6.2a2.3 2.3 0 0 1 1.5-2.5l2.8-.9z"/></svg></span>';
 const liveText={
 ru:{consent:'Разрешаю микрофон и обработку разговора автоматизированным виртуальным оператором. Звонок может записываться.',start:'Начать звонок',end:'Завершить звонок',close:'Закрыть',note:'Связь через браузер · без регистрации'},
 en:{consent:'I agree to microphone access and processing by an automated virtual operator. Calls may be recorded.',start:'Start call',end:'Hang up',close:'Close',note:'Browser call · no registration'},
 zh:{consent:'我同意使用麦克风并由自动虚拟接线员处理通话。通话可能被录音。',start:'开始通话',end:'结束通话',close:'关闭',note:'浏览器通话 · 无需注册'},
 ar:{consent:'أوافق على استخدام الميكروفون ومعالجة المكالمة بواسطة موظف استقبال افتراضي آلي. قد يتم تسجيل المكالمة.',start:'بدء الاتصال',end:'إنهاء الاتصال',close:'إغلاق',note:'اتصال عبر المتصفح · دون تسجيل حساب'}
 }[d.documentElement.lang.slice(0,2)];
 const statuses={idle:'Ready to connect',connecting:'Connecting to operator…',active:'Connected',ended:'Call ended',error:'Connection unavailable',timeout:'Call ended'};
 const waveform=Array.from({length:27},(_,i)=>'<i style="--i:'+i+';--h:'+([9,14,24,17,36,23,49,32,60,45,24,47,63,38,53,19,45,56,30,39,22,32,17,24,13,9,6][i])+'px"></i>').join('');
 const make=kind=>{const b=d.createElement('button');b.type='button';b.className='rona-online-call rona-online-call--'+kind;b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-controls','rona-online-call-dialog');b.setAttribute('aria-expanded','false');b.innerHTML=phone+'<span>'+t.call+'</span>';return b};
 const floating=make('floating');floating.hidden=true;d.body.append(floating);
 const address=d.querySelector('body.p-contacts address.con');let inline=null;if(address){inline=make('inline');inline.hidden=true;address.append(inline)}
 const dlg=d.createElement('dialog');dlg.id='rona-online-call-dialog';dlg.className='rona-online-call-modal';dlg.dir=d.documentElement.lang.startsWith('ar')?'rtl':'ltr';dlg.dataset.availability='gated';dlg.setAttribute('aria-labelledby','rona-online-call-title');
 dlg.innerHTML='<header class="rona-online-call-modal__head"><div class="rona-online-call-modal__title"><div class="rona-online-call-modal__brand">RONA <b>TRADE</b></div><div class="rona-online-call-modal__channel">VOICE CONNECTION</div></div><button type="button" class="rona-online-call-modal__close" aria-label="'+t.close+'">×</button></header><div class="rona-online-call-modal__body"><div class="rona-online-call-modal__screen"><div class="rona-online-call-modal__badge"><i></i> ONLINE CALL</div><div class="rona-online-call-modal__orb" aria-hidden="true"><span></span><span></span><span></span>'+phone+'</div><h2 id="rona-online-call-title" lang="en">RONA Trade</h2><div class="rona-online-call-modal__state" role="status" lang="en">Ready to connect</div><div class="rona-online-call-modal__wave" aria-hidden="true">'+waveform+'</div><div class="rona-online-call-modal__clock" aria-label="Call duration" dir="ltr">00:00</div></div><label class="rona-online-call-modal__consent"><input type="checkbox" disabled><span>'+liveText.consent+'</span></label><button type="button" class="rona-online-call-modal__action" disabled><span>'+liveText.start+'</span></button><p class="rona-online-call-modal__note">'+liveText.note+'</p></div>';
 d.body.append(dlg);let opener=null,capability=null,controller=null,state='idle',diagnostic='',ticker=null,started=0;
 dlg.dataset.callState='idle';
 const consent=dlg.querySelector('input'),action=dlg.querySelector('.rona-online-call-modal__action'),stateBox=dlg.querySelector('.rona-online-call-modal__state'),clock=dlg.querySelector('.rona-online-call-modal__clock');
 const tick=()=>{const seconds=Math.floor((Date.now()-started)/1000);clock.textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')};
 const update=(label,code='')=>{stateBox.textContent=label+(code&&state==='error'?' · '+code:'');dlg.dataset.diagnostic=code};
 const enable=()=>{for(const b of [floating,inline].filter(Boolean))b.hidden=false;dlg.dataset.availability=capability.mode;consent.disabled=false;consent.checked=false;action.textContent=liveText.start;action.disabled=true;update(statuses.idle)};
 const prepare=async()=>{
  if(capability)return;
  let bearer=null;d.dispatchEvent(new CustomEvent('rona-online-call-take-test',{detail:x=>{bearer=x}}));
  try{const mod=await import('./rona-online-call-capability.mjs');capability=mod.createCapability({origin:location.origin,bearer});bearer=null;
   if(capability.mode==='gated')return;
   enable();
   const make=()=>mod.makeCallController(capability,{origin:location.origin,
    checkBrowser:()=>!window.isSecureContext?'BROWSER_SECURITY':typeof navigator.mediaDevices?.getUserMedia!=='function'?'MIC_UNAVAILABLE':null,
    onDiagnostic:code=>{diagnostic=code;update(statuses[state]||statuses.connecting,code)},
    onState:s=>{state=s;dlg.dataset.callState=s;const busy=s==='connecting'||s==='active';update(statuses[s]||statuses.connecting,s==='error'?diagnostic:'');action.textContent=busy?liveText.end:liveText.start;consent.disabled=busy||capability.mode==='closed-test';action.disabled=!busy;clearInterval(ticker);ticker=null;if(s==='connecting'){clock.textContent='00:00';started=0}if(s==='active'){started=Date.now();tick();ticker=setInterval(tick,1000)}if(!busy&&capability.mode==='public'){consent.disabled=false;consent.checked=false;controller=null}}
   });
   consent.onchange=()=>{action.disabled=!consent.checked};
   action.onclick=()=>{if(controller&&(state==='connecting'||state==='active')){void controller.stop();return}if(!consent.checked)return;controller=make();action.disabled=true;void controller.start(true)};
  }catch{bearer=null;capability={mode:'gated'}}
 };
 for(const b of [floating,inline].filter(Boolean))b.addEventListener('click',()=>{opener=b;b.setAttribute('aria-expanded','true');dlg.showModal();dlg.querySelector('button').focus();void prepare()});
 dlg.querySelector('.rona-online-call-modal__close').addEventListener('click',()=>dlg.close());
 dlg.addEventListener('close',()=>{if(controller&&['connecting','active'].includes(state))void controller.stop();opener?.setAttribute('aria-expanded','false');opener?.focus()});
 window.addEventListener('pagehide',()=>{if(controller&&['connecting','active'].includes(state))void controller.stop()});
 void prepare();
 dlg.addEventListener('click',e=>{if(e.target===dlg){const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close()}});
})();
