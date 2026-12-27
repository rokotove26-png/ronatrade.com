// Public gated default. Corrected SDK loads only after explicit consent with authorized capability.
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
 ru:{ready:'Готов к звонку',consent:'Я согласен на использование микрофона для разговора с ИИ-помощником.',start:'Начать звонок',end:'Завершить звонок',connecting:'Соединение…',active:'Разговор',ended:'Звонок завершён',error:'Не удалось соединиться',timeout:'Тест завершён по таймеру'},
 en:{ready:'Ready to call',consent:'I consent to microphone access for the AI voice assistant.',start:'Start call',end:'Hang up',connecting:'Connecting…',active:'Call active',ended:'Call ended',error:'Unable to connect',timeout:'Test timer ended'},
 zh:{ready:'可以通话',consent:'我同意使用麦克风与人工智能语音助手通话。',start:'开始通话',end:'结束通话',connecting:'正在连接…',active:'通话中',ended:'通话结束',error:'无法连接',timeout:'测试计时结束'},
 ar:{ready:'جاهز للاتصال',consent:'أوافق على استخدام الميكروفون للتحدث مع المساعد الصوتي الذكي.',start:'بدء الاتصال',end:'إنهاء الاتصال',connecting:'جارٍ الاتصال…',active:'المكالمة نشطة',ended:'انتهت المكالمة',error:'تعذر الاتصال',timeout:'انتهى مؤقت الاختبار'}
 }[d.documentElement.lang.slice(0,2)];
 const make=kind=>{const b=d.createElement('button');b.type='button';b.className='rona-online-call rona-online-call--'+kind;b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-controls','rona-online-call-dialog');b.setAttribute('aria-expanded','false');b.innerHTML=phone+'<span>'+t.call+'</span>';return b};
 const floating=make('floating');floating.hidden=true;d.body.append(floating);
 const address=d.querySelector('body.p-contacts address.con');let inline=null;if(address){inline=make('inline');inline.hidden=true;address.append(inline)}
 const dlg=d.createElement('dialog');dlg.id='rona-online-call-dialog';dlg.className='rona-online-call-modal';dlg.dir=d.documentElement.lang.startsWith('ar')?'rtl':'ltr';dlg.dataset.availability='gated';dlg.setAttribute('aria-labelledby','rona-online-call-title');
 dlg.innerHTML='<header class="rona-online-call-modal__head">'+phone+'<div class="rona-online-call-modal__title"><div class="rona-online-call-modal__brand">RONA TRADE</div><h2 id="rona-online-call-title">'+t.title+'</h2></div><button type="button" class="rona-online-call-modal__close" aria-label="'+t.close+'">×</button></header><div class="rona-online-call-modal__body"><p>'+t.desc+'</p><div class="rona-online-call-modal__state" role="status"><i aria-hidden="true"></i>'+t.state+'</div><label class="rona-online-call-modal__consent"><input type="checkbox" disabled>'+t.consent+'</label><button type="button" class="rona-online-call-modal__action" disabled>'+t.start+'</button><p class="rona-online-call-modal__note">'+t.note+'</p></div>';
 d.body.append(dlg);let opener=null,capability=null,controller=null,state='idle',diagnostic='';
 const consent=dlg.querySelector('input'),action=dlg.querySelector('.rona-online-call-modal__action'),stateBox=dlg.querySelector('.rona-online-call-modal__state');
 const update=(label,code='')=>{stateBox.textContent=label+(code?' · '+code:'');dlg.dataset.diagnostic=code};
 const enable=()=>{for(const b of [floating,inline].filter(Boolean))b.hidden=false;dlg.dataset.availability=capability.mode; if(capability.mode==='closed-test')dlg.querySelector('.rona-online-call-modal__brand').textContent='RONA TRADE · TEST';consent.disabled=false;consent.checked=false;consent.parentElement.lastChild.textContent=liveText.consent;action.textContent=liveText.start;action.disabled=true;update(liveText.ready)};
 const prepare=async()=>{
  if(capability)return;
  let bearer=null;d.dispatchEvent(new CustomEvent('rona-online-call-take-test',{detail:x=>{bearer=x}}));
  try{const mod=await import('./rona-online-call-capability.mjs');capability=mod.createCapability({origin:location.origin,bearer});bearer=null;
   if(capability.mode==='gated')return;
   enable();
   const make=()=>mod.makeCallController(capability,{origin:location.origin,
    checkBrowser:()=>!window.isSecureContext?'BROWSER_SECURITY':typeof navigator.mediaDevices?.getUserMedia!=='function'?'MIC_UNAVAILABLE':null,
    onDiagnostic:code=>{diagnostic=code;update(liveText[state]||liveText.connecting,code)},
    onState:s=>{state=s;dlg.dataset.callState=s;update(liveText[s]||liveText.connecting,s==='error'?diagnostic:'');const busy=s==='connecting'||s==='active';action.textContent=busy?liveText.end:liveText.start;consent.disabled=busy||capability.mode==='closed-test';action.disabled=!busy; if(!busy&&capability.mode==='public'){consent.disabled=false;consent.checked=false;controller=null}}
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
