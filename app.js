'use strict';
// Browser UI. Hardware state is owned by the local Node service.
const $ = (q, root=document) => root.querySelector(q);
const $$ = (q, root=document) => [...root.querySelectorAll(q)];
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons = {
  overview:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  i2c:'<path d="M5 7h14M5 17h14M8 4v6m8 4v6"/><circle cx="5" cy="7" r="2"/><circle cx="19" cy="17" r="2"/>',
  gpio:'<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4"/>',
  usb:'<path d="M12 21V3m0 0-3 3m3-3 3 3M12 16l-6-4V8m6 5 6-4V5"/><circle cx="12" cy="20" r="1.5"/><circle cx="6" cy="7" r="1.5"/><rect x="16.5" y="3" width="3" height="3"/>',
  power:'<path d="m13 2-8 12h6l-1 8 9-13h-7l1-7Z"/>',
  magnetic:'<path d="M5 3v10a7 7 0 0 0 14 0V3h-5v10a2 2 0 0 1-4 0V3H5Z"/><path d="M5 8h5m4 0h5"/>',
  sliders:'<path d="M4 7h16M4 17h16"/><circle cx="8" cy="7" r="2.5"/><circle cx="16" cy="17" r="2.5"/>',
  settings:'<path d="m9.5 3-.5 2.5-2 1-2.4-.8-2 3.5 1.9 1.7v2.2l-1.9 1.7 2 3.5 2.4-.8 2 1 .5 2.5h5l.5-2.5 2-1 2.4.8 2-3.5-1.9-1.7v-2.2l1.9-1.7-2-3.5-2.4.8-2-1-.5-2.5Z"/><circle cx="12" cy="12" r="3"/>',
  arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',
  cursor:'<path d="m5 3 14 9-7 1-3 7-4-17Z"/>',
  temp:'<path d="M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0Z"/><path d="M12 8v10"/>',
  refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 7a7 7 0 0 1 12-1l2 3M4 15l2 3a7 7 0 0 0 12-1"/>',
  edit:'<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L9 17l-4 1 1-4Z"/>',
  pause:'<path d="M8 5v14M16 5v14"/>',
  chart:'<path d="M3 4v16h18M6 14l4-5 4 3 6-7"/>',
  stop:'<path d="M12 2v9M6 5a9 9 0 1 0 12 0"/>',
  serial:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m7 9 3 3-3 3m6 0h4"/>',
  close:'<path d="M6 6l12 12M18 6 6 18"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  trash:'<path d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13M10 11v5m4-5v5"/>',
  record:'<circle cx="12" cy="12" r="6" fill="currentColor" stroke="none"/>',
  recordStop:'<rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" stroke="none"/>',
  download:'<path d="M12 3v12m0 0 5-5m-5 5-5-5M5 20h14"/>',
  upload:'<path d="M12 16V4m0 0-5 5m5-5 5 5M5 20h14"/>',
  folder:'<path d="M3 7V5a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v1"/><path d="M3 7h18a1 1 0 0 1 1 1.2l-2 10a2 2 0 0 1-2 1.8H5a2 2 0 0 1-2-2V7Z"/>',
  copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  play:'<path d="m8 5 11 7-11 7V5Z"/>',
  firmware:'<rect x="5" y="4" width="14" height="16" rx="2"/><path d="M9 4V2m6 2V2M9 22v-2m6 2v-2M5 9H3m2 6H3m18-6h-2m2 6h-2M12 8v8m0 0-3-3m3 3 3-3"/>',
  up:'<path d="m6 15 6-6 6 6"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||icons.overview}</svg>`;
let customSelectId=0;
function closeCustomSelect(wrapper,restoreFocus=false){
  if(!wrapper)return;
  wrapper.classList.remove('open','open-up');
  const trigger=$('.custom-select-trigger',wrapper),menu=$('.custom-select-menu',wrapper);
  if(trigger)trigger.setAttribute('aria-expanded','false');
  if(menu){if(menu.matches(':popover-open'))menu.hidePopover();menu.hidden=true;}
  if(restoreFocus)trigger?.focus({preventScroll:menu?.hasAttribute('popover')});
}
function positionTableSelectMenu(wrapper){
  const trigger=$('.custom-select-trigger',wrapper),menu=$('.custom-select-menu',wrapper),bounds=trigger.getBoundingClientRect();
  const margin=12,gap=6,width=Math.min(Math.max(bounds.width,150),innerWidth-margin*2);
  menu.style.width=`${width}px`;menu.style.left=`${Math.max(margin,Math.min(bounds.left,innerWidth-margin-width))}px`;
  menu.style.maxHeight='248px';
  const below=Math.max(0,innerHeight-margin-bounds.bottom-gap),above=Math.max(0,bounds.top-margin-gap);
  const desiredHeight=Math.min(248,menu.scrollHeight+menu.offsetHeight-menu.clientHeight),openUp=below<desiredHeight&&above>below;
  wrapper.classList.toggle('open-up',openUp);
  menu.style.maxHeight=`${Math.min(248,openUp?above:below)}px`;
  menu.style.top=`${openUp?bounds.top-gap-menu.getBoundingClientRect().height:bounds.bottom+gap}px`;
}
function focusCustomSelectOption(button,menu){
  if(!button)return;
  if(!menu.hasAttribute('popover')){button.focus();return;}
  // Focus only scrolls the floating list, never the table that owns the select.
  button.focus({preventScroll:true});
  const bounds=menu.getBoundingClientRect(),option=button.getBoundingClientRect(),top=bounds.top+menu.clientTop,bottom=top+menu.clientHeight;
  if(option.top<top)menu.scrollTop+=option.top-top;
  else if(option.bottom>bottom)menu.scrollTop+=option.bottom-bottom;
}
function selectLabel(select){const explicit=select.getAttribute('aria-label');if(explicit)return explicit;const label=select.id?document.querySelector(`label[for="${CSS.escape(select.id)}"]`):null;return [...(label?.childNodes||[])].filter(node=>node.nodeType===Node.TEXT_NODE).map(node=>node.textContent.trim()).filter(Boolean).join(' ')||tr("common.chooseAnOption");}
function enhanceSelects(root=document){
  $$('select:not([hidden])',root).forEach(select=>{
    if(select.closest('.custom-select'))return;
    const wrapper=document.createElement('div'),trigger=document.createElement('button'),menu=document.createElement('div'),menuId=`custom-select-${++customSelectId}`;
    wrapper.className='custom-select';select.before(wrapper);wrapper.append(select);select.classList.add('select-native');select.tabIndex=-1;select.setAttribute('aria-hidden','true');
    trigger.type='button';trigger.className='custom-select-trigger';trigger.disabled=select.disabled;trigger.setAttribute('aria-label',selectLabel(select));trigger.setAttribute('aria-haspopup','listbox');trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-controls',menuId);trigger.innerHTML=`<span class="custom-select-value"></span>${icon('down')}`;
    if(select.hasAttribute('aria-describedby'))trigger.setAttribute('aria-describedby',select.getAttribute('aria-describedby'));
    menu.className='custom-select-menu';menu.id=menuId;menu.setAttribute('role','listbox');menu.setAttribute('aria-label',selectLabel(select));menu.hidden=true;
    // A top-layer popover escapes the table's overflow clipping without moving its DOM.
    if(select.closest('.batch-table-wrap'))menu.setAttribute('popover','manual');
    let optionButtons=[];
    wrapper.append(trigger,menu);
    const sync=()=>{const selected=select.options[select.selectedIndex]||select.options[0];setText('.custom-select-value',select.id==='firmware-library'&&selected?.dataset.firmwareName?selected.dataset.firmwareName:selected?.textContent||'',trigger);optionButtons.forEach((button,index)=>{const active=index===select.selectedIndex;button.classList.toggle('selected',active);button.setAttribute('aria-selected',String(active));});};
    const open=(focusIndex=select.selectedIndex)=>{
      if(trigger.disabled||select.disabled)return;
      $$('.custom-select.open').forEach(other=>{if(other!==wrapper)closeCustomSelect(other);});
      wrapper.classList.add('open');menu.hidden=false;trigger.setAttribute('aria-expanded','true');
      if(menu.hasAttribute('popover')){menu.showPopover();positionTableSelectMenu(wrapper);}
      requestAnimationFrame(()=>{
        if(!wrapper.isConnected||!wrapper.classList.contains('open'))return;
        if(!menu.hasAttribute('popover'))wrapper.classList.toggle('open-up',menu.getBoundingClientRect().bottom>innerHeight-12&&wrapper.getBoundingClientRect().top>menu.offsetHeight+12);
        focusCustomSelectOption(optionButtons[Math.max(0,focusIndex)],menu);
      });
    };
    const choose=button=>{if(!button||button.disabled||select.disabled)return;select.selectedIndex=Number(button.dataset.optionIndex);sync();select.dispatchEvent(new Event('change',{bubbles:true}));closeCustomSelect(wrapper,true);};
    trigger.onclick=()=>wrapper.classList.contains('open')?closeCustomSelect(wrapper):open();
    trigger.onkeydown=event=>{if(['Enter',' ','ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();const target=event.key==='Home'?0:event.key==='End'?optionButtons.length-1:select.selectedIndex;open(target);}};
    select._hubRefreshOptions=()=>{
      optionButtons=[...select.options].map((option,index)=>{const button=document.createElement('button');button.type='button';button.className='custom-select-option';button.dataset.value=option.value;button.dataset.optionIndex=String(index);button.disabled=option.disabled;button.setAttribute('role','option');button.setAttribute('aria-label',option.textContent);button.innerHTML=select.id==='firmware-library'&&option.dataset.firmwareVersion?`<span class="firmware-library-option-name" title="${esc(option.dataset.firmwareName)}">${esc(option.dataset.firmwareName)}</span><span class="firmware-library-option-version">v${esc(option.dataset.firmwareVersion)}</span><i aria-hidden="true"></i>`:`<span>${esc(option.textContent)}</span><i aria-hidden="true"></i>`;return button;});
      menu.replaceChildren(...optionButtons);
    optionButtons.forEach(button=>{button.onclick=()=>choose(button);button.onkeydown=event=>{const enabled=optionButtons.filter(item=>!item.disabled),position=enabled.indexOf(button);if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();focusCustomSelectOption(enabled[(position+(event.key==='ArrowDown'?1:-1)+enabled.length)%enabled.length],menu);}else if(event.key==='Home'||event.key==='End'){event.preventDefault();focusCustomSelectOption(enabled[event.key==='Home'?0:enabled.length-1],menu);}else if(event.key==='Enter'||event.key===' '){event.preventDefault();choose(button);}else if(event.key==='Escape'){event.preventDefault();closeCustomSelect(wrapper,true);}};});
      sync();
    };
    wrapper.addEventListener('focusout',()=>requestAnimationFrame(()=>{if(!wrapper.contains(document.activeElement))closeCustomSelect(wrapper);}));select.addEventListener('change',sync);select._hubSync=sync;select._hubRefreshOptions();
  });
}
document.addEventListener('pointerdown',event=>$$('.custom-select.open').forEach(wrapper=>{if(!wrapper.contains(event.target))closeCustomSelect(wrapper);}));
document.addEventListener('scroll',event=>$$('.batch-table .custom-select.open').forEach(wrapper=>{if(!$('.custom-select-menu',wrapper).contains(event.target))closeCustomSelect(wrapper);}),true);
window.addEventListener('resize',()=>$$('.batch-table .custom-select.open').forEach(wrapper=>closeCustomSelect(wrapper,true)));
const pages = [{id:'overview',get title(){return tr("navigation.overview");},icon:'overview',en:'DEVICE OVERVIEW'},{id:'i2c',get title(){return tr("navigation.i2c");},icon:'i2c',en:'BUS WORKSPACE'},{id:'gpio',title:'GPIO',icon:'gpio',en:'DIGITAL I/O'},{id:'serial',get title(){return tr("navigation.serial");},icon:'serial',en:'SERIAL TERMINAL'},{id:'usb',get title(){return tr("navigation.usb");},icon:'usb',en:'USB POWER CONTROL'},{id:'power',get title(){return tr("navigation.power");},icon:'power',en:'ADJUSTABLE POWER'},{id:'magnetic',get title(){return tr("navigation.magnetic");},icon:'magnetic',en:'MAGNETIC POWER'},{id:'firmware',get title(){return tr("navigation.firmware");},icon:'firmware',en:'FIRMWARE UPDATE',topbar:true}];
const VADJ_PIN = 17;
const GPIO_SELECTION_KEY = 'hub-studio-gpio-pins:';
const VOLTAGE_PRESETS = [1.8,2.5,3.3,4.2];
const MAX_DCDC_CURRENT_MA = 2000;
const MAX_RECORDING_DURATION_SECONDS = 120;
const RECORDING_DURATION_SNAP_POINTS = [15,30,60,90,120];
const RECORDING_SNAP_DISTANCE_SECONDS = 2;
const BULK_OUTPUT_SUCCESS = {
  get ["ports.allOn"](){return msg("common.all3UsbPowerOutputsAreOn");},
  get ["ports.allOff"](){return msg("common.all3UsbPowerOutputsAreOff");},
  get ["outputs.allOn"](){return msg("common.all7PowerOutputsAreOn");},
  get ["outputs.allOff"](){return msg("common.all7PowerOutputsAreOff");},
  get ["magnetic.allOn"](){return msg("common.all3MagneticPowerOutputsAreOn");},
  get ["magnetic.allOff"](){return msg("common.all3MagneticPowerOutputsAreOff");}
};
function normalizeDcdcCurrentLimit(value){return Math.min(MAX_DCDC_CURRENT_MA,Math.max(100,Number(value)||1000));}
function storedGpioPins(deviceId){
  try{const raw=localStorage.getItem(GPIO_SELECTION_KEY+deviceId);if(raw===null)return null;const pins=JSON.parse(raw);return Array.isArray(pins)?[...new Set(pins.filter(pin=>Number.isInteger(pin)&&pin>=0&&pin<=7))].sort((a,b)=>a-b):null;}
  catch{return null;}
}
function rememberGpioPins(deviceId,session){
  session.gpioSelectionSaved=true;
  try{localStorage.setItem(GPIO_SELECTION_KEY+deviceId,JSON.stringify(session.configuredGpio));}catch{}
}
function createChartRecording(){return {duration:30,active:false,startedAt:0,endsAt:0,completedAt:0,samples:[],sourceLabel:'',deviceName:''};}
function createDeviceState(connected=false){const s={
  available:false,connected,offlineCached:false,connectionEpoch:0,protocolVersion:null,firmwareVersion:null,pendingOutputs:new Map(), page:'overview',selectedCad:null,selectedPin:null,selectedPins:[],configuredGpio:[],gpioSelectionSaved:false,focusCadOnReady:null,
  usb:[2,3,4].map(id=>({id,on:false,overcurrent:false,v:0,a:0,w:0,paused:false,smoothing:false,timestamp:0,receivedAt:0,dataStale:false,recoveredAt:0,chartTimeOffset:0,chartTimestamp:0,chartIntervalMs:1,chartResumePending:false,samples:[],view:null,recording:createChartRecording()})), calibratingPorts:false,
  magnetic:[false,false,false], supply:{on:false,target:1.3,draft:1.3,voltage:0,current:0,power:0,limit:1000,draftLimit:1000,draftDirty:false,applying:false,shortCircuit:false,timestamp:0,receivedAt:0,dataStale:false,recoveredAt:0,chartTimeOffset:0,chartTimestamp:0,chartIntervalMs:1,chartResumePending:false,samples:[],view:null,recording:createChartRecording()},
  gpio:Array.from({length:8},()=>({mode:'Input',high:false,pull:'Pull-down'})),
  i2c:{bus:'I2C0',roles:{I2C0:'master',I2C1:'master'},
    // Keep the current-role API while storing the selection independently per bus.
    get role(){return this.roles[this.bus];},set role(value){this.roles[this.bus]=value;},
    slaves:{I2C0:{active:false,address:null,width:'1',busy:false,loaded:false,mappingDirty:false,memorySynced:false,dropped:0,nextId:2,nextGroupId:0,openGroupId:null,mappings:[{id:1,offset:'00',length:'1',data:'FF'}],events:[]},I2C1:{active:false,address:null,width:'1',busy:false,loaded:false,mappingDirty:false,memorySynced:false,dropped:0,nextId:2,nextGroupId:0,openGroupId:null,mappings:[{id:1,offset:'00',length:'1',data:'FF'}],events:[]}},clocks:{I2C0:'400 kHz',I2C1:'400 kHz'},clockApplying:false,mode:'register',start:'10',end:'EE',reserved:false,address:null,found:[],scanned:false,scanning:false,register:'00',width:'8',length:8,write:'00 10 FF 2A',result:msg("common.waitingForTransfer"),memory:{},epoch:0,batchRegisterWidth:'1',batchBusy:false,batchSummary:msg("common.notRunYet"),batchNextId:2,batchRows:[{id:1,direction:'read',address:'00',dataType:'1',length:1,write:'',status:null,readData:[]}]},
  serial:{openRoutes:{},busy:false,port:'VCOM',baudRates:{VCOM:'115200',UART3:'115200',UART4:'115200',UART6:'115200'},settingsByRoute:{},debugByRoute:{},format:'text',ending:'LF',draft:'',hexDraft:'',inputModeByRoute:{},linesByRoute:{},terminalDataByRoute:{},terminalDataSizes:{},terminalWritesByRoute:{},scriptUpload:{active:false,phase:'idle',name:'',progress:0,message:''},ports:{}},
  // The USB page has one selector shared by its three port charts, while the
  // adjustable-power page keeps its own selector.  They must live in the
  // device session so changing pages (or devices) does not leak the choice.
  logs:[],tick:0,usbChartMetric:'power',supplyChartMetric:'power',firmware:{pending:false,requested:false,file:null,libraryId:'',selectionId:0,version:'',protocolVersion:'',inspecting:false,phase:'idle',transferred:0,size:0,error:''}
};
  // Keep the old state.chartMetric API for integrations that seed a session,
  // while routing writes to the page that is currently visible.
  Object.defineProperty(s,'chartMetric',{enumerable:false,get(){return this.page==='power'?this.supplyChartMetric:this.usbChartMetric;},set(value){if(typeof value!=='string')return;if(this.page==='power')this.supplyChartMetric=value;else this.usbChartMetric=value;}});
  if(!connected){s.usb.forEach(p=>p.on=false);s.magnetic.fill(false);s.supply.on=false;s.gpio.forEach(p=>p.high=false);}
  return s;
}
const waitingSession=createDeviceState(false);
const waitingDevice={id:'waiting-for-hub',get name(){return tr("common.waitingForHub");},get serial(){return tr("common.theLocalServiceIsDiscoveringDevices");},session:waitingSession,placeholder:true};
const devices = [waitingDevice];
let activeDeviceId=devices[0].id;
let state=devices[0].session;
let pendingPowerOffDeviceId=null;
let pendingUsbCalibrationDeviceId=null;
let connectionPending=null;
let renameTargetId=null;
let overviewCache=null;
let serialTerminal=null;
let serialSavedCommands=[],serialCommandsSaving=false;
let appInfo=null;
const firmwareLibrary={files:[],loading:false,error:'',opening:false,folderError:''};
let firmwareLibraryRequest=null;
// Reconnection events can arrive before the debounced device snapshot.
const firmwareReconnectedDevices=new Set();
const pendingBulkActions=new Map();
let bulkOutputReport=null;
let toastTimer;
let toastMessage='';
function toast(message){toastMessage=message;$('#toast').textContent=message;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3200);}
const backend=window.hubClient;
const CHART_METRICS=window.HubChart.metrics;
// Samples are kept as {t,v,a,w} records so the chart can switch between the
// power, voltage and current series without re-deriving anything. The curves only
// ever show two minutes, so the buffer holds a little more than that at the ~59 Hz
// the port channel runs at; trimming happens in chunks because splicing one element
// off the front of a 7000-entry array on every sample would cost more than the
// sampling does.
const CHART_WINDOW_MAX_S=120;
const CHART_HISTORY_MS=CHART_WINDOW_MAX_S*1000;
// The count cap below is only a backstop: the poll cadence drifts with the Windows
// timer quantum, so capping by sample count alone let the retained history stretch
// well past the 120 s window (observed at ~148 s) and the chart could be panned
// back that far. Trims run in time batches so the splice doesn't fire per sample.
// The retained depth oscillates between HISTORY+MARGIN and HISTORY+2×MARGIN —
// deliberately *above* the 120 s view: if the depth dips below 120 s the zoom-out
// clamp shrinks the span to match, and the leftmost "120 s" axis tick flickers in
// and out of the window depending on where the trim last stopped.
const CHART_TRIM_MARGIN_MS=200;
const CHART_HISTORY_LIMIT=CHART_WINDOW_MAX_S*64;
const CHART_TRIM_CHUNK=256;
// The numeric readouts are for reading, not for watching: they refresh once a
// second while the curve underneath them runs at full rate.
const READOUT_INTERVAL_MS=1000;
const MEASUREMENT_STALE_MS=3000;
function measurementFresh(target,now=Date.now()){return !!target.receivedAt&&now-target.receivedAt<MEASUREMENT_STALE_MS;}
function measurementValue(target,value){return measurementFresh(target)?value:'—';}
function measurementLabel(target){return target.id?`USB ${target.id}`:tr('navigation.power');}
function measurementNeedsNotice(target){return state.connected&&serviceConnected&&!measurementFresh(target);}
function measurementStatus(target,now=Date.now()){
  if(!state.connected||!serviceConnected)return tr('telemetry.offline');
  if(!target.receivedAt)return tr('telemetry.waiting');
  if(!measurementFresh(target,now))return tr('telemetry.stale');
  return now-(target.recoveredAt||0)<5000?tr('telemetry.recovered'):tr('telemetry.live');
}
function measurementUpdatedText(target){return target.receivedAt?tr('telemetry.updatedAt',{time:new Date(target.receivedAt).toLocaleTimeString(HubI18n.getLanguage(),{hour12:false})}):'';}
function measurementHealthMarkup(key,target){return `<p class="measurement-health ${state.connected&&target.receivedAt&&!measurementFresh(target)?'stale':''}" data-measurement-health="${key}"${measurementNeedsNotice(target)?'':' hidden'}><span data-measurement-state role="status">${esc(measurementStatus(target))}</span><time data-measurement-updated${target.receivedAt?` datetime="${new Date(target.receivedAt).toISOString()}"`:''}>${esc(measurementUpdatedText(target))}</time></p>`;}
function syncMeasurementHealth(){
  $$('[data-measurement-health]').forEach(root=>{
    const entry=recordingTarget(root.dataset.measurementHealth);if(!entry)return;
    const target=entry.target,updated=$('[data-measurement-updated]',root);
    root.hidden=!measurementNeedsNotice(target);
    if(root.hidden)return;
    setText('[data-measurement-state]',measurementStatus(target),root);
    root.classList.toggle('stale',!!state.connected&&!!target.receivedAt&&!measurementFresh(target));
    if(updated){updated.textContent=measurementUpdatedText(target);if(target.receivedAt)updated.dateTime=new Date(target.receivedAt).toISOString();else updated.removeAttribute('datetime');}
  });
}
function tickMeasurementHealth(){
  let changed=false;
  for(const device of devices){if(!device.session.connected)continue;for(const target of [...device.session.usb,device.session.supply]){
    if(!target.receivedAt||measurementFresh(target)||target.dataStale)continue;
    target.dataStale=true;changed=true;log(msg('telemetry.channelStale',{channel:measurementLabel(target)}),'WARN',device.id);
  }}
  if(changed)updateLivePage();else syncMeasurementHealth();
}
function totalPowerText(){return state.connected&&[...state.usb.filter(port=>port.on),...(state.supply.on?[state.supply]:[])].some(target=>!measurementFresh(target))?'—':totalPower().toFixed(2);}
let serviceConnected=false;
let serviceStatusMessage=null;
let serviceReconnectPending=false;
function pushSample(target,sample,{deviceId,receivedAt=Date.now()}={}){
  if(!sample.t)return;
  // Firmware uptime only resets when the board restarts, not on a software reconnect.
  // An expected reconnect resumes the chart clock below; an unexplained rollback
  // starts a fresh series. Keep raw firmware time for deduplication and CSV export.
  if(target.timestamp&&sample.t<target.timestamp&&!target.chartResumePending){target.samples.length=0;target.timestamp=0;target.chartTimestamp=0;target.chartTimeOffset=0;target.chartIntervalMs=1;}
  if(target.timestamp===sample.t)return;
  const recovered=target.dataStale||(target.receivedAt&&receivedAt-target.receivedAt>=MEASUREMENT_STALE_MS);
  target.receivedAt=receivedAt;target.dataStale=false;
  if(recovered){target.chartResumePending=true;target.recoveredAt=Date.now();if(deviceId)log(msg('telemetry.channelRecovered',{channel:measurementLabel(target)}),'INFO',deviceId);}
  target.timestamp=sample.t;
  captureRecordingSample(target,sample);
  appendChartSample(target,sample);
}
function appendChartSample(target,sample){
  // Keep disabled outputs out of chart history while raw readings/recordings
  // continue updating. Re-enable through the same clock handling as a pause.
  if(!target.on||target.paused){target.chartResumePending=true;return;}
  const last=target.samples.at(-1),previousDeviceTime=target.chartTimestamp||(last?last.t+(target.chartTimeOffset||0):0);
  if(last&&sample.t===previousDeviceTime)return;
  // Resume with one normal sample interval. Waiting while paused/disconnected is
  // excluded from the chart clock, so it cannot become a fabricated long segment.
  if(last&&target.chartResumePending)target.chartTimeOffset=sample.t-last.t-(target.chartIntervalMs||1);
  const chartSample={...sample,t:sample.t-(target.chartTimeOffset||0)};
  if(last&&!target.chartResumePending){const interval=chartSample.t-last.t;if(interval>0&&interval<MEASUREMENT_STALE_MS)target.chartIntervalMs=interval;}
  target.chartResumePending=false;target.chartTimestamp=sample.t;
  target.samples.push(chartSample);
  if(target.samples.length>CHART_HISTORY_LIMIT+CHART_TRIM_CHUNK)target.samples.splice(0,target.samples.length-CHART_HISTORY_LIMIT);
  const keepFrom=chartSample.t-CHART_HISTORY_MS-CHART_TRIM_MARGIN_MS;
  if(target.samples[0]&&target.samples[0].t<keepFrom-CHART_TRIM_MARGIN_MS){
    let stale=0;while(stale<target.samples.length&&target.samples[stale].t<keepFrom)stale+=1;
    if(stale)target.samples.splice(0,stale);
  }
}
function setUsbChartPaused(port,paused){
  port.paused=paused;
  if(paused){port.chartResumePending=true;return;}
  // Only the most recent measurement is retained while paused; resume immediately
  // without replaying any of the measurements received during the pause.
  if(port.timestamp)appendChartSample(port,{t:port.timestamp,v:port.v,a:port.a,w:port.w});
}
// Telemetry arrives ~59 times a second. Unpaused samples are recorded immediately,
// but the two consumers are paced separately: the canvases repaint on the next
// animation frame, and the numeric readouts refresh once a second — a value that
// changes 59 times a second is unreadable, and updating it was most of the per-frame
// DOM work.
let chartFrame=0;
let readoutTimer=0;
let recordingTimer=0;
function scheduleLiveUpdate(){
  if(!chartFrame)chartFrame=requestAnimationFrame(()=>{chartFrame=0;updateLiveCharts();});
  if(readoutTimer)return;
  readoutTimer=setTimeout(()=>{readoutTimer=0;updateLivePage();},READOUT_INTERVAL_MS);
}
function applyTelemetry(detail){
  const device=devices.find(item=>item.id===detail.deviceId);if(!device)return;
  const s=device.session;
  // Only the measurements travel on this channel. `enabled` and `overcurrent` stay
  // on the snapshot path: they decide how the page is *laid out* (switch position,
  // latched-fault banner), the service emits a snapshot within ~500ms of either one
  // moving, and applying them here would make the snapshot look unchanged and skip
  // the required re-render.
  for(const sample of detail.ports||[]){const port=s.usb[sample.port];if(!port)continue;port.v=(sample.voltageMv||0)/1000;port.a=(sample.currentMa||0)/1000;port.w=(sample.powerMw||0)/1000;pushSample(port,{t:sample.timestampMs,v:port.v,a:port.a,w:port.w},{deviceId:detail.deviceId,receivedAt:detail.receivedAt??Date.now()});}
  const dcdc=detail.dcdc;
  if(dcdc){s.supply.voltage=(dcdc.voltageMv||0)/1000;s.supply.current=dcdc.currentMa||0;s.supply.power=(dcdc.powerMw||0)/1000;s.supply.target=(dcdc.targetMv||1300)/1000;s.supply.limit=normalizeDcdcCurrentLimit(dcdc.maxCurrentMa);if(!s.supply.draftDirty&&!s.supply.applying){s.supply.draft=s.supply.target;s.supply.draftLimit=s.supply.limit;}pushSample(s.supply,{t:dcdc.timestampMs,v:s.supply.voltage,a:s.supply.current/1000,w:s.supply.power},{deviceId:detail.deviceId,receivedAt:detail.receivedAt??Date.now()});}
  if(device.id!==activeDeviceId)return;
  scheduleLiveUpdate();
}
function syncBackendDevice(remote,local){
  local.session.offlineCached=false;
  const s=local.session,wasConnected=s.connected;s.available=!!remote.available;s.connected=!!remote.connected;s.reconnecting=!!remote.reconnecting;s.protocolVersion=remote.protocolVersion??null;s.firmwareVersion=remote.firmwareVersion??null;if(!wasConnected&&s.connected){s.firmware.requested=false;if(s.firmware.phase!=='reconnected')s.firmware.phase='idle';}local.name=remote.name||local.name;local.serial=remote.serial||local.serial;
  if(wasConnected&&!s.connected)resetDisconnectedSession(local);
  if(!s.connected)s.pendingOutputs.clear();
  if(s.connected&&firmwareReconnectedDevices.delete(remote.id)){s.firmware.phase='reconnected';s.firmware.requested=false;s.firmware.error='';}
  for(const sample of remote.ports||[]){const port=s.usb[sample.port];if(!port)continue;port.on=!!sample.enabled;port.overcurrent=!!sample.overcurrent;port.v=(sample.voltageMv||0)/1000;port.a=(sample.currentMa||0)/1000;port.w=(sample.powerMw||0)/1000;if(s.connected)pushSample(port,{t:sample.timestampMs,v:port.v,a:port.a,w:port.w},{deviceId:remote.id,receivedAt:remote.measurementUpdatedAt?.ports??0});}
  s.magnetic=[0,1,2].map(channel=>!!remote.magnetic?.find(item=>item.channel===channel)?.enabled);
  if(remote.dcdc){s.supply.on=!!remote.dcdc.enabled;s.supply.target=(remote.dcdc.targetMv||1300)/1000;s.supply.voltage=(remote.dcdc.voltageMv||0)/1000;s.supply.current=remote.dcdc.currentMa||0;s.supply.power=(remote.dcdc.powerMw||0)/1000;s.supply.limit=normalizeDcdcCurrentLimit(remote.dcdc.maxCurrentMa);s.supply.shortCircuit=!!remote.dcdc.shortCircuit;if(!s.supply.draftDirty&&!s.supply.applying){s.supply.draft=s.supply.target;s.supply.draftLimit=s.supply.limit;}if(s.connected)pushSample(s.supply,{t:remote.dcdc.timestampMs,v:s.supply.voltage,a:s.supply.current/1000,w:s.supply.power},{deviceId:remote.id,receivedAt:remote.measurementUpdatedAt?.dcdc??0});}
  for(const pin of remote.gpio||[]){if(!s.gpio[pin.pin]||s.gpio[pin.pin].pending)continue;s.gpio[pin.pin].mode=pin.mode===1?'Output':'Input';s.gpio[pin.pin].high=!!pin.level;s.gpio[pin.pin].pull=['Pull-down','Pull-up','Floating'][pin.pull]||'Pull-down';}
  if(s.connected&&!s.gpioSelectionSaved){
    const configured=(remote.gpio||[]).filter(pin=>pin.pin>=0&&pin.pin<=7&&(pin.mode===1||pin.pull===1||pin.pull===2)).map(pin=>pin.pin);
    if(configured.length){s.configuredGpio=[...new Set(configured)].sort((a,b)=>a-b);rememberGpioPins(remote.id,s);}
  }
  s.serial.ports=remote.serialPorts||{};
  s.serial.openRoutes=Object.fromEntries((remote.serialOpenRoutes||[]).map(route=>[route,true]));
  s.lastError=remote.lastError||null;
}
function resetDisconnectedSession(device){
  const s=device.session;s.pendingOutputs.clear();s.connectionEpoch=(s.connectionEpoch||0)+1;
  s.i2c.epoch+=1;s.i2c.scanning=false;s.i2c.batchBusy=false;s.i2c.batchRequestId=(s.i2c.batchRequestId||0)+1;
  for(const slave of Object.values(s.i2c.slaves)){slave.active=false;slave.busy=false;slave.syncing=false;slave.loaded=false;slave.polling=false;slave.mappingDirty=true;slave.memorySynced=false;slave.memoryRevision=(slave.memoryRevision||0)+1;}
  for(const route of Object.keys(s.serial.debugByRoute||{}))stopSerialDebug(s,route);
  s.serial.openRoutes={};s.serial.busy=false;
  let interrupted=false;
  for(const target of [...s.usb,s.supply]){target.chartResumePending=true;if(target.recording.active){target.recording.active=false;target.recording.completedAt=Date.now();interrupted=true;}}
  if(interrupted)log(msg('session.recordingInterrupted'),'WARN',device.id);
  stopRecordingTimerIfIdle();
}
function retainOfflineDevice(device){
  const s=device.session;if(s.offlineCached)return;
  s.available=false;s.connected=false;s.reconnecting=false;s.offlineCached=true;resetDisconnectedSession(device);
}
function applyBackendSnapshot(snapshot){
  const previousActiveId=activeDeviceId,previousPage=state.page,previousConnected=!!state.connected,previousAvailable=!!state.available,previousStructure=renderStructure(state);
  const previousGpio=state.gpio.map(pin=>[pin.mode,pin.pull]);
  const remoteDevices=Array.isArray(snapshot.devices)?snapshot.devices.filter(remote=>remote?.id&&remote.available!==false):[];
  const reconciled=[];
  for(const remote of remoteDevices){let local=devices.find(device=>device.id===remote.id);if(!local){const session=createDeviceState(false),saved=storedGpioPins(remote.id);if(saved!==null){session.configuredGpio=saved;session.gpioSelectionSaved=true;}local={id:remote.id,name:remote.name,serial:remote.serial,session};}syncBackendDevice(remote,local);reconciled.push(local);}
  // Physical presence and the browser session have different lifetimes. Keep
  // recordings, serial buffers and drafts reachable until explicitly cleared.
  for(const device of devices)if(!device.placeholder&&!reconciled.includes(device)){retainOfflineDevice(device);reconciled.push(device);}
  if(!reconciled.length)reconciled.push(waitingDevice);
  devices.splice(0,devices.length,...reconciled);
  if(connectionPending&&!devices.some(device=>device.id===connectionPending.deviceId&&device.session.available))connectionPending=null;
  if(!devices.some(device=>device.id===activeDeviceId)){activeDeviceId=devices.find(device=>device.session.connected)?.id||devices[0]?.id||'waiting-for-hub';}
  state=activeDevice()?.session||waitingSession;
  const activeDeviceChanged=previousActiveId!==activeDeviceId;
  if(activeDeviceChanged)state.page=previousPage;
  const forceRender=activeDeviceChanged||previousConnected!==state.connected||previousAvailable!==state.available||previousStructure!==renderStructure(state);
  refreshFromBackend(forceRender);
  if(!forceRender&&state.page==='gpio')state.gpio.forEach((pin,index)=>{if(pin.mode!==previousGpio[index]?.[0]||pin.pull!==previousGpio[index]?.[1])refreshGpioCard(index);});
}
function renderStructure(session){return JSON.stringify({portFaults:session.usb.map(port=>port.overcurrent),dcdcFault:session.supply.shortCircuit,serialOpenRoutes:session.serial.openRoutes,protocolVersion:session.protocolVersion,firmwareVersion:session.firmwareVersion});}
function refreshFromBackend(forceRender=false){
  renderDeviceChrome();
  if(forceRender){
    const viewer=$('#cad-viewer');
    if(state.page==='overview'&&viewer){
      syncOfflineSessionNotice();
      selectCadPort(state.selectedCad);
      viewer._hubViewer?.select(state.selectedCad);
      viewer._hubViewer?.selectPins?.(state.selectedPins||[]);
      applyPendingCadFocus(viewer);
      updateLivePage();
      return;
    }
    render();return;
  }
  updateLivePage();if(state.page==='serial')updateSerialWorkspace();
}
async function sendCommand(action,payload={},successMessage=''){
  if(!state.connected)throw new Error(tr("common.deviceDisconnected"));
  try{const response=await backend.command(activeDeviceId,action,payload);if(successMessage){log(successMessage,'SYSTEM');toast(successMessage);}return response.result;}
  catch(error){log(error.message,'ERROR');toast(error.message);throw error;}
}
function bulkOutputControl(scope,variant=''){
  const pending=pendingBulkActions.get(activeDeviceId)||'';
  const enabled=state.connected&&(scope==='ports'?state.usb.some(port=>port.on):state.magnetic.some(Boolean));
  // Keep the submitted action visible until its command finishes, even if a snapshot arrives first.
  const action=pending.startsWith(`${scope}.`)?pending:`${scope}.${enabled?'allOff':'allOn'}`;
  const turningOff=action.endsWith('.allOff'),busy=pending===action,blocked=!serviceConnected||!state.connected||Boolean(pending)||(scope==='ports'&&state.calibratingPorts);
  const onLabel=tr(variant==='overview'?'usb.enableAllPorts':'common.enableAll'),offLabel=tr(variant==='overview'?'usb.disableAllPorts':'common.disableAll');
  const label=turningOff?offLabel:onLabel;
  const className=`connection overview-connection bulk-output-toggle ${serviceConnected&&state.connected?(turningOff?'connected':'ready'):''}`;
  // Both labels share a grid cell so their maximum width is reserved in every state.
  const content=`${icon('stop')}<span class="bulk-output-label" aria-hidden="true"><span${turningOff?' class="inactive"':''}>${esc(onLabel)}</span><span${turningOff?'':' class="inactive"'}>${esc(offLabel)}</span></span>`;
  return {action,busy,blocked,className,content,label};
}
function bulkOutputToggle(scope,variant=''){
  const control=bulkOutputControl(scope,variant),id=variant==='overview'?'overview-output-toggle':scope==='ports'?'usb-output-toggle':'mag-output-toggle';
  return `<button type="button" id="${id}" class="${control.className}" data-bulk-toggle="${scope}" data-bulk-variant="${variant}" data-bulk-control="${control.action}" data-bulk-action="${control.action}" aria-label="${esc(control.label)}" aria-busy="${control.busy}"${control.blocked?' disabled':''}>${control.content}</button>`;
}
function syncBulkOutputControls(){
  $$('[data-bulk-toggle]').forEach(button=>{
    const control=bulkOutputControl(button.dataset.bulkToggle,button.dataset.bulkVariant);
    button.className=control.className;button.dataset.bulkControl=control.action;button.dataset.bulkAction=control.action;
    button.disabled=control.blocked;button.setAttribute('aria-busy',String(control.busy));button.setAttribute('aria-label',control.label);button.innerHTML=control.content;
  });
  const calibration=$('#usb-calibrate');
  if(calibration)calibration.disabled=!serviceConnected||!state.connected||state.calibratingPorts||pendingBulkActions.has(activeDeviceId);
}
async function runBulkOutputAction(deviceId,action){
  const device=devices.find(item=>item.id===deviceId),message=BULK_OUTPUT_SUCCESS[action];
  if(!serviceConnected||!device?.session.connected||!message||pendingBulkActions.has(deviceId)||(action.startsWith('ports.')&&device.session.calibratingPorts))return;
  pendingBulkActions.set(deviceId,action);if(deviceId===activeDeviceId)syncBulkOutputControls();
  try{const response=await backend.command(deviceId,action,{});if(action.endsWith('.allOff'))showBulkOutputReport(device,action,response.result?.outputResults);else{log(message,'SYSTEM',deviceId);toast(`${device.name}：${message}`);}}
  catch(error){if(action.endsWith('.allOff'))showBulkOutputReport(device,action,[],error.message);else{log(error.message,'ERROR',deviceId);toast(error.message);}}
  finally{pendingBulkActions.delete(deviceId);if(deviceId===activeDeviceId)syncBulkOutputControls();}
}
function bulkOutputName(output){return output.kind==='ports'?`USB ${output.index+2}`:output.kind==='magnetic'?msg('common.magneticValue',{value1:output.index+1}):msg('navigation.power');}
function bulkOutputStatus(output){return msg(output.status==='confirmed_off'?'outputs.confirmedOff':output.status==='failed'?'outputs.failed':'outputs.unknown');}
function bulkOutputDetail(output){return output.reason==='still_enabled'?msg('outputs.stillEnabled'):output.reason==='missing_state'?msg('outputs.missingState'):output.reason==='rejected'?msg('outputs.rejected'):output.status==='unknown'?msg('outputs.unconfirmed'):'';}
function renderBulkOutputReport(){
  if(!bulkOutputReport)return;
  const report=bulkOutputReport,counts={confirmed_off:0,failed:0,unknown:0};report.outputs.forEach(output=>counts[output.status]++);
  $('#output-result-title').textContent=tr('outputs.reportTitle',{name:report.name});
  $('#output-result-description').textContent=tr('outputs.reportDescription',{serial:report.serial});
  $('#output-result-summary').textContent=tr('outputs.summary',{confirmed:counts.confirmed_off,failed:counts.failed,unknown:counts.unknown});
  $('#output-result-list').innerHTML=report.outputs.map(output=>`<div><dt>${esc(bulkOutputName(output))}</dt><dd><strong>${esc(bulkOutputStatus(output))}</strong>${bulkOutputDetail(output)?`<span>${esc(bulkOutputDetail(output))}</span>`:''}${output.error?`<span>${esc(output.error)}</span>`:''}</dd></div>`).join('');
}
function showBulkOutputReport(device,action,results=[],error=''){
  const expected=[];
  if(action!=='magnetic.allOff')for(let index=0;index<3;index++)expected.push({kind:'ports',index});
  if(action!=='ports.allOff')for(let index=0;index<3;index++)expected.push({kind:'magnetic',index});
  if(action==='outputs.allOff')expected.push({kind:'dcdc',index:0});
  const outputs=expected.map(output=>{const result=Array.isArray(results)&&results.find(item=>item.kind===output.kind&&item.index===output.index);return result&&['confirmed_off','failed','unknown'].includes(result.status)?{...result,...output}:{...output,status:'unknown',reason:'unconfirmed',error};});
  bulkOutputReport={name:device.name,serial:device.serial,outputs};
  for(const output of outputs)log(msg('outputs.resultLog',{output:bulkOutputName(output),status:bulkOutputStatus(output),detail:bulkOutputDetail(output),error:output.error?` · ${output.error}`:''}),output.status==='confirmed_off'?'SYSTEM':'ERROR',device.id);
  renderBulkOutputReport();
  const dialog=$('#output-result-dialog');if(!dialog.open)dialog.showModal();$('#output-result-summary').focus();
}
function log(message,type='INFO',deviceId=activeDeviceId){const d=devices.find(d=>d.id===deviceId);if(!d)return;const s=d.session;s.logs.unshift({time:new Date().toLocaleTimeString(HubI18n.getLanguage(),{hour12:false}),message,type,deviceId});s.logs=s.logs.slice(0,80);if(deviceId===activeDeviceId){renderLogs();updateActivity();}}
const disabled=()=>state.connected?'':' disabled';
function isOn(id){if(!state.connected)return false;if(id.startsWith('usb'))return state.usb.find(p=>p.id===Number(id.slice(3)))?.on; if(id==='power')return state.supply.on;if(id==='magnetic')return state.magnetic.some(Boolean);return true;}
function supplyCurrent(){return state.supply.current/1000;}
function supplyVoltage(){return state.supply.voltage;}
function totalPower(){if(!state.connected)return 0;return state.usb.reduce((sum,p)=>sum+(p.on?p.w:0),0)+(state.supply.on?state.supply.power:0);}
const activeOutputs=()=>state.connected?state.usb.filter(p=>p.on).length+state.magnetic.filter(Boolean).length+Number(state.supply.on):0;
// Pending intent only affects the switch. Measurements and status labels keep
// reporting device state, and old polling snapshots cannot undo a local click.
function outputSwitchView(id,on,blocked=false){
  const operation=state.pendingOutputs.get(id),pending=!!operation;
  const calibrationBlocked=state.calibratingPorts&&id.startsWith('usb');
  const disabled=!serviceConnected||!state.connected||blocked||pending||calibrationBlocked;
  return {on:!!(serviceConnected&&state.connected&&(blocked?on:operation?.enabled??on)),pending,disabled,blocked:disabled||(id==='power'&&state.supply.applying)};
}
function switchButton(id,on,label,extra=''){const view=outputSwitchView(id,on,extra.includes('disabled'));return `<button class="switch ${view.on?'on':''} ${view.pending?'pending':''}" role="switch" aria-checked="${view.on}" aria-busy="${view.pending}" aria-disabled="${view.blocked}" aria-label="${label}" data-toggle="${id}" ${view.disabled?'disabled':''}></button>`;}
function statusTag(on,onText=tr("common.powerOn"),offText=tr("common.off")){return `<span class="tag ${on?'':'off'}">${on?onText:offText}</span>`;}
function setText(selector,value,root=document){const element=$(selector,root);if(element)element.textContent=String(value);}
function setStatusTag(element,on,onText=tr("common.powerOn"),offText=tr("common.off"),warning=false){if(!element)return;element.classList.toggle('off',!on&&!warning);element.classList.toggle('warn',warning);element.textContent=warning?tr("common.faultLocked"):on?onText:offText;}
function supplyApplyView(){const disabled=!serviceConnected||!state.connected||!state.supply.on||state.supply.shortCircuit;return {disabled,blocked:disabled||state.supply.applying||state.pendingOutputs.has('power')};}
function updateOutputSwitch(id,on,blocked=false){const view=outputSwitchView(id,on,blocked);$$(`[data-toggle="${id}"]`).forEach(element=>{element.classList.toggle('on',view.on);element.classList.toggle('pending',view.pending);element.setAttribute('aria-checked',String(view.on));element.setAttribute('aria-busy',String(view.pending));element.setAttribute('aria-disabled',String(view.blocked));element.disabled=view.disabled;});if(id==='power'){
  // Short parameter writes and switch requests use logical locks so neither
  // control flashes or changes cursor. Their handlers enforce the same locks.
  const apply=$('#apply-supply'),applyView=supplyApplyView();
  if(apply){apply.disabled=applyView.disabled;apply.setAttribute('aria-disabled',String(applyView.blocked));apply.setAttribute('aria-busy',String(state.supply.applying));}
  syncCadVoltagePresets();
}}
function updateLivePage(){
  setText('#total-power',totalPowerText());setText('#active-outputs',activeOutputs());
  syncMeasurementHealth();
  if(state.page==='overview')updateCadInspectorLive();
  if(state.page==='usb')state.usb.forEach(port=>{const root=$(`[data-usb-card="${port.id}"]`);if(!root)return;const on=state.connected&&port.on,fault=state.connected&&port.overcurrent;setStatusTag($('[data-live-status]',root),on,tr("common.powerOn"),tr("common.off"),fault);setText('[data-live-power]',on?measurementValue(port,port.w.toFixed(2)):'0.00',root);setText('[data-live-voltage]',on?measurementValue(port,port.v.toFixed(2)):'0.00',root);setText('[data-live-current]',on?measurementValue(port,Math.round(port.a*1000)):0,root);updateOutputSwitch('usb'+port.id,on,fault);});
  if(state.page==='power'){const supply=state.supply,on=state.connected&&supply.on,fault=state.connected&&supply.shortCircuit;setStatusTag($('[data-supply-status]'),on,tr("common.outputOn"),tr("common.outputOff"),fault);setText('[data-supply-voltage]',on?measurementValue(state.supply,supplyVoltage().toFixed(2)):'0.00');setText('[data-supply-target]',supply.target.toFixed(2));setText('[data-supply-current]',on?measurementValue(supply,supply.current):0);setText('[data-supply-power]',on?measurementValue(supply,supply.power.toFixed(2)):'0.00');updateOutputSwitch('power',on,fault);if(!supply.draftDirty&&!supply.applying){if($('#voltage-number'))$('#voltage-number').value=supply.draft.toFixed(2);if($('#voltage-slider'))$('#voltage-slider').value=supply.draft;if($('#current-limit'))$('#current-limit').value=supply.draftLimit;}}
  if(state.page==='magnetic')state.magnetic.forEach((enabled,index)=>{const root=$(`[data-mag-card="${index}"]`);if(!root)return;const on=state.connected&&enabled;setStatusTag($('[data-live-status]',root),on,tr("common.powerOn"),tr("common.powerOff"));const display=$('.magnetic-state',root);if(display){display.classList.toggle('active',on);setText('span',on?tr("common.powerOn"):tr("common.powerOff"),display);}updateOutputSwitch('mag'+index,on);});
  if(state.page==='gpio')state.gpio.forEach((pin,index)=>{const badge=$(`[data-gpio-row="${index}"] .gpio-state-badge`);if(badge){badge.textContent=state.connected?(pin.mode==='Output'?(pin.high?'HIGH':'LOW'):tr("common.inputValue",{value1:pin.high?'HIGH':'LOW'})):pin.mode==='Output'?'—':tr("common.input");badge.classList.toggle('high',pin.mode==='Output'&&pin.high&&state.connected);badge.classList.toggle('low',pin.mode==='Output'&&!pin.high&&state.connected);}const input=$(`[data-input-level="${index}"]`);if(input){input.classList.toggle('high',state.connected&&pin.high);input.classList.toggle('low',state.connected&&!pin.high);}$$(`[data-gpio-level^="${index}:"]`).forEach(button=>{const chosen=button.dataset.gpioLevel.endsWith(pin.high?':1':':0');button.classList.toggle('chosen',chosen);button.setAttribute('aria-pressed',String(chosen));});});
  syncBulkOutputControls();
  updateLiveCharts();
}
function updateCadInspectorLive(){const portInfo=cadPort(state.selectedCad),id=portInfo?.id==='U27'&&state.selectedPin===VADJ_PIN?'power':portInfo?.controlId;if(!id)return;if(id.startsWith('usb')){const port=state.usb.find(item=>item.id===Number(id.slice(3))),on=state.connected&&port?.on,fault=state.connected&&port?.overcurrent;setStatusTag($('#port-inspector [data-live-status]'),on,tr("common.powerOn"),tr("common.off"),fault);setText('#port-inspector [data-live-voltage]',state.connected?(on?measurementValue(port,port.v.toFixed(2)):'0.00'):'—');setText('#port-inspector [data-live-current]',state.connected?(on?measurementValue(port,Math.round(port.a*1000)):0):'—');setText('#port-inspector [data-live-power]',state.connected?(on?measurementValue(port,port.w.toFixed(2)):'0.00'):'—');updateOutputSwitch(id,on,fault);}else if(id==='power'){const supply=state.supply,on=state.connected&&supply.on,fault=state.connected&&supply.shortCircuit;setStatusTag($('#port-inspector [data-live-status]'),on,tr("common.outputOn"),tr("common.off"),fault);setText('#port-inspector [data-live-voltage]',state.connected?(on?measurementValue(state.supply,supplyVoltage().toFixed(2)):'0.00'):'—');setText('#port-inspector [data-live-current]',state.connected?(on?measurementValue(supply,supply.current):0):'—');setText('#port-inspector [data-live-power]',state.connected?(on?measurementValue(supply,supply.power.toFixed(2)):'0.00'):'—');updateOutputSwitch('power',on,fault);syncCadVoltagePresets();}else if(id.startsWith('mag')){const index=Number(id.slice(3)),on=state.connected&&state.magnetic[index];setText('#port-inspector [data-live-status]',state.connected?(on?tr("common.powerOn"):tr("common.powerOff")):tr("common.disconnected"));updateOutputSwitch(id,on);}}
// Live telemetry charts. The canvas widget itself lives in chart.js; these helpers own the
// per-page markup and the bridge back into the device session.
function metricSwitchMarkup(){
  const metric=chartMetricForPage();
  return `<div class="metric-switch" role="group" aria-label="${trHtml("common.chartMetric")}">${HubChart.order.map(id=>{const active=metric===id;return `<button class="metric-option ${active?'active':''}" data-metric="${id}" aria-pressed="${active}" title="${trHtml("common.showValueValueOnTheChart",{value1:CHART_METRICS[id].label,value2:CHART_METRICS[id].unit})}">${CHART_METRICS[id].label}</button>`;}).join('')}</div>`;
}
function chartMetricForPage(page=state.page){return page==='power'?state.supplyChartMetric:state.usbChartMetric;}
function recordingTimelineValue(recording,now=Date.now()){return recording.active?Math.max(0,Math.ceil((recording.endsAt-now)/1000)):recording.duration;}
function recordingTimelineText(recording,now=Date.now()){const seconds=recordingTimelineValue(recording,now);return recording.active?tr("recording.valueSRemainingOfValueS",{value1:seconds,value2:recording.duration}):tr("recording.recordingDurationValueS",{value1:seconds});}
function recordingTrackPosition(seconds,min=1){return `${Math.min(100,Math.max(0,(seconds-min)/(MAX_RECORDING_DURATION_SECONDS-min)*100)).toFixed(2)}%`;}
function recordingSnapPointsMarkup(){return RECORDING_DURATION_SNAP_POINTS.map(seconds=>`<i class="record-snap-point" data-record-snap="${seconds}" style="--snap-position:${recordingTrackPosition(seconds)}"></i>`).join('');}
function chartRecordingMarkup({key,target,label}){
  const recording=target.recording,active=recording.active,hasData=recording.samples.length>0,paused=!!target.paused,blocked=!active&&(!state.connected||paused),recordLabel=active?tr("chart.stop"):paused?tr("chart.chartPausedCannotStart"):tr("chart.start");
  const seconds=recordingTimelineValue(recording),durationId=`record-duration-${key}`;
  return `<div class="chart-recorder ${active?'recording':''} ${hasData&&!active?'complete':''}" data-chart-recorder="${key}"><label class="record-duration" for="${durationId}" title="${trHtml("chart.dragToSet1120SSnapsToNearby")}"><output class="record-time" data-record-time for="${durationId}">${trHtml("chart.valueS",{value1:seconds})}</output><span class="record-timeline"><input class="record-duration-slider" id="${durationId}" type="range" min="${active?'0':'1'}" max="${MAX_RECORDING_DURATION_SECONDS}" step="1" value="${seconds}" data-record-duration="${key}" data-record-progress aria-label="${trHtml("chart.valueRecordingDuration",{value1:esc(label)})}" aria-valuetext="${recordingTimelineText(recording)}" style="--record-fill:${recordingTrackPosition(seconds,active?0:1)}"${active?' disabled':''}><span class="record-snap-points" aria-hidden="true">${recordingSnapPointsMarkup()}</span></span></label><div class="recording-actions"><button class="chart-record-button ${active?'active':''}" data-record-toggle="${key}" aria-label="${trHtml("chart.valueValueChartRecording",{value1:recordLabel,value2:esc(label)})}" aria-pressed="${active}" title="${active?tr("chart.stopRecordingEarly"):paused?tr("chart.resumeTheChartFirst"):tr("chart.startRecording")}"${blocked?' disabled':''}>${icon(active?'recordStop':'record')}<span>${active?tr("chart.stop"):tr("chart.record")}</span></button><button class="chart-tool chart-record-download" data-record-download="${key}" aria-label="${trHtml("chart.downloadValueRecording",{value1:esc(label)})}" title="${trHtml("chart.downloadCsv")}"${active||!hasData?' disabled':''}>${icon('download')}</button></div></div>`;
}
function chartFrameMarkup({key,hostId,target,label,paused=false,smoothing=false,pauseId='',pauseDisabled=''}){
  const recordingActive=!!target.recording?.active,pauseBlocked=recordingActive||pauseDisabled.includes('disabled'),pauseTitle=recordingActive?tr("chart.cannotPauseWhileRecording"):paused?tr("chart.resumeChartUpdates"):tr("chart.pauseChartUpdates");
  const pause=pauseId?`<button class="chart-tool ${paused?'active':''}" data-pause="${pauseId}" title="${pauseTitle}" aria-label="${pauseTitle}" aria-pressed="${paused}"${pauseBlocked?' disabled':''}>${paused?tr("chart.resume"):tr("chart.pause")}</button>`:'';
  const smooth=pauseId?`<button class="chart-tool ${smoothing?'active':''}" data-smooth="${pauseId}" title="${smoothing?tr("chart.disableFirstOrderLowPassFilter"):tr("chart.enableFirstOrderLowPassFilterTimeConstant0")}" aria-label="${smoothing?tr("chart.disableChartFilter"):tr("chart.enableChartFilter")}" aria-pressed="${smoothing}">${trHtml("chart.filter")}</button>`:'';
  return `<div class="chart-frame" data-chart-key="${key}"><div class="chart-toolbar"><span class="chart-window" data-chart-window>${CHART_METRICS[chartMetricForPage()].label}</span><div class="chart-tools"><button class="chart-tool" data-chart-zoom="out" title="${trHtml("chart.zoomOutOnTimeAxis")}" aria-label="${trHtml("chart.zoomOutOnTimeAxis")}">−</button><button class="chart-tool" data-chart-zoom="in" title="${trHtml("chart.zoomInOnTimeAxis")}" aria-label="${trHtml("chart.zoomInOnTimeAxis")}">＋</button><button class="chart-tool" data-chart-reset title="${trHtml("chart.resetZoomOrDoubleClickTheChart")}" aria-label="${trHtml("chart.resetZoom")}">⟲</button>${smooth}${pause}</div></div><div class="chart-surface" id="${hostId}"></div>${chartRecordingMarkup({key,target,label})}</div>`;
}
function mountChart(hostId,key,{view,label}){
  const host=$('#'+hostId);if(!host)return null;
  const frame=host.closest('.chart-frame');
  return HubChart.mount(host,key,{view:view||null,label,metric:chartMetricForPage(),chip:frame?$('[data-chart-window]',frame):null});
}
function chartPauseLabel(button,paused){button.textContent=paused?tr("chart.resume"):tr("chart.pause");button.classList.toggle('active',paused);button.setAttribute('aria-pressed',String(paused));button.title=paused?tr("chart.resumeChartUpdates"):tr("chart.pauseChartUpdates");button.setAttribute('aria-label',paused?tr("chart.resumeChart"):tr("chart.pauseChart"));}
function chartSmoothLabel(button,enabled){button.classList.toggle('active',enabled);button.setAttribute('aria-pressed',String(enabled));button.title=enabled?tr("chart.disableFirstOrderLowPassFilter"):tr("chart.enableFirstOrderLowPassFilterTimeConstant0");button.setAttribute('aria-label',enabled?tr("chart.disableChartFilter"):tr("chart.enableChartFilter"));}
function recordingTarget(key){if(key==='supply')return {target:state.supply,label:tr("navigation.power")};const id=Number(key.replace('usb-','')),target=state.usb.find(port=>port.id===id);return target?{target,label:`USB ${id}`}:null;}
function allRecordingTargets(){return devices.flatMap(device=>[...device.session.usb,device.session.supply]);}
function syncRecordingControl(key,target){
  const root=$(`[data-chart-recorder="${CSS.escape(key)}"]`);if(!root)return;
  const recording=target.recording,active=recording.active,hasData=recording.samples.length>0,input=$('[data-record-duration]',root),button=$('[data-record-toggle]',root),download=$('[data-record-download]',root);
  root.classList.toggle('recording',active);root.classList.toggle('complete',hasData&&!active);
  const seconds=recordingTimelineValue(recording);
  if(input){input.disabled=active;input.min=active?'0':'1';if(active||document.activeElement!==input)input.value=String(seconds);input.style.setProperty('--record-fill',recordingTrackPosition(seconds,active?0:1));input.setAttribute('aria-valuetext',recordingTimelineText(recording));input.removeAttribute('aria-invalid');}
  setText('[data-record-time]',tr("chart.valueS",{value1:seconds}),root);
  const label=recording.sourceLabel||recordingTarget(key)?.label||'',paused=!!target.paused;
  if(button){button.disabled=!active&&(!state.connected||paused);button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));button.setAttribute('aria-label',tr("chart.valueValueChartRecording",{value1:active?tr("chart.stop"):paused?tr("chart.chartPausedCannotStart"):tr("chart.start"),value2:label}));button.title=active?tr("chart.stopRecordingEarly"):paused?tr("chart.resumeTheChartFirst"):tr("chart.startRecording");if(button.dataset.recording!==String(active)){button.dataset.recording=String(active);button.innerHTML=`${icon(active?'recordStop':'record')}<span>${active?tr("chart.stop"):tr("chart.record")}</span>`;}}
  if(download)download.disabled=active||!hasData;
  const pause=$('[data-pause]',root.closest('.chart-frame'));if(pause){pause.disabled=active||!state.connected;pause.title=active?tr("chart.cannotPauseWhileRecording"):target.paused?tr("chart.resumeChartUpdates"):tr("chart.pauseChartUpdates");pause.setAttribute('aria-label',pause.title);}
}
function syncVisibleRecordingControls(){if(state.page==='usb')state.usb.forEach(port=>syncRecordingControl(`usb-${port.id}`,port));else if(state.page==='power')syncRecordingControl('supply',state.supply);}
function stopRecordingTimerIfIdle(){if(recordingTimer&&!allRecordingTargets().some(target=>target.recording.active)){clearInterval(recordingTimer);recordingTimer=0;}}
function completeChartRecording(target,manual=false){
  const recording=target.recording;if(!recording.active)return;
  recording.active=false;recording.completedAt=Date.now();
  syncVisibleRecordingControls();stopRecordingTimerIfIdle();
  toast(`${recording.sourceLabel} ${manual?msg("common.recordingStopped"):msg("common.recordingComplete")}`);
}
function captureRecordingSample(target,sample){
  const recording=target.recording;if(!recording?.active)return;
  const capturedAt=Date.now();if(capturedAt>recording.endsAt){completeChartRecording(target);return;}
  recording.samples.push({...sample,capturedAt});
}
function tickRecordings(){const now=Date.now();allRecordingTargets().forEach(target=>{if(target.recording.active&&now>=target.recording.endsAt)completeChartRecording(target);});syncVisibleRecordingControls();stopRecordingTimerIfIdle();}
function startChartRecording(key,target,label){
  if(target.paused){toast(msg("common.resumeTheChartBeforeRecording"));syncRecordingControl(key,target);return false;}
  const recording=target.recording;recording.active=true;recording.startedAt=Date.now();recording.endsAt=recording.startedAt+recording.duration*1000;recording.completedAt=0;recording.samples=[];recording.sourceLabel=label;recording.deviceName=activeDevice()?.name||'HUB';
  if(!recordingTimer)recordingTimer=setInterval(tickRecordings,200);
  syncRecordingControl(key,target);
  return true;
}
function snapRecordingDuration(value){const nearest=RECORDING_DURATION_SNAP_POINTS.reduce((best,point)=>Math.abs(point-value)<Math.abs(best-value)?point:best,RECORDING_DURATION_SNAP_POINTS[0]);return Math.abs(nearest-value)<=RECORDING_SNAP_DISTANCE_SECONDS?nearest:value;}
function setRecordingDuration(target,input){const raw=Math.round(Number(input.value)),duration=snapRecordingDuration(raw);if(!Number.isFinite(duration)||duration<1||duration>MAX_RECORDING_DURATION_SECONDS){input.setAttribute('aria-invalid','true');toast(msg("common.recordingDurationMustBe1ValueS",{value1:MAX_RECORDING_DURATION_SECONDS}));input.value=String(target.recording.duration);return false;}target.recording.duration=duration;input.value=String(duration);input.removeAttribute('aria-invalid');return true;}
function downloadChartRecording(target){
  const recording=target.recording;if(recording.active||!recording.samples.length)return;
  const first=recording.samples[0].capturedAt,rows=['recorded_at_iso,elapsed_ms,device_time_ms,voltage_v,current_ma,power_w',...recording.samples.map(sample=>`${new Date(sample.capturedAt).toISOString()},${sample.capturedAt-first},${sample.t},${sample.v.toFixed(4)},${(sample.a*1000).toFixed(2)},${sample.w.toFixed(4)}`)];
  const blob=new Blob(['\uFEFF'+rows.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a'),safe=value=>String(value).replace(/[\\/:*?"<>|\s]+/g,'_');
  link.href=url;link.download=`${safe(recording.deviceName)}_${safe(recording.sourceLabel)}_${new Date(recording.startedAt).toISOString().replace(/[:.]/g,'-')}.csv`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),0);
}
// Pushes the current sample buffers into whichever charts are mounted. Runs on the
// next animation frame while telemetry flows, and again from updateLivePage.
function updateLiveCharts(){
  if(state.page==='usb')state.usb.forEach(port=>{const chart=HubChart.get('usb-'+port.id);if(chart)chart.setData(port.samples,{on:state.connected&&port.on,paused:port.paused});});
  else if(state.page==='power'){const chart=HubChart.get('supply');if(chart)chart.setData(state.supply.samples,{on:state.connected&&state.supply.on,paused:!state.supply.on});}
}
function navigate(id){if(!pages.some(p=>p.id===id))id='overview';const previousPage=state.page;state.page=id;document.title=`HALOHUB Studio · ${pages.find(p=>p.id===id).title}`;$('#breadcrumb').textContent=pages.find(p=>p.id===id).title;$$('.nav-link').forEach(n=>{n.classList.toggle('active',n.dataset.page===id);n.setAttribute('aria-current',n.dataset.page===id?'page':'false');});const firmwareNav=$('#firmware-nav');firmwareNav.classList.toggle('active',id==='firmware');firmwareNav.setAttribute('aria-current',id==='firmware'?'page':'false');render();if(id==='firmware'&&previousPage!==id)refreshFirmwareLibrary();if(id==='i2c'&&previousPage!==id)loadI2cSlaveState();}
function cacheOverview(main){const root=main.querySelector('#cad-viewer');if(root?.dataset.ready!=='true'){root?._hubViewer?.destroy();return false;}const fragment=document.createDocumentFragment();while(main.firstChild)fragment.append(main.firstChild);overviewCache={fragment};return true;}
function restoreOverview(main){
  const cached=overviewCache;overviewCache=null;main.replaceChildren(cached.fragment);renderDeviceChrome();
  selectCadPort(state.selectedCad);const root=$('#cad-viewer');root?._hubViewer?.select(state.selectedCad);root?._hubViewer?.selectPins?.(state.selectedPins||[]);
  applyPendingCadFocus(root);
  renderLogs();updateActivity();updateLivePage();
}
function render({preserveViewer=false}={}){
  for(const device of devices)for(const route of Object.keys(device.session.serial.debugByRoute||{})){
    if(device.session!==state||state.page!=='serial'||state.serial.port!==route||serialInputMode(state.serial,route)!=='button'||!serialDebugCanSend(device.session,route))stopSerialDebug(device.session,route);
  }
  const main=$('#main'),previousPage=main.dataset.page;
  if(previousPage==='serial'&&state.page==='serial'&&serialTerminal?.session===state&&serialTerminal.route===state.serial.port&&serialTerminal.language===HubI18n.getLanguage()&&main.querySelector('#serial-console')===serialTerminal.host){
    updateSerialWorkspace();return;
  }
  const viewerRoot=preserveViewer&&state.page==='overview'&&main.querySelector('#cad-viewer')?.dataset.ready==='true'?main.querySelector('#cad-viewer'):null;
  if(viewerRoot)viewerRoot.remove();
  const hadSlaveLog=!!main.querySelector('#i2c-slave-events');
  detachSerialTerminal();
  if(previousPage==='overview'&&state.page!=='overview')cacheOverview(main);else if(previousPage==='overview')main.querySelector('#cad-viewer')?._hubViewer?.destroy();
  HubChart.destroyAll();renderDeviceChrome();const renderers={overview:overviewPage,i2c:i2cPage,gpio:gpioPage,serial:serialPage,usb:usbPage,power:powerPage,magnetic:magneticPage,firmware:firmwarePage};main.dataset.page=state.page;
  if(state.page==='overview'&&overviewCache){restoreOverview(main);return;}
  main.innerHTML=deviceContextMarkup()+renderers[state.page]();
  if(viewerRoot){main.querySelector('#cad-viewer').replaceWith(viewerRoot);viewerRoot._hubViewer?.refreshLanguage();}
  wirePage();wire3dPage();wireSignalMapping();enhanceSelects(main);renderLogs();updateActivity();
  if(state.page==='i2c'&&state.i2c.role==='slave'&&!hadSlaveLog){const events=$('#i2c-slave-events');events.scrollTop=events.scrollHeight;}
}
function renderLogs(){const el=$('#logs');if(el)el.innerHTML=state.logs.length?state.logs.slice(0,20).map(l=>`<div class="log-line"><time>${l.time}</time><span class="log-type">${l.type}</span><span>${esc(l.message)}</span></div>`).join(''):`<div class="empty-message">${trHtml("common.noActivityYet")}</div>`;}
function updateActivity(){if($('#activity-time')){$('#activity-time').textContent=state.logs[0]?.time||'—';$('#activity-message').textContent=state.logs[0]?.message||tr("common.noActivityYet");}}
function i2cPage(){
  const s=state.i2c,layout=`columns i2c-layout ${s.mode==='batch'?'batch-mode':''}`;
  const roles=`<div class="i2c-role-switch" role="tablist" aria-label="${trHtml("i2c.i2cMode")}"><button class="tab ${s.role==='master'?'active':''}" data-i2c-role="master" role="tab" aria-selected="${s.role==='master'}" ${s.slaves[s.bus].active?`disabled title="${trHtml("i2c.stopSlaveEmulationOnThisBusFirst")}"`:''}>${trHtml("i2c.master")}</button><button class="tab ${s.role==='slave'?'active':''}" data-i2c-role="slave" role="tab" aria-selected="${s.role==='slave'}">${trHtml("i2c.slave")}</button></div>`;
  return heading('i2c',tr("i2c.aClearPathFromAddressDiscoveryToDataTransfer"))+roles+`<div class="feature-workspace i2c-feature-workspace ${s.role==='slave'?'slave-role':''}"><div class="feature-rail">${signalPanel('i2c')}</div>${s.role==='slave'?i2cSlavePage(s):`<div class="${layout}">${i2cScanPanel(s)}${i2cTransferPanel(s)}</div>`}</div>${logPanel()}`;
}
function i2cSlavePage(s){
  const slave=s.slaves[s.bus],locked=slave.active||(slave.busy&&!slave.syncing),disabledControls=locked?' disabled':'',status=slave.active?tr("i2c.listening"):tr("i2c.notStarted");
  const mappings=slave.mappings.map((row,index)=>i2cSlaveMappingMarkup(row,index,slave)).join('');
  return `<div class="i2c-slave-layout">
    <section class="panel i2c-slave-config">
      <div class="panel-title"><h2>${trHtml("i2c.slaveEmulation")}</h2><span class="tag ${slave.active?'':'off'}" id="i2c-slave-status">${status}</span></div>
      <div class="i2c-slave-settings">
        <div class="field"><span>${trHtml("i2c.slaveAddress8BitWriteAddress")}</span><output class="i2c-slave-selected mono" id="slave-address">${slave.address?`0x${esc(slave.address)}`:tr("i2c.notSelected")}</output></div>
        <div class="field"><label for="slave-width">${trHtml("i2c.registerAddressWidth")}</label><select id="slave-width" ${disabledControls}>${[['0',tr("i2c.none")],['1','8 bit'],['2','16 bit'],['3','24 bit'],['4','32 bit']].map(([value,label])=>`<option value="${value}" ${slave.width===value?'selected':''}>${label}</option>`).join('')}</select></div>
      </div>
      <div class="i2c-slave-address-reference" id="i2c-slave-address-reference" aria-live="polite">${i2cSlaveAddressReference(slave.address)}</div>
      <div class="address-matrix i2c-slave-address-matrix" role="group" aria-label="${trHtml("i2c.selectSlave8BitWriteAddress")}">${i2cSlaveAddressMatrix(slave,disabledControls)}</div>
    </section>
    <section class="panel i2c-slave-activity" data-register-width="${esc(slave.width)}">
      <div class="i2c-slave-map-heading"><h3>${trHtml("i2c.registerMapping")}</h3><div class="i2c-slave-map-tools"><span>${trHtml("i2c.upTo32Registers1KbTotal")}</span><button class="icon-btn" id="slave-refresh" title="${trHtml("i2c.reloadRegisterMappingFromDeviceDiscardsUnsavedEdits")}" aria-label="${trHtml("i2c.reloadRegisterMappingFromDeviceAndDiscardUnsavedEdits")}" ${!state.connected||(slave.busy&&!slave.syncing)?'disabled':''}>${icon('refresh')}</button></div></div>

      <div class="i2c-slave-maps"><div class="i2c-slave-map-columns"><span>${trHtml("i2c.address")}</span><span>${trHtml("i2c.lengthB")}</span><span>${trHtml("i2c.dataHex")}</span><span aria-hidden="true"></span></div>${mappings}</div>
      ${i2cConfigError('slave')}
      <div class="actions-row i2c-slave-actions"><button class="btn" id="slave-add" ${disabledControls}>${icon('plus')}${trHtml("i2c.addRegister")}</button><div class="i2c-slave-command-actions">${i2cConfigTools('slave',slave.active||slave.busy)}<button class="btn ${slave.mappingDirty?'outline-accent':''}" id="slave-sync" ${locked||!state.connected?'disabled':''} aria-busy="${!!slave.syncing}">${icon('upload')}<span>${slave.syncing?tr("i2c.syncing"):tr("i2c.sync")}</span></button><button class="btn ${slave.active?'':'primary'}" id="slave-toggle" ${(slave.busy&&!slave.syncing)||!state.connected?'disabled':''}>${slave.busy&&!slave.syncing?tr("i2c.working"):slave.active?tr("i2c.stopEmulation"):tr("i2c.startEmulation")}</button></div></div>
      <div class="i2c-slave-monitor"><div class="panel-title"><h2>LOG</h2><span id="i2c-slave-count">${trHtml('i2c.entryCount',{count:slave.events.length})}</span></div><div class="i2c-slave-events" id="i2c-slave-events">${i2cSlaveEventMarkup(slave)}</div></div>
    </section>
  </div>`;
}
function i2cSlaveMappingMarkup(row,index,slave){
  const fieldControls=slave.active?' disabled':slave.busy?' readonly':'',disabledControls=slave.active||(slave.busy&&!slave.syncing)?' disabled':'';
  return `<div class="i2c-slave-map-row" data-slave-row="${row.id}"><span class="hex-field">0x<input class="mono" data-slave-field="offset" value="${esc(row.offset)}" maxlength="${Math.max(2,Number(slave.width)*2)}" spellcheck="false" ${fieldControls} aria-label="${trHtml("i2c.registerValueAddress",{value1:index+1})}"></span><input class="mono i2c-slave-map-length" type="number" min="1" max="240" step="1" data-slave-field="length" value="${esc(row.length)}" ${fieldControls} aria-label="${trHtml("i2c.registerValueLengthInBytes",{value1:index+1})}"><input class="mono i2c-slave-map-data" data-slave-field="data" value="${esc(row.data)}" ${fieldControls} aria-label="${trHtml("i2c.registerValueDataInHexadecimalBytes",{value1:index+1})}"><button class="icon-btn" data-slave-remove="${row.id}" title="${trHtml("i2c.deleteRegister")}" aria-label="${trHtml("i2c.deleteRegisterValue",{value1:index+1})}" ${disabledControls}>${icon('trash')}</button></div>`;
}
function i2cSlaveAddressMatrix(slave,disabledControls){return Array.from({length:16},(_,row)=>`<div class="address-matrix-row i2c-slave-address-row">${Array.from({length:8},(_,column)=>{const address=row*8+column,write=address<<1,selected=slave.address===i2cHex(write),valid=address>=8&&address<=119;return `<button class="address ${selected?'chosen':''} ${valid?'':'reserved'}" data-slave-address="${write}" aria-label="${trHtml("i2c.value8BitWriteAddress0xvalue7BitAddress",{value1:selected?tr("i2c.deselect"):tr("i2c.select"),value2:i2cHex(write),value3:i2cHex(address)})}" aria-pressed="${selected}" title="8-bit 0x${i2cHex(write)} / 7-bit 0x${i2cHex(address)}" ${valid?'':'disabled'}${disabledControls}>${i2cHex(write)}</button>`;}).join('')}</div>`).join('');}
function i2cAddressReference(address){return `<span class="i2c-address-part">${trHtml("i2c.8BitWrite")} <b>0x${i2cHex(i2cDisplayAddress(address))}</b></span><span class="i2c-address-separator">·</span><span class="i2c-address-part">7-bit <b>0x${i2cHex(address)}</b></span>`;}
function i2cSlaveAddressReference(value){const address=value===null?null:parseHex(value,255);return address!==null&&(address&1)===0&&address>=0x10&&address<=0xEE?i2cAddressReference(address>>1):tr("i2c.selectAnAvailable8BitWriteAddress");}
function i2cSlaveEventMarkup(slave){
  if(!slave.events.length)return `<div class="empty-message">${trHtml("i2c.noLogsYet")}</div>`;
  const groups=[];
  slave.events.forEach((event,index)=>{
    const id=event.groupId??index;
    if(groups.at(-1)?.id!==id)groups.push({id,events:[]});
    groups.at(-1).events.push(event);
  });
  return groups.map(group=>`<div class="i2c-slave-event-group tone-${group.id%3}" data-group-id="${group.id}">${group.events.map(event=>{
    const bytes=event.data.map(byte=>i2cHex(byte)).join(' ');
    const preview=bytes?`${bytes}${event.length>event.data.length?' …':''}`:event.length?'…':tr("i2c.none");
    return `<div class="i2c-slave-event"><time>${esc(event.time)}</time><strong class="${event.read?'read':'write'}">${event.read?tr("i2c.masterRead"):tr("i2c.masterWrite")}</strong><div class="i2c-slave-event-detail"><span>${trHtml("i2c.offset")} <b>0x${i2cOffsetHex(event.offset)}</b></span><span>${trHtml("i2c.length")} <b>${event.length} B</b></span><span class="i2c-event-data">${trHtml("i2c.data")} <code>${preview}</code></span><span class="i2c-event-bus">${event.repeatedStart?tr("i2c.repeatedStart"):tr("i2c.start")} · ${event.stop?tr("chart.stop"):tr("i2c.noStop")}</span></div></div>`;
  }).join('')}</div>`).join('');
}
function appendI2cSlaveEvents(slave,events){
  for(const event of events){
    if(slave.openGroupId===null||!event.repeatedStart)slave.openGroupId=slave.nextGroupId++;
    slave.events.push({...event,groupId:slave.openGroupId});
    if(event.stop)slave.openGroupId=null;
  }
  slave.events=slave.events.slice(-80);
}
const i2cHex=address=>Number(address).toString(16).toUpperCase().padStart(2,'0');
const i2cOffsetHex=offset=>Number(offset).toString(16).toUpperCase().padStart(2,'0');
const i2cDisplayAddress=address=>(Number(address)&0x7f)<<1;
const hasI2cAddress=s=>Number.isInteger(s.address)&&s.address>=0&&s.address<=127;
function i2cAddressButton(s,address){const sevenBit=i2cHex(address),writeAddress=i2cHex(i2cDisplayAddress(address)),selected=s.address===address;return `<button class="address ${s.found.includes(address)?'responding':''} ${selected?'chosen':''} ${address<8||address>119?'reserved':''}" data-address="${address}" aria-label="${trHtml("i2c.value8BitWriteAddress0xvalue7BitAddress",{value1:selected?tr("i2c.deselect"):tr("i2c.select"),value2:writeAddress,value3:sevenBit})}" aria-pressed="${selected}" title="${trHtml("i2c.8BitWriteAddress0xvalue7Bit0xvalue",{value1:writeAddress,value2:sevenBit})}">${writeAddress}</button>`;}
function i2cAddressMatrix(s){return `<div class="address-matrix" role="group" aria-label="${trHtml("i2c.i2c8BitWriteAddressMatrix")}">${Array.from({length:16},(_,row)=>`<div class="address-matrix-row">${Array.from({length:8},(_,column)=>i2cAddressButton(s,row*8+column)).join('')}</div>`).join('')}</div>`;}
function i2cScanPanel(s){
  const selected=hasI2cAddress(s);
  const address=selected?`0x${i2cHex(i2cDisplayAddress(s.address))}`:tr("i2c.notSelected");
  const reference=selected?i2cAddressReference(s.address):tr("i2c.selectAn8BitWriteAddress");
  return `<section class="panel i2c-scan-panel"><div class="panel-title"><div><h2>${trHtml("i2c.addressScan")}</h2></div></div><div class="scan-range-row"><span class="scan-range-label">${trHtml("i2c.scanRange")}</span><div class="scan-range-pair"><label class="scan-range-field" for="scan-start"><span>0x</span><input id="scan-start" class="mono" spellcheck="false" aria-describedby="scan-range-error" value="${esc(s.start)}" maxlength="2" aria-label="${trHtml("i2c.scanStart8BitWriteAddressInHexadecimal")}"></label><span class="scan-range-sep">–</span><label class="scan-range-field" for="scan-end"><span>0x</span><input id="scan-end" class="mono" spellcheck="false" aria-describedby="scan-range-error" value="${esc(s.end)}" maxlength="2" aria-label="${trHtml("i2c.scanEnd8BitWriteAddressInHexadecimal")}"></label></div><label class="switch-field scan-reserved-field"><input type="checkbox" id="scan-reserved" ${s.reserved?'checked':''}><span class="switch-track" aria-hidden="true"></span><span class="switch-text">${trHtml("i2c.includeReservedAddresses")}</span></label></div><small id="scan-range-error" class="i2c-scan-error" aria-live="polite" hidden></small><div class="scan-action-row"><div class="i2c-master-address-field"><span>${trHtml("i2c.targetAddress")}</span><output class="i2c-slave-selected mono i2c-master-address-output" id="selected-i2c-address" aria-live="polite">${address}</output></div><button class="btn primary" id="scan-bus" ${s.scanning?' disabled':disabled()}>${icon('refresh')}${s.scanning?tr("i2c.scanning"):tr("i2c.scanBus")}</button></div><div class="i2c-slave-address-reference i2c-master-address-reference" id="i2c-master-address-reference" aria-live="polite">${reference}</div>${i2cAddressMatrix(s)}<div class="address-key"><span><i class="legend-box found"></i>${trHtml("i2c.devicesFound")}</span><span><i class="legend-box selected"></i>${trHtml("i2c.selected")}</span><span><i class="legend-box reserved"></i>${trHtml("i2c.reservedAddresses")}</span><strong id="scan-summary">${s.scanning?tr("i2c.scanning2"):s.scanned?tr('i2c.devicesResponded',{count:s.found.length}):tr("i2c.notScanned")}</strong></div></section>`;
}
function i2cTransferPanel(s){const responded=hasI2cAddress(s)&&s.found.includes(s.address);return `<section class="panel i2c-transfer-panel"><div class="panel-title"><div><h2>${trHtml("i2c.dataTransfer")}</h2></div><span class="i2c-response-status" aria-hidden="${!responded}">${statusTag(true,tr("i2c.responded"))}</span></div><div class="tabs" role="tablist">${[['register',tr("i2c.registerAccess")],['raw',tr("i2c.rawTransfer")],['batch',tr("i2c.batchTransfer")]].map(([id,t])=>`<button class="tab ${s.mode===id?'active':''}" data-i2c-mode="${id}" role="tab" aria-selected="${s.mode===id}">${t}</button>`).join('')}</div>${s.mode==='batch'?i2cBatchEditor(s):i2cSingleEditor(s)}</section>`;}
function i2cSingleEditor(s){const transferDisabled=hasI2cAddress(s)?disabled():' disabled';return `${s.mode==='register'?`<div class="form-row"><div class="field"><label for="register">${trHtml("i2c.registerAddressHex")}</label><input id="register" class="mono" value="${esc(s.register)}" maxlength="${Number(s.width)/4+(/^0x/i.test(s.register)?2:0)}" required spellcheck="false" aria-describedby="register-error"><small id="register-error" class="i2c-register-error" aria-live="polite" hidden></small></div><div class="field"><label for="reg-width">${trHtml("i2c.addressWidth")}</label><select id="reg-width">${['8','16','24','32'].map(w=>`<option value="${w}" ${s.width===w?'selected':''}>${w} bit</option>`).join('')}</select></div></div>`:''}<div class="form-row"><div class="field"><label for="read-length">${trHtml("i2c.readLength1240Bytes")}</label><input id="read-length" type="number" min="1" max="240" value="${s.length}"></div><div class="field"><span>${trHtml("i2c.dataFormat")}</span><input value="HEX" disabled></div></div><div class="field"><label for="i2c-write">${trHtml("i2c.writeData")}</label><textarea id="i2c-write" rows="2" placeholder="00 10 FF 2A">${esc(s.write)}</textarea></div><div class="actions-row"><button class="btn primary" data-transfer="read"${transferDisabled}>${trHtml("i2c.read")}</button><button class="btn" data-transfer="write"${transferDisabled}>${trHtml("i2c.write")}</button><button class="btn" data-transfer="both"${transferDisabled}>${trHtml("i2c.writeAndRead")}</button></div><div class="field"><span>${trHtml("i2c.transferResult")}</span><pre class="result" id="i2c-result">${esc(s.result)}</pre></div>`;}
let pendingI2cConfig=null;
const i2cConfigTypes={batch:'i2c-master-batch',slave:'i2c-slave-mapping'};
const i2cConfigDataTypes=['none','8-bit','16-bit','32-bit','custom'];
function i2cConfigTools(kind,locked=false){
  return `<div class="i2c-config-tools" role="group" aria-label="${trHtml('i2cConfig.files')}"><button type="button" class="btn" id="${kind}-config-import" ${locked?'disabled':''}>${icon('upload')}${trHtml('i2cConfig.import')}</button><button type="button" class="btn" id="${kind}-config-export">${trHtml('i2cConfig.export')}</button><button type="button" class="btn i2c-config-template" id="${kind}-config-template">${trHtml('i2cConfig.template')}</button><input type="file" id="${kind}-config-file" accept=".json,application/json" hidden></div>`;
}
function i2cConfigError(kind){
  return `<p class="i2c-config-error" data-i2c-config-error="${kind}" role="alert" tabindex="-1" hidden></p>`;
}
function i2cConfigContextCurrent(context){
  return state===context.owner&&activeDeviceId===context.deviceId&&state.page==='i2c'&&state.i2c.bus===context.bus&&context.input.isConnected&&state.i2c.role===(context.kind==='batch'?'master':'slave')&&(context.kind!=='batch'||state.i2c.mode==='batch');
}
function i2cConfigLocked(context){
  const s=context.owner.i2c,slave=s.slaves[context.bus];
  return context.kind==='batch'?s.batchBusy:slave.active||slave.busy;
}
function i2cConfigErrorMessage(error){
  if(!error.code)return error.message||tr('i2cConfig.error.read');
  const params=error.params||{},reason=tr(`i2cConfig.error.${error.code}`,params);
  const field=params.field?tr(`i2cConfig.field.${params.field}`):'';
  return params.row?tr('i2cConfig.rowError',{row:params.row,field,reason}):reason;
}
function showI2cConfigError(kind,error){
  const element=$(`[data-i2c-config-error="${kind}"]`);if(!element)return;
  element.textContent=error?i2cConfigErrorMessage(error):'';element.hidden=!error;
  if(error)element.focus({preventScroll:true});
}
function downloadI2cConfig(document,template=false){
  const blob=new Blob([JSON.stringify(document,null,2)+'\n'],{type:'application/json;charset=utf-8'});
  const url=URL.createObjectURL(blob),link=window.document.createElement('a');
  link.href=url;link.download=`halohub-${document.type}${template?'-template':''}.json`;
  window.document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function currentI2cConfig(kind){
  const s=state.i2c;
  if(kind==='batch'){
    const operations=buildBatchOperations(s).map(row=>({direction:row.direction,address:row.address.toString(16).toUpperCase().padStart(2,'0'),dataType:i2cConfigDataTypes[row.dataType],length:row.length,writeData:row.writeData.map(i2cHex).join(' ')}));
    return HubI2cConfig.validate({version:1,type:i2cConfigTypes.batch,registerAddressWidth:Number(s.batchRegisterWidth),operations},i2cConfigTypes.batch);
  }
  const slave=s.slaves[s.bus],mappings=slaveMappings(slave).map(row=>({address:i2cOffsetHex(row.offset),length:row.length,data:[...row.data,...Array(row.length-row.data.length).fill(0xFF)].map(i2cHex).join(' ')}));
  return HubI2cConfig.validate({version:1,type:i2cConfigTypes.slave,registerAddressWidth:Number(slave.width),mappings},i2cConfigTypes.slave);
}
function applyImportedI2cConfig(){
  const pending=pendingI2cConfig;if(!pending)return;
  const {context,config}=pending;
  if(!i2cConfigContextCurrent(context)||i2cConfigLocked(context)){
    $('#i2c-config-dialog').close();toast(msg('i2cConfig.contextChanged'));return;
  }
  const s=context.owner.i2c;
  if(context.kind==='batch'){
    const rows=config.operations.map(row=>({id:s.batchNextId++,direction:row.direction,address:row.address,dataType:String(i2cConfigDataTypes.indexOf(row.dataType)),length:row.length,write:row.writeData,status:null,readData:[]}));
    s.batchRegisterWidth=String(config.registerAddressWidth);s.batchRows=rows;s.batchSummary=msg('i2cConfig.importedDraft');
  }else{
    const slave=s.slaves[context.bus];
    slave.width=String(config.registerAddressWidth);
    slave.mappings=config.mappings.map(row=>({id:slave.nextId++,offset:row.address,length:String(row.length),data:row.data,dirty:true,localOnly:true}));
    slave.mappingDirty=true;slave.memoryRevision=(slave.memoryRevision||0)+1;
  }
  $('#i2c-config-dialog').close();render();toast(msg('i2cConfig.importedDraft'));
  $(`#${context.kind}-config-import`)?.focus({preventScroll:true});
}
function wireI2cConfig(kind){
  const input=$(`#${kind}-config-file`),context={kind,input,owner:state,deviceId:activeDeviceId,bus:state.i2c.bus};
  let request=0;
  $(`#${kind}-config-import`).onclick=()=>{if(!i2cConfigLocked(context))input.click();};
  input.onchange=async()=>{
    const file=input.files?.[0];input.value='';if(!file)return;
    const currentRequest=++request;
    if(!i2cConfigContextCurrent(context)||i2cConfigLocked(context))return;
    showI2cConfigError(kind,null);
    try{
      if(file.size>HubI2cConfig.MAX_FILE_BYTES)throw {code:'fileSize',params:{limit:256}};
      const text=await file.text();
      if(currentRequest!==request||!i2cConfigContextCurrent(context)||i2cConfigLocked(context))return;
      const config=HubI2cConfig.parse(text,i2cConfigTypes[kind]);
      pendingI2cConfig={context,config};
      $('#i2c-config-description').textContent=tr('i2cConfig.confirmDescription',{file:file.name,count:kind==='batch'?config.operations.length:config.mappings.length});
      $('#i2c-config-dialog').showModal();
      $('#i2c-config-dialog [data-close]:not(.icon-btn)').focus();
    }catch(error){if(currentRequest===request&&i2cConfigContextCurrent(context))showI2cConfigError(kind,error);}
  };
  $(`#${kind}-config-export`).onclick=()=>{
    showI2cConfigError(kind,null);
    try{downloadI2cConfig(currentI2cConfig(kind));}catch(error){showI2cConfigError(kind,error);}
  };
  $(`#${kind}-config-template`).onclick=()=>downloadI2cConfig(HubI2cConfig.template(i2cConfigTypes[kind]),true);
}
function batchFixedLength(type){return {'1':1,'2':2,'3':4}[String(type)]||null;}
function updateI2cBatch(s){
  const panel=$('.i2c-transfer-panel');if(!panel||!$('#batch-send',panel))return;
  if(s.batchBusy&&panel.contains(document.activeElement))panel._batchFocus=document.activeElement;
  const lock=(control,disabled=false)=>{
    if(!control)return;
    // Keep native interaction blocking, but do not gray out otherwise enabled
    // controls during a short transfer. Permanent restrictions keep their style.
    const pending=s.batchBusy&&!disabled;
    control.toggleAttribute('data-batch-pending-lock',pending);control.disabled=!!(disabled||s.batchBusy);
    if(control.tagName==='SELECT'){
      const wrapper=control.closest('.custom-select'),trigger=wrapper&&$('.custom-select-trigger',wrapper);
      if(trigger){trigger.toggleAttribute('data-batch-pending-lock',pending);trigger.disabled=control.disabled;}
      if(control.disabled&&wrapper)closeCustomSelect(wrapper);
    }
  };
  lock($('#batch-register-width',panel));
  lock($('#batch-add',panel),s.batchRows.length>=16);
  lock($('#batch-config-import',panel));
  const send=$('#batch-send',panel);lock(send,!state.connected||!hasI2cAddress(s));
  send.setAttribute('aria-busy',String(s.batchBusy));
  const summary=$('.batch-summary strong',panel),summaryText=String(s.batchSummary);
  if(summary.textContent!==summaryText)summary.textContent=summaryText;
  $('.batch-table-wrap',panel).setAttribute('aria-busy',String(s.batchBusy));
  $$('[data-batch-row]',panel).forEach(element=>{
    const index=s.batchRows.findIndex(row=>row.id===Number(element.dataset.batchRow)),row=s.batchRows[index];if(!row)return;
    $$('[data-batch-field]',element).forEach(control=>{const field=control.dataset.batchField;lock(control,(field==='length'&&batchFixedLength(row.dataType))||(field==='write'&&row.direction==='read'));});
    $$('[data-batch-move]',element).forEach(button=>lock(button,button.dataset.batchMove==='up'?index===0:index===s.batchRows.length-1));
    lock($('[data-batch-remove]',element),s.batchRows.length===1);
    const output=$('.batch-result',element),result=row.status===null?tr(row.direction==='write'?'batch.pending':'batch.pendingRead'):row.status===0?(row.readData.length?row.readData.map(i2cHex).join(' '):'OK'):tr('batch.errorValue',{value1:row.status});
    if(output.textContent!==result)output.textContent=result;
    if(output.title!==result)output.title=result;
    output.classList.toggle('ok',row.status===0);output.classList.toggle('error',row.status!==null&&row.status!==0);
  });
  if(!s.batchBusy&&panel._batchFocus){
    const previous=panel._batchFocus;delete panel._batchFocus;
    if(previous.isConnected&&!previous.disabled&&document.activeElement===document.body)previous.focus({preventScroll:true});
  }
}
function batchRowMarkup(row,index,rows,locked=false){
  const fixed=batchFixedLength(row.dataType),writeEnabled=row.direction!=='read',result=row.status===null?tr(row.direction==='write'?"batch.pending":"batch.pendingRead"):row.status===0?(row.readData.length?row.readData.map(byte=>byte.toString(16).toUpperCase().padStart(2,'0')).join(' '):'OK'):tr("batch.errorValue",{value1:row.status});
  return `<tr data-batch-row="${row.id}"><td class="batch-index" data-label="操作">${index+1}</td><td data-label="方向"><select ${locked?'disabled':''} data-batch-field="direction" aria-label="${trHtml("batch.operationValueDirection",{value1:index+1})}"><option value="read" ${row.direction==='read'?'selected':''}>${trHtml("i2c.read")}</option><option value="write" ${row.direction==='write'?'selected':''}>${trHtml("i2c.write")}</option><option value="both" ${row.direction==='both'?'selected':''}>${trHtml("batch.writeThenRead")}</option></select></td><td data-label="寄存器地址"><div class="hex-field"><span>0x</span><input ${locked?'disabled':''} class="mono" data-batch-field="address" value="${esc(row.address)}" maxlength="8" aria-label="${trHtml("batch.operationValueRegisterAddress",{value1:index+1})}"></div></td><td data-label="数据类型"><select ${locked?'disabled':''} data-batch-field="dataType" aria-label="${trHtml("batch.operationValueDataType",{value1:index+1})}">${[['0',tr("batch.noneCustom")],['1','8-bit'],['2','16-bit'],['3','32-bit'],['4','Custom']].map(([value,label])=>`<option value="${value}" ${row.dataType===value?'selected':''}>${label}</option>`).join('')}</select></td><td data-label="长度"><input class="batch-length" data-batch-field="length" type="number" min="1" max="240" value="${fixed||row.length}" ${fixed||locked?'disabled':''} aria-label="${trHtml("batch.operationValueDataLength",{value1:index+1})}"></td><td data-label="写入数据"><input class="mono batch-write" data-batch-field="write" value="${esc(row.write)}" placeholder="${writeEnabled?'00 FF':tr("batch.noDataNeededForReads")}" ${writeEnabled&&!locked?'':'disabled'} aria-label="${trHtml("batch.operationValueWriteData",{value1:index+1})}"></td><td data-label="结果"><output class="batch-result ${row.status===0?'ok':row.status===null?'':'error'}" title="${esc(result)}">${esc(result)}</output></td><td data-label="排序与删除"><div class="batch-row-actions"><button class="icon-btn" data-batch-move="up" title="${trHtml("batch.moveUp")}" aria-label="${trHtml("batch.moveOperationValueUp",{value1:index+1})}" ${locked||index===0?'disabled':''}>${icon('up')}</button><button class="icon-btn" data-batch-move="down" title="${trHtml("batch.moveDown")}" aria-label="${trHtml("batch.moveOperationValueDown",{value1:index+1})}" ${locked||index===rows.length-1?'disabled':''}>${icon('down')}</button><button class="icon-btn" data-batch-remove title="${trHtml("batch.delete")}" aria-label="${trHtml("batch.deleteOperationValue",{value1:index+1})}" ${locked||rows.length===1?'disabled':''}>${icon('trash')}</button></div></td></tr>`;
}
function i2cBatchEditor(s){const sendDisabled=s.batchBusy||!hasI2cAddress(s)?'disabled':disabled();return `<div class="batch-toolbar"><div class="field"><label for="batch-register-width">${trHtml("i2c.registerAddressWidth")}</label><select id="batch-register-width" ${s.batchBusy?'disabled':''}>${[['0',tr("i2c.noRegisterAddress")],['1','8-bit / 1 byte'],['2','16-bit / 2 bytes'],['3','24-bit / 3 bytes'],['4','32-bit / 4 bytes']].map(([value,label])=>`<option value="${value}" ${s.batchRegisterWidth===value?'selected':''}>${label}</option>`).join('')}</select></div><div class="batch-summary"><span>${trHtml("i2c.value16Operations",{value1:s.batchRows.length})}</span><strong>${esc(s.batchSummary)}</strong></div><div class="actions-row"><button class="btn" id="batch-add" ${s.batchBusy||s.batchRows.length>=16?'disabled':''}>${icon('plus')}${trHtml("i2c.addOperation")}</button><button class="btn primary" id="batch-send" ${sendDisabled} aria-busy="${s.batchBusy}">${trHtml("i2c.runBatchTransfer")}</button></div></div><div class="batch-table-wrap"><table class="batch-table"><thead><tr><th>#</th><th>${trHtml("i2c.direction")}</th><th>${trHtml("i2c.registerAddress")}</th><th>${trHtml("i2c.dataType")}</th><th>${trHtml("i2c.length")}</th><th>${trHtml("i2c.writeData")}</th><th>${trHtml("i2c.result")}</th><th>${trHtml("i2c.reorderDelete")}</th></tr></thead><tbody>${s.batchRows.map((row,index)=>batchRowMarkup(row,index,s.batchRows,s.batchBusy)).join('')}</tbody></table></div><div class="i2c-config-footer">${i2cConfigError('batch')}${i2cConfigTools('batch',s.batchBusy)}</div>`;}
function gpioConfigTarget(pin=state.selectedPin){const definition=HUB_PIN_MAP.pins.find(item=>item.n===pin);return definition?.kind==='gpio'&&definition.gpio>=0&&definition.gpio<=7?definition:null;}
function gpioPinMap(){const rows=[Array.from({length:10},(_,i)=>i*2+1),Array.from({length:10},(_,i)=>i*2)],target=gpioConfigTarget(),configured=target&&state.configuredGpio.includes(target.gpio);return `<section class="panel gpio-pin-map" id="gpio-pin-map"><div class="panel-title"><div><h2>PIN MAP</h2></div><div class="gpio-map-actions"><button class="btn primary" id="configure-selected-pin"${!target||configured?' disabled':''}>${icon(configured?'overview':'plus')}<span>${configured?tr("gpio.configured"):tr("gpio.configurePin")}</span></button><button class="btn" data-locate-u27>${icon('cursor')}${trHtml("gpio.locate")}</button></div></div><div class="pin-map-legend"><span class="gpio">GPIO</span><span class="uart">UART</span><span class="i2c">I2C</span><span class="power">${trHtml("gpio.power")}</span><span class="ground">GND</span></div><div class="pin-board-scroll"><div class="pin-board" role="group" aria-label="U27 PIN MAP">${rows.map(row=>`<div class="pin-board-row">${row.map(n=>pinCell(n,[])).join('')}</div>`).join('')}</div></div></section>`;}
function gpioPage(){const cards=mappedGpioRows();return heading('gpio',tr("gpio.digitalIOAndConnectorPinDefinitions"))+`<div class="gpio-workspace">${gpioPinMap()}<section class="panel gpio-control-panel"><div class="gpio-control-heading"><div><h2>${trHtml("gpio.digitalPinControl")}</h2><p>${trHtml("gpio.addedDigitalGpioChannels")}</p></div><span>${state.configuredGpio.length} / 8</span></div>${cards?`<div class="gpio-channel-grid">${cards}</div>`:`<div class="gpio-config-empty">${icon('gpio')}<strong>${trHtml("gpio.noDigitalPinsConfigured")}</strong></div>`}</section></div>${logPanel()}`;}
function serialRouteOpen(serial=state.serial,route=serial.port){return !!serial.openRoutes[route];}
function serialInputMode(serial=state.serial,route=serial.port){return serial.inputModeByRoute[route]||'command';}
function serialUploadLocksRoute(serial,route=serial.port){return serial.scriptUpload.active&&route==='VCOM';}
function serialSettings(serial,route=serial.port){
  serial.settingsByRoute||={};
  return serial.settingsByRoute[route]||=( {dataBits:8,stopBits:1,parity:'none'} );
}
function serialDebug(serial,route=serial.port){
  serial.debugByRoute||={};
  return serial.debugByRoute[route]||={rxFormat:'text',timestamp:false,showTx:true,paused:false,autoScroll:true,interval:1000,periodic:null,file:null,sending:false,records:[],bytes:0,dropped:0,rx:0,tx:0,decoders:{}};
}
function storedSerialCommands(){
  return serialSavedCommands.map(item=>({...item}));
}
async function persistSerialCommands(items){
  serialCommandsSaving=true;
  updateSerialWorkspace();
  try{const saved=await backend.savePreferences({serialCommands:items});serialSavedCommands=saved.serialCommands||items;}
  finally{serialCommandsSaving=false;updateSerialWorkspace();}
}
function serialDebugToolbar(serial){
  const debug=serialDebug(serial);
  return `<div class="serial-receive-toolbar" ${serialInputMode(serial)==='command'?'hidden':''}>
    <div class="serial-receive-format"><span>${trHtml('serial.receiveFormat')}</span><div class="serial-format-modes" role="group" aria-label="${trHtml('serial.receiveFormat')}">${['text','hex'].map(format=>`<button type="button" data-serial-rx-format="${format}" aria-pressed="${debug.rxFormat===format}" class="${debug.rxFormat===format?'selected':''}">${format==='hex'?'HEX':trHtml('serial.text')}</button>`).join('')}</div></div>
    <div class="serial-receive-options"><label class="serial-check"><input id="serial-timestamp" type="checkbox" ${debug.timestamp?'checked':''}>${trHtml('serial.timestamp')}</label><label class="serial-check"><input id="serial-show-tx" type="checkbox" ${debug.showTx?'checked':''}>${trHtml('serial.showTx')}</label><label class="serial-check"><input id="serial-auto-scroll" type="checkbox" ${debug.autoScroll?'checked':''}>${trHtml('serial.autoScroll')}</label></div>
    <div class="serial-receive-actions"><button class="btn" id="serial-pause" type="button" aria-pressed="${debug.paused}">${trHtml(debug.paused?'serial.resume':'serial.pause')}</button><button class="btn" id="serial-save" type="button">${icon('download')}${trHtml('serial.saveLog')}</button></div>
  </div>`;
}
function serialDebugComposer(serial,open,uploading){
  const debug=serialDebug(serial),presets=storedSerialCommands(),locked=!!debug.periodic||!!debug.file?.active;
  const endingSelect=`<select id="serial-ending" ${locked?'disabled':''}>${['LF','CRLF','CR','NONE'].map(value=>`<option ${value===serial.ending?'selected':''}>${value}</option>`).join('')}</select>`;
  return `<div class="serial-debug-composer" ${serialInputMode(serial)==='command'?'hidden':''}>
    <div class="serial-send-toolbar"><div class="serial-send-format"><span>${trHtml('serial.sendFormat')}</span><div class="serial-format-modes" role="group" aria-label="${trHtml('serial.sendFormat')}">${['text','hex'].map(format=>`<button type="button" data-serial-format="${format}" aria-pressed="${serial.format===format}" class="${serial.format===format?'selected':''}" ${locked?'disabled':''}>${format==='hex'?'HEX':trHtml('serial.text')}</button>`).join('')}</div></div><div class="serial-ending-field" ${serial.format==='text'?'':'hidden'}><label for="serial-ending">${trHtml('serial.lineEnding')}</label>${endingSelect}</div>
    <div class="serial-periodic-controls"><label class="serial-check serial-periodic"><input id="serial-periodic" type="checkbox" ${debug.periodic?'checked':''} ${!open||uploading||debug.file?.active?'disabled':''}>${trHtml('serial.periodic')}</label><label class="serial-inline-field serial-interval-field" for="serial-interval">${trHtml('serial.interval')}<input id="serial-interval" type="number" min="10" max="3600000" step="10" value="${debug.interval}" ${locked?'disabled':''}><span>ms</span></label></div></div>
    <label class="serial-draft-label" for="serial-send">${trHtml('serial.sendContent')}<span>Ctrl / ⌘ + Enter</span></label><textarea id="serial-send" rows="3" placeholder="${serial.format==='hex'?tr('serial.enterHexadecimalBytesEG7072696e'):tr('serial.enterDataToSend')}" spellcheck="false" ${uploading||locked?'disabled':''}>${esc(serial.format==='hex'?serial.hexDraft:serial.draft)}</textarea>
    <div class="serial-preset-row"><label class="serial-inline-field" for="serial-presets">${trHtml('serial.savedCommands')}<select id="serial-presets" ${locked||serialCommandsSaving?'disabled':''}><option value="">${trHtml('serial.chooseCommand')}</option>${presets.map((item,index)=>`<option value="${index}" ${String(serial.selectedCommand)===String(index)?'selected':''}>${esc(item.name)}</option>`).join('')}</select></label><button class="btn" id="serial-save-command" type="button" ${locked||serialCommandsSaving?'disabled':''}>${trHtml('serial.saveCommand')}</button><button class="btn" id="serial-delete-command" type="button" ${locked||serialCommandsSaving||!presets[serial.selectedCommand]?'disabled':''}>${trHtml('serial.deleteCommand')}</button></div>
    <div class="serial-send-bottom"><div class="serial-file-controls"><input id="serial-file" type="file" hidden><button class="btn" id="serial-file-send" type="button" ${!open||uploading||locked?'disabled':''}>${icon('upload')}${trHtml('serial.sendFile')}</button><button class="btn" id="serial-file-cancel" type="button" ${debug.file?.active?'':'hidden'}>${trHtml('serial.cancelSend')}</button><span id="serial-file-progress" role="status">${debug.file?esc(debug.file.name)+' · '+debug.file.sent.toLocaleString()+' / '+debug.file.size.toLocaleString()+' B':''}</span></div><button class="btn primary" id="serial-send-button" type="button" ${!open||serial.busy||uploading||locked||debug.sending?'disabled':disabled()}>${trHtml('serial.send')} ${icon('arrow')}</button></div><p class="serial-debug-hint">${trHtml('serial.fileHint')}</p>
  </div>`;
}
// Firmware PIKA_READ_FILE_BUFF_SIZE is 10 KiB; reserve the appended LF and
// the closing '#' (overwritten with NUL when the receiver sees '!').
const PIKA_SCRIPT_LIMIT=10*1024-2;
function pikaScriptPayload(source){
  let normalized=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  if(normalized.startsWith('#!')){
    const newline=normalized.indexOf('\n');
    normalized=newline<0?'':normalized.slice(newline+1);
  }
  const bytes=new TextEncoder().encode(normalized);
  if(!bytes.length)throw new Error(tr("common.theScriptFileIsEmpty"));
  if(bytes.length>PIKA_SCRIPT_LIMIT)throw new Error(tr("common.theScriptExceedsTheValueByteLimit",{value1:PIKA_SCRIPT_LIMIT}));
  if(normalized.includes('#!'))throw new Error(tr("common.theScriptContainsTheReservedProtocolMarker"));
  return new TextEncoder().encode(`#!\n${normalized}\n#!pika`);
}
function serialScriptButtonLabel(upload){
  if(!upload.active)return tr("serial.uploadAndRunScript");
  if(upload.phase==='transferring')return tr("serial.uploadingValue",{value1:upload.progress});
  if(upload.phase==='running')return tr("serial.scriptRunning");
  return upload.phase==='preparing'?tr("serial.preparingScript"):tr("serial.uploadAndRunScript");
}
function serialPage(){
  const serial=state.serial,open=serialRouteOpen(),commandMode=serialInputMode(serial)==='command',uploading=serialUploadLocksRoute(serial);
  const composer=serialDebugComposer(serial,open,uploading);
  const debug=serialDebug(serial);
  return heading('serial',tr("serial.serialChannelsAndTerminalCommunication"))+`<div class="feature-workspace serial-feature-workspace"><div class="feature-rail">${signalPanel('serial')}</div><section class="panel serial-terminal-panel ${commandMode?'command-mode':'button-mode'}"><div class="panel-title"><div><h2>${icon('serial')} ${trHtml("serial.terminal")}</h2><p>${serialCom(serial.port)} · ${serial.port}</p></div><div class="serial-panel-actions"><div class="serial-input-modes" role="group" aria-label="${trHtml("serial.inputMode")}"><button type="button" data-serial-mode="command" aria-pressed="${commandMode}" class="${commandMode?'selected':''}"${uploading?' disabled':''}>${trHtml("serial.commandLine")}</button><button type="button" data-serial-mode="button" aria-pressed="${!commandMode}" class="${commandMode?'':'selected'}"${uploading?' disabled':''}>${trHtml("serial.sendButton")}</button></div><button class="btn ghost serial-copy" id="serial-copy" type="button" title="${trHtml("serial.copySelectionOrCopyAllIfNothingIsSelected")}" aria-label="${trHtml("serial.copyTerminalContent")}">${icon('copy')}</button><button class="btn ghost" id="serial-clear">${trHtml("serial.clear")}</button></div></div><button class="btn ${open?'':'primary'}" id="serial-connect" hidden${disabled()}${serial.busy||uploading?' disabled':''}>${open?tr("serial.closeSerialPort"):tr("serial.openSerialPort")}</button>${serialDebugToolbar(serial)}<div class="serial-console-shell interactive"><div class="serial-console" id="serial-console" role="application" aria-label="${trHtml("serial.serialTerminal")}"></div></div><div class="serial-counter-row"><span>RX <b data-serial-rx-count>${debug.rx.toLocaleString()}</b> B</span><span>TX <b data-serial-tx-count>${debug.tx.toLocaleString()}</b> B</span><button type="button" class="serial-counter-reset" id="serial-reset-counts">${trHtml('serial.resetCounts')}</button></div>${composer}</section></div>${logPanel()}`;
}
function powerPage(){const s=state.supply,on=s.on&&state.connected,fault=s.shortCircuit&&state.connected,apply=supplyApplyView();return heading('power',tr("common.setTheOutputTargetThenConfirmToApplyIt"),`${metricSwitchMarkup()}<button class="btn" data-locate-vadj>${icon('cursor')}${trHtml("gpio.locate")}</button>`)+`<div class="supply-layout"><section class="supply-display"><div class="supply-top"><h2>${trHtml("common.liveOutput")}</h2><span class="tag ${fault?'warn':on?'':'off'}" data-supply-status>${fault?tr("common.faultLocked"):on?tr("common.outputOn"):tr("common.outputOff")}</span></div><div class="supply-value"><b data-supply-voltage>${on?measurementValue(state.supply,supplyVoltage().toFixed(2)):'0.00'}</b><span>V</span></div><div class="supply-sub">${trHtml("common.currentTarget")} <b data-supply-target>${s.target.toFixed(2)}</b> V</div><div class="supply-stats"><div><label>${trHtml("common.outputCurrent")}</label><b><span data-supply-current>${on?measurementValue(s,s.current):'0'}</span> <small>mA</small></b></div><div><label>${trHtml("common.outputPower")}</label><b><span data-supply-power>${on?measurementValue(s,s.power.toFixed(2)):'0.00'}</span> <small>W</small></b></div></div>${measurementHealthMarkup('supply',s)}${chartFrameMarkup({key:'supply',hostId:'supply-chart',target:s,label:tr("navigation.power")})}</section><section class="panel"><div class="panel-title"><h2>${trHtml("common.outputSettings")}</h2><span class="micro">${trHtml("common.005VSteps")}</span></div><div class="field"><label for="voltage-number">${trHtml("common.targetVoltage")}</label><div class="voltage-draft"><input id="voltage-number" type="number" min="1.3" max="4.4" step="0.05" value="${s.draft.toFixed(2)}"><span>V</span></div></div><input id="voltage-slider" type="range" min="1.3" max="4.4" step="0.05" value="${s.draft}" aria-label="${trHtml("common.targetVoltageSlider")}"><div class="slider-values"><span>1.30 V</span><span>4.40 V</span></div><div class="presets" role="group" aria-label="${trHtml("common.targetVoltagePresets")}">${VOLTAGE_PRESETS.map(v=>{const selected=Math.abs(v-s.draft)<.01;return `<button class="btn ${selected?'primary':''}" data-voltage="${v}" aria-pressed="${selected}">${v.toFixed(1)} V</button>`;}).join('')}</div><div class="field"><label for="current-limit">${trHtml("common.currentLimit100ValueMa",{value1:MAX_DCDC_CURRENT_MA})}</label><input id="current-limit" type="number" min="100" max="${MAX_DCDC_CURRENT_MA}" step="100" value="${s.draftLimit}"></div><button class="btn primary full" id="apply-supply" aria-disabled="${apply.blocked}" aria-busy="${s.applying}" ${apply.disabled?'disabled':''}>${tr("common.applyVoltageAndCurrentLimit")}</button>${fault?`<button class="btn full fault-action" id="clear-dcdc-fault">${trHtml("common.clearFaultLock")}</button>`:''}<div class="output-row"><div><b>${trHtml("common.outputEnable")}</b><p>${fault?tr("common.clearTheOvercurrentOrShortCircuitFaultFirst"):on?tr("common.powerOutputIsOn"):tr("common.powerOutputIsOff")}</p></div>${switchButton('power',on,tr("common.enableAdjustablePowerOutput"),fault?' disabled':'')}</div></section></div>${logPanel()}`;}
async function toggleOutput(id){
  const device=activeDevice(),session=state,deviceId=activeDeviceId;
  if(!serviceConnected||!session.connected||session.pendingOutputs.has(id))return;
  let current,action,payload,message,commit;
  if(/^usb[234]$/.test(id)){
    const port=session.usb.find(item=>item.id===Number(id.slice(3))),index=session.usb.indexOf(port);
    if(!port||port.overcurrent||session.calibratingPorts)return;
    current=port.on;action='ports.set';payload={port:index,enabled:!current};
    message=msg('common.usbValuePowerValue',{value1:port.id,value2:current?msg('common.off2'):msg('common.on')});
    commit=result=>{const sample=result?.find?.(item=>item.port===index);if(typeof sample?.enabled!=='boolean')return;port.overcurrent=port.overcurrent||!!sample.overcurrent;port.on=!port.overcurrent&&sample.enabled;return port.on;};
  }else if(id==='power'){
    const supply=session.supply;if(supply.shortCircuit||supply.applying)return;
    current=supply.on;action='dcdc.set';payload={targetMv:Math.round(supply.target*1000),maxCurrentMa:supply.limit,enabled:!current};
    message=msg('common.adjustablePowerOutputValue',{value1:current?msg('common.off2'):msg('common.on')});
    commit=result=>{if(typeof result?.enabled!=='boolean')return;supply.shortCircuit=supply.shortCircuit||!!result.shortCircuit;supply.on=!supply.shortCircuit&&result.enabled;return supply.on;};
  }else if(/^mag[012]$/.test(id)){
    const channel=Number(id.slice(3));current=session.magnetic[channel];action='magnetic.set';payload={channel,enabled:!current};
    message=msg('common.magneticChannelValuePowerValue',{value1:channel+1,value2:current?msg('common.off2'):msg('common.on')});
    commit=result=>{const sample=result?.find?.(item=>item.channel===channel);if(typeof sample?.enabled!=='boolean')return;session.magnetic[channel]=sample.enabled;return sample.enabled;};
  }else return;
  const operation={enabled:!current};
  // Capture ownership before awaiting: changing pages/devices must not redirect
  // the response, and a disconnect invalidates all outstanding operations.
  const isCurrent=()=>devices.includes(device)&&session.connected&&session.pendingOutputs.get(id)===operation;
  session.pendingOutputs.set(id,operation);updateOutputSwitch(id,current);
  let structureChanged=false,refreshApplied=false;
  try{
    const response=await backend.command(deviceId,action,payload);
    if(!isCurrent())return;
    const previousStructure=renderStructure(session),enabled=commit(response?.result);
    structureChanged=previousStructure!==renderStructure(session);
    if(enabled!==operation.enabled)throw new Error(tr('common.outputStateNotApplied'));
    log(message,'SYSTEM',deviceId);if(state===session)toast(message);
  }catch(error){
    if(!isCurrent())return;
    log(error.message,'ERROR',deviceId);if(state===session)toast(error.message);
    // A timeout may mean the write succeeded but its reply was lost. Read the
    // hardware before settling; if that also fails, use the latest known state.
    try{
      const response=await backend.command(deviceId,'refresh',{});
      if(isCurrent()&&response?.result?.id===deviceId){const previousStructure=renderStructure(session),wasConnected=session.connected;syncBackendDevice(response.result,device);refreshApplied=true;structureChanged=structureChanged||previousStructure!==renderStructure(session)||wasConnected!==session.connected;}
    }catch{}
  }finally{
    const owned=session.pendingOutputs.get(id)===operation;
    if(owned)session.pendingOutputs.delete(id);
    if((owned||refreshApplied)&&state===session)refreshFromBackend(structureChanged);
  }
}
function wireCharts(){
  if(state.page==='usb')state.usb.forEach(port=>{const chart=mountChart(`usb-chart-${port.id}`,`usb-${port.id}`,{view:port.view,label:`USB ${port.id}`});if(!chart)return;port.view=chart.view;chart.setSmoothing(port.smoothing);chart.setData(port.samples,{on:state.connected&&port.on,paused:port.paused});});
  if(state.page==='power'){const chart=mountChart('supply-chart','supply',{view:state.supply.view,label:tr("common.adjustablePowerOutput")});if(chart){state.supply.view=chart.view;chart.setData(state.supply.samples,{on:state.connected&&state.supply.on,paused:!state.supply.on});}}
  $$('[data-metric]').forEach(b=>b.onclick=()=>applyChartMetric(b.dataset.metric));
  $$('[data-chart-zoom]').forEach(b=>b.onclick=()=>HubChart.get(b.closest('.chart-frame')?.dataset.chartKey)?.zoom(b.dataset.chartZoom==='in'?0.6:1.7));
  $$('[data-chart-reset]').forEach(b=>b.onclick=()=>HubChart.get(b.closest('.chart-frame')?.dataset.chartKey)?.reset());
  $$('[data-record-duration]').forEach(input=>input.oninput=()=>{const key=input.dataset.recordDuration,entry=recordingTarget(key);if(entry&&setRecordingDuration(entry.target,input))syncRecordingControl(key,entry.target);});
  $$('[data-record-toggle]').forEach(button=>button.onclick=()=>{const key=button.dataset.recordToggle,entry=recordingTarget(key);if(!entry)return;if(entry.target.recording.active){completeChartRecording(entry.target,true);return;}const input=$(`[data-record-duration="${CSS.escape(key)}"]`);if(input&&setRecordingDuration(entry.target,input))startChartRecording(key,entry.target,entry.label);});
  $$('[data-record-download]').forEach(button=>button.onclick=()=>{const entry=recordingTarget(button.dataset.recordDownload);if(entry)downloadChartRecording(entry.target);});
  syncVisibleRecordingControls();
}
function applyChartMetric(metric){
  if(!CHART_METRICS[metric])return;
  if(state.page==='power')state.supplyChartMetric=metric;
  else if(state.page==='usb')state.usbChartMetric=metric;
  else return;
  $$('[data-metric]').forEach(option=>{const active=option.dataset.metric===metric;option.classList.toggle('active',active);option.setAttribute('aria-pressed',String(active));});
  HubChart.all().forEach(chart=>chart.setMetric(metric));
}
function wirePage(){
  wireOfflineSessionClear();
  $$('[data-go]').forEach(b=>b.onclick=()=>{location.hash=b.dataset.go;});
  $$('[data-locate-view]').forEach(b=>b.onclick=()=>locateCad({view:b.dataset.locateView}));
  $$('[data-locate-vadj]').forEach(b=>b.onclick=()=>locateCad({target:'U27',view:'right',pins:[VADJ_PIN]}));
  $$('[data-connection-toggle]').forEach(button=>button.onclick=toggleConnection);
  $$('[data-toggle]').forEach(b=>b.onclick=()=>toggleOutput(b.dataset.toggle));$$('[data-all-off]').forEach(b=>b.onclick=openPowerOffDialog);
  $$('[data-bulk-toggle]').forEach(button=>button.onclick=()=>{const control=bulkOutputControl(button.dataset.bulkToggle,button.dataset.bulkVariant);if(button.disabled||control.blocked)return;runBulkOutputAction(activeDeviceId,control.action);});
  $$('[data-clear-logs]').forEach(b=>b.onclick=()=>{state.logs=[];renderLogs();updateActivity();});
  if(state.page==='i2c')wireI2c();if(state.page==='gpio')wireGpio();if(state.page==='serial')wireSerial();if(state.page==='power')wirePower();if(state.page==='firmware')wireFirmware();
  if(state.page==='usb'||state.page==='power')wireCharts();
  $$('[data-pause]').forEach(b=>b.onclick=()=>{const port=state.usb.find(item=>item.id===+b.dataset.pause);if(!port)return;if(port.recording.active){toast(msg("chart.cannotPauseWhileRecording"));syncRecordingControl('usb-'+port.id,port);return;}setUsbChartPaused(port,!port.paused);chartPauseLabel(b,port.paused);syncRecordingControl('usb-'+port.id,port);HubChart.get('usb-'+port.id)?.setData(port.samples,{on:state.connected&&port.on,paused:port.paused});log(msg("common.usbValueChartValue",{value1:port.id,value2:port.paused?msg("chart.pause"):msg("chart.resume")}));});
  $$('[data-smooth]').forEach(b=>b.onclick=()=>{const port=state.usb.find(item=>item.id===+b.dataset.smooth);if(!port)return;port.smoothing=!port.smoothing;chartSmoothLabel(b,port.smoothing);HubChart.get('usb-'+port.id)?.setSmoothing(port.smoothing);log(msg("common.usbValueChartFilterValue",{value1:port.id,value2:port.smoothing?msg("common.on"):msg("common.off2")}));});
  if($('#usb-calibrate'))$('#usb-calibrate').onclick=openUsbCalibrationDialog;
  $$('[data-clear-port]').forEach(button=>button.onclick=async()=>{const port=+button.dataset.clearPort;try{await sendCommand('ports.clearFault',{port},msg("common.usbValueFaultCleared",{value1:state.usb[port].id}));}catch{}});
}
async function uploadFirmware(){
  const firmware=state.firmware,deviceId=activeDeviceId;
  if(!serviceConnected||!state.connected||firmware.pending||firmware.requested||firmware.inspecting||!firmware.file||!firmware.version)return;
  if(!/\.rbl$/i.test(firmware.file.name)||firmware.file.size>0x60000||firmware.file.size<=224){
    firmware.error=msg("common.selectAnRblFirmwarePackageUpTo384Kib");render();return;
  }
  firmware.pending=true;firmware.error='';firmware.phase='preparing';firmware.transferred=0;firmware.size=firmware.file.size;render();
  try{
    await backend.uploadFirmware(deviceId,firmware.file);
    firmware.requested=true;
    firmware.phase='rebooting';
    toast(msg("common.firmwareTransferredTheDeviceIsRestartingToInstallIt"));
  }catch(error){
    firmware.requested=false;
    firmware.phase='failed';firmware.error=error.message;
    toast(msg("common.firmwareTransferFailedValue",{value1:error.message}));
  }finally{
    firmware.pending=false;
    if(state.page==='firmware')render();
  }
}
function refreshFirmwareLibrary(force=false){
  if(firmwareLibraryRequest)return force?firmwareLibraryRequest.then(()=>refreshFirmwareLibrary()):firmwareLibraryRequest;
  firmwareLibrary.loading=true;firmwareLibrary.error='';if(state.page==='firmware')render();
  firmwareLibraryRequest=(async()=>{
    try{firmwareLibrary.files=await backend.listFirmwareLibrary();}
    catch(error){firmwareLibrary.error=error.message;}
    finally{firmwareLibrary.loading=false;if(state.page==='firmware')render();}
  })().finally(()=>{firmwareLibraryRequest=null;});
  return firmwareLibraryRequest;
}
function syncFirmwareFolderControl(){
  const button=$('#open-firmware-folder'),error=$('#firmware-folder-error');
  if(button){button.disabled=firmwareLibrary.opening||!serviceConnected;button.setAttribute('aria-busy',String(firmwareLibrary.opening));}
  if(error){error.hidden=!firmwareLibrary.folderError;error.textContent=firmwareLibrary.folderError||'';}
}
async function openFirmwareFolder(){
  if(firmwareLibrary.opening||!serviceConnected)return;
  firmwareLibrary.opening=true;firmwareLibrary.folderError='';syncFirmwareFolderControl();
  try{await backend.openFirmwareFolder();}
  catch(error){firmwareLibrary.folderError=error.message;}
  finally{firmwareLibrary.opening=false;syncFirmwareFolderControl();}
}
async function selectFirmware(file,libraryId=''){
  const firmware=state.firmware,selection=++firmware.selectionId;
  firmware.file=file;firmware.libraryId=libraryId;firmware.version='';firmware.protocolVersion='';firmware.inspecting=!!file||!!libraryId;firmware.error='';firmware.phase='idle';firmware.requested=false;render();
  if(!file&&!libraryId)return;
  try{
    const selected=file||await backend.readFirmwareLibraryFile(libraryId);
    if(firmware.selectionId!==selection)return;
    firmware.file=selected;
    if(!/\.rbl$/i.test(selected.name))throw new Error(tr("common.selectAnRblFirmwarePackage"));
    const result=await backend.inspectFirmware(selected,{reuseExisting:!!libraryId});
    if(firmware.selectionId===selection){
      firmware.version=result.version;firmware.protocolVersion=result.protocolVersion||'';firmware.libraryId=result.filename||libraryId;
      if(result.filename&&result.filename!==selected.name)firmware.file=new File([selected],result.filename,{type:selected.type,lastModified:selected.lastModified});
      refreshFirmwareLibrary(true);
    }
  }catch(error){if(firmware.selectionId===selection){firmware.error=error.message;if(libraryId){firmware.file=null;firmware.libraryId='';}}}
  finally{if(firmware.selectionId===selection){firmware.inspecting=false;if(state.firmware===firmware&&state.page==='firmware')render();}}
}
function wireFirmware(){
  const button=$('#enter-firmware-update'),input=$('#firmware-file'),library=$('#firmware-library'),refresh=$('#refresh-firmware-library'),folder=$('#open-firmware-folder');
  if(button)button.onclick=uploadFirmware;
  if(input)input.onchange=()=>selectFirmware(input.files?.[0]||null);
  if(library)library.onchange=()=>selectFirmware(null,library.value);
  if(refresh)refresh.onclick=()=>refreshFirmwareLibrary();
  if(folder)folder.onclick=openFirmwareFolder;
  syncFirmwareFolderControl();
}
function parseHex(v,max){v=String(v).trim().replace(/^0x/i,'');return /^[0-9a-f]+$/i.test(v)&&parseInt(v,16)<=max?parseInt(v,16):null;}
function parseI2cRegisterAddress(value,width){
  if(![8,16,24,32].includes(Number(width)))return null;
  const hex=String(value).replace(/^0x/i,'');
  return new RegExp(`^[0-9a-f]{1,${Number(width)/4}}$`,'i').test(hex)?parseInt(hex,16):null;
}
function i2cRegisterAddressMessage(width){return tr('i2c.registerAddressFormat',{value1:width,value2:Number(width)/4});}
function updateI2cRegisterValidation(s){
  const input=$('#register');if(!input)return;
  const message=parseI2cRegisterAddress(s.register,s.width)===null?i2cRegisterAddressMessage(s.width):'';
  input.maxLength=Number(s.width)/4+(/^0x/i.test(s.register)?2:0);
  input.setCustomValidity(message);input.setAttribute('aria-invalid',String(!!message));
  const error=$('#register-error');error.textContent=message;error.hidden=!message;
}
function updateI2cScanValidation(s){
  const start=parseHex(s.start,0xfe),end=parseHex(s.end,0xfe);
  const invalidStart=start===null||(start&1)!==0,invalidEnd=end===null||(end&1)!==0;
  const reversed=!invalidStart&&!invalidEnd&&start>end;
  const message=invalidStart||invalidEnd||reversed?tr("i2c.scanRangeError"):"";
  for(const [selector,invalid] of [['#scan-start',invalidStart||reversed],['#scan-end',invalidEnd||reversed]]){
    const input=$(selector);if(!input)continue;
    input.setCustomValidity(invalid?message:"");input.setAttribute("aria-invalid",String(invalid));
  }
  const error=$("#scan-range-error");if(error){error.textContent=message;error.hidden=!message;}
  // Controls use 8-bit write addresses; the firmware protocol takes 7-bit addresses.
  return message?null:{startAddress:start>>1,endAddress:end>>1};
}
function hexBytes(text,maxBytes=240){const tokens=text.trim().split(/\s+/).filter(Boolean);if(!tokens.length||tokens.length>maxBytes||tokens.some(x=>!/^([0-9a-f]{2})$/i.test(x)))return null;return tokens.map(x=>parseInt(x,16));}
// Keep partial bytes editable; hexBytes still rejects incomplete data before sending.
function wireI2cHexInput(field,maxBytes,onChange){
  field.i2cHexValue=field.value;field.spellcheck=false;
  let selection=null;
  const apply=()=>{
    const raw=field.value,digits=raw.replace(/\s/g,''),requested=Number(maxBytes()),limit=Number.isInteger(requested)&&requested>=1&&requested<=240?requested:240;
    if(field.disabled||field.readOnly||!/^[0-9a-f\s]*$/i.test(raw)||digits.length>limit*2){
      field.value=field.i2cHexValue;
      if(selection)field.setSelectionRange(selection.start,selection.end,selection.direction);
      selection=null;return;
    }
    const start=field.selectionStart,end=field.selectionEnd,direction=field.selectionDirection;
    const formatted=(digits.toUpperCase().match(/.{1,2}/g)||[]).join(' ');
    const position=offset=>{
      const count=raw.slice(0,offset).replace(/\s/g,'').length;
      return Math.min(formatted.length,count+Math.floor(count/2));
    };
    if(raw!==formatted){field.value=formatted;field.setSelectionRange(position(start),position(end),direction);}
    field.i2cHexValue=field.value;selection=null;onChange(field.value);
  };
  field.onbeforeinput=event=>{
    field.i2cHexValue=field.value;
    const start=field.selectionStart,end=field.selectionEnd;
    selection={start,end,direction:field.selectionDirection};
    if(field.disabled||field.readOnly||start!==end)return;
    // Deleting a generated separator must also delete a digit, or formatting
    // would put the separator back and trap the caret at the same position.
    const backward=event.inputType==='deleteContentBackward'&&field.value[start-1]===' ';
    const forward=event.inputType==='deleteContentForward'&&field.value[start]===' ';
    if(backward||forward){event.preventDefault();field.setRangeText('',backward?start-2:start,backward?start:start+2,'end');apply();}
  };
  field.oninput=apply;
}
function currentI2cConnection(deviceId,owner,epoch){return !!owner?.connected&&owner.connectionEpoch===epoch&&devices.find(device=>device.id===deviceId)?.session===owner;}
function i2cSlaveRegisterMax(width){
  const bytes=Number(width);
  return Number.isInteger(bytes)&&bytes>=0&&bytes<=4?(bytes===0?0:2**(bytes*8)-1):null;
}
function updateI2cSlaveAddressInputs(slave){
  const maximum=i2cSlaveRegisterMax(slave.width),digits=Math.max(2,Number(slave.width)*2);
  $('.i2c-slave-activity')?.setAttribute('data-register-width',slave.width);
  $$('[data-slave-field="offset"]').forEach(field=>{
    field.maxLength=digits;
    field.title=Number(slave.width)===0?tr('i2c.slaveNoRegisterAddressHint'):tr('i2c.slaveRegisterAddressHint',{value1:Number(slave.width)*8,value2:digits,value3:i2cOffsetHex(maximum)});
    field.setAttribute('aria-invalid',String(maximum===null||parseHex(field.value,maximum)===null));
  });
}
async function slaveCommand(deviceId,bus,command,payload={}){
  const owner=devices.find(device=>device.id===deviceId)?.session,epoch=owner?.connectionEpoch;
  if(!currentI2cConnection(deviceId,owner,epoch))throw new Error(tr('common.deviceDisconnected'));
  const response=await backend.command(deviceId,'i2c.slave',{bus,command,...payload});
  if(!currentI2cConnection(deviceId,owner,epoch))throw new Error(tr('common.deviceDisconnected'));
  return response.result;
}
function slaveMappings(slave){
  const used=new Set();
  if(slave.mappings.length>32)throw new Error(tr("common.upTo32RegistersCanBeConfigured"));
  const maximum=i2cSlaveRegisterMax(slave.width);
  if(maximum===null)throw new Error(tr('common.invalidRegisterAddressWidth'));
  let total=0;
  return slave.mappings.map((row,index)=>{
    const offset=parseHex(row.offset,maximum),length=Number(row.length),data=row.data.trim()?hexBytes(row.data):[];
    if(offset===null)throw new Error(tr('common.registerValueAddressInvalidForWidth',{value1:index+1,value2:Number(slave.width)*8}));
    if(used.has(offset))throw new Error(tr("common.registerValueAddressIsDuplicated",{value1:index+1}));
    if(!Number.isInteger(length)||length<1||length>240)throw new Error(tr("common.registerValueLengthMustBe1240Bytes",{value1:index+1}));
    if(!data||data.length>length)throw new Error(tr("common.registerValueDataMustNotExceedValueHexBytes",{value1:index+1,value2:length}));
    used.add(offset);
    total+=length;
    if(total>1024)throw new Error(tr("common.totalRegisterDataMustNotExceed1Kb"));
    return {offset,length,data};
  });
}
async function slaveMemoryWrite(deviceId,bus,offset,length,data){
  await slaveCommand(deviceId,bus,8,{offset,length});
  if(data.length)await slaveCommand(deviceId,bus,3,{offset,data});
}
async function slaveMemoryRead(deviceId,bus,offset,length){
  const result=await slaveCommand(deviceId,bus,4,{offset,length});
  if(result.data?.length!==length)throw new Error(tr("common.slaveRegisterReadLengthMismatch"));
  return result.data;
}
async function refreshI2cSlaveMemory(deviceId,bus,owner,slave,force=false){
  const revision=slave.memoryRevision||0;
  const directory=await slaveCommand(deviceId,bus,10),addressBytes=directory.directoryAddressBytes,descriptors=directory.data||[],stride=addressBytes+2;
  if(![2,4].includes(addressBytes)||descriptors.length%stride!==0||descriptors.length/stride>32)throw new Error(tr("common.invalidSlaveRegisterDirectoryFormat"));
  const rows=[],used=new Set();let total=0;
  for(let index=0;index<descriptors.length;index+=stride){
    let offset=0;for(let byte=0;byte<addressBytes;byte++)offset+=descriptors[index+byte]*2**(byte*8);
    const length=descriptors[index+addressBytes]|(descriptors[index+addressBytes+1]<<8);
    total+=length;
    if(!Number.isInteger(offset)||offset<0||offset>0xffffffff||used.has(offset)||length<1||length>240||total>1024)throw new Error(tr("common.invalidSlaveRegisterDirectoryContent"));
    used.add(offset);
    const data=await slaveMemoryRead(deviceId,bus,offset,length);
    rows.push({offset:i2cOffsetHex(offset),length:String(length),data:data.map(i2cHex).join(' '),deviceOffset:offset});
  }
  // A readback started before submission must not overwrite the newly synced map.
  if(!owner.connected||slave.busy||(slave.memoryRevision||0)!==revision||(!force&&slave.mappingDirty))return;
  if(!force&&!rows.length&&!slave.memorySynced)return;
  const current=new Map(slave.mappings.map(row=>[parseHex(row.offset,0xffffffff),row]));
  const updated=rows.map(row=>({...row,id:current.get(parseHex(row.offset,0xffffffff))?.id??slave.nextId++}));
  const changed=updated.length!==slave.mappings.length||updated.some((row,index)=>Object.keys(rows[index]).some(key=>row[key]!==slave.mappings[index]?.[key]));
  if(changed||force)slave.mappings=updated;
  slave.memorySynced=true;
  if(force)slave.mappingDirty=false;
  if((changed||force)&&activeDeviceId===deviceId&&state.page==='i2c'&&state.i2c.bus===bus&&state.i2c.role==='slave')renderI2cSlave();
}
function applyI2cSlaveState(deviceId,bus,result,renderChanged=true){
  const owner=devices.find(device=>device.id===deviceId)?.session,slave=owner?.i2c.slaves[bus];
  if(!owner?.connected||!slave)return;
  const wasActive=slave.active,wasRole=owner.i2c.roles[bus],oldAddress=slave.address,oldWidth=slave.width;
  slave.active=!!result.active;slave.loaded=true;
  if(slave.active){
    if(!wasActive)slave.lastMemoryPoll=0;
    slave.address=i2cHex(result.address<<1);
    slave.width=String(result.registerAddressWidth);
    owner.i2c.roles[bus]='slave';
  }
  const changed=wasActive!==slave.active||wasRole!==owner.i2c.roles[bus]||oldAddress!==slave.address||oldWidth!==slave.width;
  if(renderChanged&&changed&&activeDeviceId===deviceId&&state.page==='i2c'&&state.i2c.bus===bus){
    if(state.i2c.role==='slave')renderI2cSlave();else render();
  }
}
async function loadI2cSlaveState(deviceId=activeDeviceId,bus=state.i2c.bus,notifyError=true){
  const owner=devices.find(device=>device.id===deviceId)?.session,slave=owner?.i2c.slaves[bus];
  if(!owner?.connected||!slave||slave.busy||slave.polling)return;
  const epoch=owner.connectionEpoch;
  slave.polling=true;slave.lastStatusPoll=Date.now();
  try{
    const result=await slaveCommand(deviceId,bus,0);
    if(owner.connected&&!slave.busy)applyI2cSlaveState(deviceId,bus,result);
  }catch(error){if(currentI2cConnection(deviceId,owner,epoch)&&notifyError&&activeDeviceId===deviceId&&owner.i2c.role==='slave')toast(error.message);}
  finally{if(currentI2cConnection(deviceId,owner,epoch))slave.polling=false;}
}
async function syncI2cSlaveMappings(deviceId,bus,slave,mappings){
  // Probe before clearing anything: older firmware only implements the original
  // 1 KiB address window and would reject or truncate a wide logical address.
  if(mappings.some(mapping=>mapping.offset>1023||mapping.offset+mapping.length>1024)){
    const directory=await slaveCommand(deviceId,bus,10);
    if(directory.directoryAddressBytes!==4)throw new Error(tr('common.slaveWideAddressesNeedFirmware'));
  }
  slave.mappingDirty=true;slave.memoryRevision=(slave.memoryRevision||0)+1;
  await slaveCommand(deviceId,bus,6);
  for(const mapping of mappings)await slaveMemoryWrite(deviceId,bus,mapping.offset,mapping.length,mapping.data);
  slave.mappings.forEach(row=>{row.deviceOffset=parseHex(row.offset,0xffffffff);delete row.dirty;delete row.localOnly;});
  slave.mappingDirty=false;slave.memorySynced=true;
}
async function syncI2cSlave(){
  const owner=state,deviceId=activeDeviceId,bus=owner.i2c.bus,slave=owner.i2c.slaves[bus],epoch=owner.connectionEpoch;
  if(!owner.connected||slave.active||slave.busy)return;
  let mappings;
  try{mappings=slaveMappings(slave);}catch(error){toast(error.message);return;}
  slave.busy=true;slave.syncing=true;updateI2cSlaveSyncControls(slave);
  try{
    const status=await slaveCommand(deviceId,bus,0);
    applyI2cSlaveState(deviceId,bus,status,false);
    if(status.active)throw new Error(tr("common.stopSlaveEmulationBeforeSyncing"));
    await syncI2cSlaveMappings(deviceId,bus,slave,mappings);
    toast(msg("common.registerMappingSynced"));log(msg("common.valueSlaveRegisterMappingSynced",{value1:bus}),'I2C',deviceId);
  }catch(error){if(currentI2cConnection(deviceId,owner,epoch)){toast(msg("common.registerSyncFailedValue",{value1:error.message}));log(msg("common.valueSlaveRegisterSyncFailedValue",{value1:bus,value2:error.message}),'ERROR',deviceId);}}
  finally{
    if(currentI2cConnection(deviceId,owner,epoch)){
      slave.busy=false;slave.syncing=false;
      if(activeDeviceId===deviceId&&state.page==='i2c'&&state.i2c.bus===bus){
        if(slave.active)renderI2cSlave();else updateI2cSlaveSyncControls(slave);
      }
    }
  }
}
function updateI2cSlaveSyncControls(slave){
  const root=$('.i2c-slave-layout');if(!root)return;
  root.setAttribute('aria-busy',String(!!slave.syncing));
  const configImport=$('#slave-config-import');if(configImport)configImport.disabled=slave.active||slave.busy;
  // ARIA locking preserves the controls' appearance and keyboard focus during sync.
  $$('button',root).forEach(button=>{
    if(slave.syncing&&!button.disabled)button.setAttribute('aria-disabled','true');
    else button.removeAttribute('aria-disabled');
  });
  $$('[data-slave-field]',root).forEach(field=>field.readOnly=slave.busy);
  const sync=$('#slave-sync');sync.classList.toggle('outline-accent',slave.mappingDirty);sync.setAttribute('aria-busy',String(!!slave.syncing));
  setText('#slave-sync span',slave.syncing?tr("i2c.syncing"):tr("i2c.sync"));
}
async function toggleI2cSlave(){
  const ownerId=activeDeviceId,owner=state,bus=owner.i2c.bus,slave=owner.i2c.slaves[bus],epoch=owner.connectionEpoch;
  if(!owner.connected||slave.busy)return;
  let address,mappings;
  if(!slave.active){
    const display=slave.address===null?null:parseHex(slave.address,255);
    if(display===null||(display&1)!==0||display<0x10||display>0xEE){toast(msg("common.selectAnEven8BitWriteAddressIn0x10"));return;}
    address=display>>1;
    try{mappings=slaveMappings(slave);}catch(error){toast(error.message);return;}
  }
  slave.busy=true;renderI2cSlave();
  try{
    const current=await slaveCommand(ownerId,bus,0);
    if(current.active!==slave.active||(current.active&&(slave.address!==i2cHex(current.address<<1)||slave.width!==String(current.registerAddressWidth)))){
      applyI2cSlaveState(ownerId,bus,current,false);
      toast(msg("common.slaveStateChangedCheckItAndRetry"));
      return;
    }
    if(slave.active){
      await slaveCommand(ownerId,bus,2);
      slave.active=false;log(msg("common.valueSlaveEmulationStopped",{value1:bus}),'I2C',ownerId);
    }else{
      await syncI2cSlaveMappings(ownerId,bus,slave,mappings);
      await slaveCommand(ownerId,bus,1,{address,registerAddressWidth:Number(slave.width)});
      slave.active=true;slave.events=[];slave.dropped=0;slave.nextGroupId=0;slave.openGroupId=null;
      log(msg("common.valueSlaveEmulationStarted8Bit0xvalue",{value1:bus,value2:i2cHex(address<<1)}),'I2C',ownerId);
    }
  }catch(error){if(currentI2cConnection(ownerId,owner,epoch)){toast(error.message);log(msg("common.valueSlaveOperationFailedValue",{value1:bus,value2:error.message}),'ERROR',ownerId);}}
  finally{
    if(currentI2cConnection(ownerId,owner,epoch)){
      try{applyI2cSlaveState(ownerId,bus,await slaveCommand(ownerId,bus,0),false);}catch{}
      if(currentI2cConnection(ownerId,owner,epoch)){slave.busy=false;if(activeDeviceId===ownerId&&state.page==='i2c'&&state.i2c.bus===bus)renderI2cSlave();}
    }
  }
}
function renderI2cSlave(scrollMode='preserve'){
  if(state.page!=='i2c'||state.i2c.role!=='slave')return;
  const list=$('.i2c-slave-maps'),events=$('.i2c-slave-events');
  if(!list||!events){render();return;}
  const owner=state,bus=owner.i2c.bus,slave=owner.i2c.slaves[bus],locked=slave.active||(slave.busy&&!slave.syncing);
  const listTop=list.scrollTop,eventTop=events.scrollTop,followEvents=events.scrollHeight-eventTop-events.clientHeight<=24;
  const existing=new Map($$('[data-slave-row]',list).map(element=>[Number(element.dataset.slaveRow),element]));
  const ids=new Set(slave.mappings.map(row=>row.id));
  existing.forEach((element,id)=>{if(!ids.has(id))element.remove();});
  // Reuse unchanged rows so synchronization preserves focus, selection and scroll.
  let cursor=$('.i2c-slave-map-columns',list).nextSibling;
  slave.mappings.forEach((row,index)=>{
    let element=existing.get(row.id);
    if(!element){
      const template=document.createElement('template');template.innerHTML=i2cSlaveMappingMarkup(row,index,slave);
      element=template.content.firstElementChild;wireI2cSlaveRow(element,owner,bus);
    }
    if(element!==cursor)list.insertBefore(element,cursor);
    cursor=element.nextSibling;
    $$('[data-slave-field]',element).forEach(field=>{
      const name=field.dataset.slaveField,value=String(row[name]);
      if(field.value!==value)field.value=value;
      if(field.getAttribute('value')!==value)field.setAttribute('value',value);
      if(name==='data')field.i2cHexValue=value;
      field.disabled=slave.active;field.readOnly=slave.busy;
      field.setAttribute('aria-label',tr("common.registerValueValue",{value1:index+1,value2:name==='offset'?tr("i2c.address"):name==='length'?tr("common.lengthInBytes"):tr("common.dataInHexadecimalBytes")}));
    });
    const remove=$('[data-slave-remove]',element);remove.disabled=locked;remove.setAttribute('aria-label',tr("i2c.deleteRegisterValue",{value1:index+1}));
  });
  const status=$('#i2c-slave-status');status.classList.toggle('off',!slave.active);setText('#i2c-slave-status',slave.active?tr("i2c.listening"):tr("i2c.notStarted"));
  $('#route-status').classList.toggle('off',!owner.connected);
  setText('#route-status',!owner.connected?tr("common.deviceOffline"):slave.active?tr("common.slaveRunning"):tr("common.slaveReadyToStart"));
  setText('#slave-address',slave.address?`0x${slave.address}`:tr("i2c.notSelected"));
  const reference=$('#i2c-slave-address-reference'),referenceMarkup=i2cSlaveAddressReference(slave.address);
  if(reference.innerHTML!==referenceMarkup)reference.innerHTML=referenceMarkup;
  $$('[data-slave-address]').forEach(button=>{
    const address=Number(button.dataset.slaveAddress),selected=slave.address===i2cHex(address);
    button.disabled=locked||address<0x10||address>0xEE;button.classList.toggle('chosen',selected);button.setAttribute('aria-pressed',String(selected));
    button.setAttribute('aria-label',tr("i2c.value8BitWriteAddress0xvalue7BitAddress",{value1:selected?tr("i2c.deselect"):tr("i2c.select"),value2:i2cHex(address),value3:i2cHex(address>>1)}));
  });
  const width=$('#slave-width'),wrapper=width.closest('.custom-select');width.disabled=locked;
  if(width.value!==slave.width){width.value=slave.width;width.dispatchEvent(new Event('change',{bubbles:true}));}
  if(wrapper){$('.custom-select-trigger',wrapper).disabled=locked;if(locked)closeCustomSelect(wrapper);}
  const master=$('[data-i2c-role="master"]');master.disabled=slave.active;
  if(slave.active)master.title=tr("i2c.stopSlaveEmulationOnThisBusFirst");else master.removeAttribute('title');
  $('#slave-add').disabled=locked;$('#slave-refresh').disabled=!owner.connected||(slave.busy&&!slave.syncing);
  const sync=$('#slave-sync');sync.disabled=locked||!owner.connected;sync.classList.toggle('outline-accent',slave.mappingDirty);sync.setAttribute('aria-busy',String(!!slave.syncing));
  setText('#slave-sync span',slave.syncing?tr("i2c.syncing"):tr("i2c.sync"));
  const toggle=$('#slave-toggle');toggle.disabled=(slave.busy&&!slave.syncing)||!owner.connected;toggle.classList.toggle('primary',!slave.active);
  setText('#slave-toggle',slave.busy&&!slave.syncing?tr("i2c.working"):slave.active?tr("i2c.stopEmulation"):tr("i2c.startEmulation"));
  const eventMarkup=i2cSlaveEventMarkup(slave);
  if(events.innerHTML!==eventMarkup)events.innerHTML=eventMarkup;
  setText('#i2c-slave-count',tr('i2c.entryCount',{count:slave.events.length}));
  list.scrollTop=scrollMode==='end'?list.scrollHeight:listTop;
  events.scrollTop=followEvents?events.scrollHeight:eventTop;
  updateI2cSlaveSyncControls(slave);
  updateI2cSlaveAddressInputs(slave);
}
function removeI2cSlaveRegister(rowId){
  const slave=state.i2c.slaves[state.i2c.bus];
  const row=slave.mappings.find(item=>item.id===rowId);
  if(!row||slave.busy||slave.active)return;
  slave.mappings=slave.mappings.filter(item=>item!==row);
  slave.mappingDirty=true;
  renderI2cSlave();
}
async function pollI2cSlave(){
  const owner=state,deviceId=activeDeviceId,bus=owner.i2c.bus,slave=owner.i2c.slaves[bus],epoch=owner.connectionEpoch;
  if(owner.page!=='i2c'||!owner.connected||slave.polling||slave.busy)return;
  if(owner.i2c.role!=='slave'||!slave.active){
    if(Date.now()-(slave.lastStatusPoll||0)>=1000)await loadI2cSlaveState(deviceId,bus,false);
    if(!currentI2cConnection(deviceId,owner,epoch))return;
    if(owner.i2c.role==='slave'&&!slave.active&&!slave.polling&&!slave.mappingDirty&&Date.now()-(slave.lastMemoryPoll||0)>=2000){
      slave.lastMemoryPoll=Date.now();slave.polling=true;
      try{await refreshI2cSlaveMemory(deviceId,bus,owner,slave);}catch{}finally{if(currentI2cConnection(deviceId,owner,epoch))slave.polling=false;}
    }
    return;
  }
  slave.polling=true;
  try{
    const result=await slaveCommand(deviceId,bus,5);
    if(!owner.connected||slave.busy)return;
    applyI2cSlaveState(deviceId,bus,result);
    if(!slave.active)return;
    if(result.droppedEvents>slave.dropped){log(msg("common.valueLostValueTransactionRecords",{value1:bus,value2:result.droppedEvents-slave.dropped}),'I2C',deviceId);slave.dropped=result.droppedEvents;slave.openGroupId=null;}
    const events=(result.events||[]).map(item=>({...item,time:new Date().toLocaleTimeString(HubI18n.getLanguage(),{hour12:false})}));
    if(events.length){
      appendI2cSlaveEvents(slave,events);
      events.forEach(item=>log(msg("common.valueValueSlaveValueAtOffset0xvalueValueBvalue",{value1:bus,value2:item.repeatedStart?'Sr':'S',value3:item.read?msg("i2c.read"):msg("i2c.write"),value4:i2cOffsetHex(item.offset),value5:item.length,value6:item.stop?' P':''}),'I2C',deviceId));
      if(activeDeviceId===deviceId&&state.page==='i2c'&&state.i2c.role==='slave'&&state.i2c.bus===bus){
        const eventList=$('#i2c-slave-events');
        const followTail=eventList.scrollHeight-eventList.scrollTop-eventList.clientHeight<=24;
        eventList.innerHTML=i2cSlaveEventMarkup(slave);
        if(followTail)eventList.scrollTop=eventList.scrollHeight;
        $('#i2c-slave-count').textContent=tr('i2c.entryCount',{count:slave.events.length});
        $$('[data-slave-row]').forEach(element=>{const row=slave.mappings.find(item=>item.id===Number(element.dataset.slaveRow));if(row){const field=$('[data-slave-field="data"]',element);if(field)field.value=row.data;}});
      }
    }
    if(Date.now()-(slave.lastMemoryPoll||0)>=2000){
      slave.lastMemoryPoll=Date.now();
      await refreshI2cSlaveMemory(deviceId,bus,owner,slave);
    }
  }catch{}finally{if(currentI2cConnection(deviceId,owner,epoch))slave.polling=false;}
}
setInterval(pollI2cSlave,500);
async function transferI2c(kind){
  const owner=state,deviceId=activeDeviceId,s=owner.i2c;if(!owner.connected)return;
  if(!Number.isInteger(s.address)){toast(msg("common.selectASlaveAddressInTheAddressMatrixFirst"));return;}
  const len=Number(s.length);if(kind!=='write'&&(!Number.isInteger(len)||len<1||len>240)){toast(msg("common.readLengthMustBeAnIntegerIn1240"));return;}
  const width=Number(s.width),reg=s.mode==='register'?parseI2cRegisterAddress(s.register,width):0;if(reg===null){updateI2cRegisterValidation(s);$('#register')?.focus();toast(i2cRegisterAddressMessage(s.width));return;}
  if(!s.reserved&&(s.address<8||s.address>119)){toast(msg("common.enableReservedAddressesFirst"));return;}
  const writeData=kind==='read'?[]:hexBytes(s.write);if(writeData===null){toast(msg("common.enterCompleteHexBytesSeparatedBySpacesEG"));return;}
  const bus=s.bus,address=s.address,mode=s.mode,epoch=s.epoch,requestId=(s.transferRequestId||0)+1;s.transferRequestId=requestId;
  // A response belongs to the submitted route and only the newest request may replace its result.
  const ownsResult=()=>owner.connected&&s.transferRequestId===requestId&&s.epoch===epoch&&s.bus===bus&&s.address===address&&s.mode===mode;
  const showingResult=()=>ownsResult()&&state===owner&&activeDeviceId===deviceId&&state.page==='i2c'&&s.role==='master';
  try{
    const response=await backend.command(deviceId,'i2c.transfer',{bus,address,kind,mode,registerAddress:reg,registerAddressWidth:width/8,writeData,readLength:kind==='write'?0:len});
    const read=response.result.readData||[],displayAddress=i2cHex(i2cDisplayAddress(address));
    if(ownsResult())s.result=msg("common.ackValue8Bit0xvalueValuevalueTransferComplete",{value1:bus,value2:displayAddress,value3:kind!=='read'?`TX  ${writeData.map(byte=>byte.toString(16).toUpperCase().padStart(2,'0')).join(' ')}\n`:'',value4:kind!=='write'?`RX  ${read.map(byte=>byte.toString(16).toUpperCase().padStart(2,'0')).join(' ')}`:msg("common.writeComplete")});
    log(msg("common.valueValueSucceeded8Bit0xvalue",{value1:bus,value2:kind==='read'?msg("i2c.read"):kind==='write'?msg("i2c.write"):msg("i2c.writeAndRead"),value3:displayAddress}),'I2C',deviceId);
  }catch(error){if(ownsResult())s.result=`NACK · ${error.message}`;log(error.message,'ERROR',deviceId);if(showingResult())toast(error.message);}
  if(showingResult()){const resultElement=$('#i2c-result');if(resultElement)resultElement.textContent=s.result;}
}
function batchStatusText(status){return ['OK',tr("batch.invalidRequest"),tr("batch.transferFailed"),tr("batch.timedOut"),tr("batch.unsupported")][status]||tr("batch.statusValue",{value1:status});}
function buildBatchOperations(s){
  const registerAddressWidth=Number(s.batchRegisterWidth),maxAddress=registerAddressWidth===4?0xffffffff:registerAddressWidth===0?0:2**(registerAddressWidth*8)-1;
  if(![0,1,2,3,4].includes(registerAddressWidth))throw new Error(tr("common.invalidRegisterAddressWidth"));
  if(s.batchRows.length<1||s.batchRows.length>16)throw new Error(tr("common.aBatchMustContain116Operations"));
  return s.batchRows.map((row,index)=>{
    const number=index+1,address=parseHex(row.address,maxAddress);if(address===null)throw new Error(tr("common.operationValueRegisterAddressIsOutOfRangeOr",{value1:number}));
    const dataType=Number(row.dataType),fixed=batchFixedLength(row.dataType),length=fixed||Number(row.length);if(!Number.isInteger(dataType)||dataType<0||dataType>4)throw new Error(tr("common.operationValueHasAnInvalidDataType",{value1:number}));if(!Number.isInteger(length)||length<1||length>240)throw new Error(tr("common.operationValueLengthMustBe1240",{value1:number}));
    const writeData=row.direction==='read'||!String(row.write).trim()?[]:hexBytes(row.write);if(writeData===null)throw new Error(tr("common.operationValueWriteDataMustContainCompleteHexBytes",{value1:number}));
    if(row.direction==='write'&&writeData.length!==length)throw new Error(tr("common.operationValueWriteDataMustBeValueBytes",{value1:number,value2:length}));
    if(row.direction==='both'&&writeData.length===0)throw new Error(tr("common.operationValueNeedsWriteDataForWriteThenRead",{value1:number}));
    if(!['read','write','both'].includes(row.direction))throw new Error(tr("common.operationValueHasAnInvalidDirection",{value1:number}));
    return {direction:row.direction,address,dataType,length,writeData};
  });
}
async function executeI2cBatch(){
  const owner=state,deviceId=activeDeviceId,s=owner.i2c;if(!owner.connected||s.batchBusy)return;if(!Number.isInteger(s.address)){toast(msg("common.selectASlaveAddressInTheAddressMatrixFirst"));return;}if(!s.reserved&&(s.address<8||s.address>119)){toast(msg("common.enableReservedAddressesFirst"));return;}
  let operations;try{operations=buildBatchOperations(s);}catch(error){toast(error.message);return;}
  const bus=s.bus,address=s.address,epoch=s.epoch,registerAddressWidth=Number(s.batchRegisterWidth),submittedRows=s.batchRows.map(row=>({...row})),requestId=(s.batchRequestId||0)+1;s.batchRequestId=requestId;
  const ownsRequest=()=>s.batchRequestId===requestId;
  const ownsResult=()=>ownsRequest()&&owner.connected&&s.bus===bus&&s.address===address&&s.epoch===epoch&&Number(s.batchRegisterWidth)===registerAddressWidth;
  const showingResult=()=>ownsResult()&&state===owner&&activeDeviceId===deviceId&&state.page==='i2c'&&s.role==='master'&&s.mode==='batch';
  const submittedRow=snapshot=>s.batchRows.find(row=>row.id===snapshot.id&&['direction','address','dataType','length','write'].every(key=>row[key]===snapshot[key]));
  // Preserve the last completed summary and row results until this run returns.
  s.batchBusy=true;updateI2cBatch(s);
  try{
    const response=await backend.command(deviceId,'i2c.batch',{bus,address,registerAddressWidth,operations});
    const items=response.result.items||[],statuses=submittedRows.map((row,index)=>items[index]?.status??1),succeeded=statuses.filter(status=>status===0).length;
    if(ownsResult()){
      // Match the submitted identity and contents, even if an external update reordered the draft.
      submittedRows.forEach((snapshot,index)=>{const row=submittedRow(snapshot);if(row){row.status=statuses[index];row.readData=items[index]?.data||[];}});
      s.batchSummary=msg("common.valueValueSucceeded",{value1:succeeded,value2:submittedRows.length});
    }else if(ownsRequest())s.batchSummary=msg("common.configurationChanged");
    log(msg("common.valueBatchCompleteValueValueSucceeded",{value1:bus,value2:succeeded,value3:submittedRows.length}),'I2C',deviceId);
    if(showingResult()){
      if(items.length!==submittedRows.length)toast(msg("common.deviceReturnedValueResultsExpectedValue",{value1:items.length,value2:submittedRows.length}));else if(succeeded!==submittedRows.length)toast(statuses.map((status,index)=>status===0?'':msg("common.operationValueValue",{value1:index+1,value2:batchStatusText(status)})).filter(Boolean).join('；'));else toast(msg("common.i2cBatchComplete"));
    }
  }catch(error){
    if(ownsResult()){s.batchSummary=msg("common.failedValue",{value1:error.message});submittedRows.forEach(snapshot=>{const row=submittedRow(snapshot);if(row){row.status=null;row.readData=[];}});}else if(ownsRequest())s.batchSummary=msg("common.configurationChanged");
    log(error.message,'ERROR',deviceId);if(showingResult())toast(error.message);
  }
  finally{if(ownsRequest()){s.batchBusy=false;if(state===owner&&activeDeviceId===deviceId&&state.page==='i2c'&&s.role==='master'&&s.mode==='batch')updateI2cBatch(s);}}
}
async function configureGpio(i,updates,label){
  const deviceId=activeDeviceId,session=state,p=session.gpio[i];
  if(!session.connected||p.pending)return;
  const previous={...p};
  const focusSelector=updates.mode?`[data-gpio-mode-choice="${i}:${updates.mode}"]`:Object.hasOwn(updates,'pull')?'.custom-select-trigger':`[data-gpio-level="${i}:${updates.high?1:0}"]`;
  Object.assign(p,updates,{pending:true});
  queueMicrotask(()=>{if(activeDeviceId===deviceId&&state===session)refreshGpioCard(i);});
  try{
    const pins=await sendCommand('gpio.configure',{pin:i,mode:p.mode==='Output'?1:0,level:p.high?1:0,pull:{'Pull-down':0,'Pull-up':1,Floating:2}[p.pull]},label);
    const confirmed=pins?.find(pin=>pin.pin===i);
    if(!confirmed)throw new Error(tr("common.gpioValueReadbackMissing",{value1:i}));
    Object.assign(p,{mode:confirmed.mode===1?'Output':'Input',high:!!confirmed.level,pull:['Pull-down','Pull-up','Floating'][confirmed.pull],pending:false});
  }catch{Object.assign(p,previous,{pending:false});}
  if(activeDeviceId===deviceId&&state===session)refreshGpioCard(i,focusSelector);
}
function wireGpioRow(row){
  const pin=Number(row.dataset.gpioRow);
  row.onclick=event=>{if(event.target.closest('button,select,input,textarea,a,.custom-select,.gpio-segmented'))return;selectPhysicalPin(pin,true);};
  const link=$('[data-gpio-pin]',row);if(link)link.onclick=()=>selectPhysicalPin(pin,true);
  const remove=$('[data-gpio-remove]',row);if(remove)remove.onclick=()=>{state.configuredGpio=state.configuredGpio.filter(item=>item!==pin);rememberGpioPins(activeDeviceId,state);render();};
  $$('[data-gpio-mode-choice]',row).forEach(button=>button.onclick=()=>{const mode=button.dataset.gpioModeChoice.split(':')[1];configureGpio(pin,{mode,high:mode==='Output'?false:state.gpio[pin].high},tr("common.gpioValueDirectionValue",{value1:pin,value2:mode}));});
  const pull=$('[data-gpio-pull]',row);if(pull)pull.onchange=()=>configureGpio(pin,{pull:pull.value},tr("common.gpioValuePullValue",{value1:pin,value2:pull.value}));
  $$('[data-gpio-level]',row).forEach(button=>button.onclick=()=>{const high=Number(button.dataset.gpioLevel.split(':')[1]);configureGpio(pin,{high:!!high},tr("common.gpioValueOutputValue",{value1:pin,value2:high?'HIGH':'LOW'}));});
}
function refreshGpioCard(pin,focusSelector=''){
  if(state.page!=='gpio')return;
  const row=$(`[data-gpio-row="${pin}"]`);if(!row)return;
  const p=state.gpio[pin],output=p.mode==='Output',blocked=!state.connected||p.pending;
  const active=document.activeElement,hadFocus=row.contains(active);
  const previousFocus=active?.dataset?.gpioModeChoice?`[data-gpio-mode-choice="${active.dataset.gpioModeChoice}"]`:active?.dataset?.gpioLevel?`[data-gpio-level="${active.dataset.gpioLevel}"]`:active?.classList?.contains('custom-select-trigger')?'.custom-select-trigger':'';
  // Keep the card, hover state and direction buttons alive through both command updates.
  row.setAttribute('aria-busy',String(!!p.pending));
  row.classList.toggle('linked',state.selectedPin===pin);
  const badge=$('.gpio-state-badge',row),level=state.connected?(p.high?'HIGH':'LOW'):'—';
  badge.textContent=output?level:tr("common.inputValue",{value1:level});
  badge.classList.toggle('input',!output);
  badge.classList.toggle('high',state.connected&&p.high);
  badge.classList.toggle('low',state.connected&&!p.high);
  if(output)badge.removeAttribute('data-input-level');else badge.dataset.inputLevel=String(pin);
  const valueBlock=$$('.gpio-control-block',row)[1];
  if(output!==!!$('[data-gpio-level]',valueBlock)){
    const template=document.createElement('template');template.innerHTML=mappedGpioRow(pin);
    valueBlock.replaceWith($$('.gpio-control-block',template.content)[1]);
    wireGpioRow(row);enhanceSelects(row);
  }
  $$('.gpio-segmented button',row).forEach(button=>{
    const chosen=button.dataset.gpioModeChoice?button.dataset.gpioModeChoice.endsWith(':'+p.mode):button.dataset.gpioLevel.endsWith(p.high?':1':':0');
    button.classList.toggle('chosen',chosen);button.setAttribute('aria-pressed',String(chosen));
    // Pending requests are guarded by configureGpio; native disabled would drop focus.
    button.disabled=!state.connected;
    if(p.pending)button.setAttribute('aria-disabled','true');else button.removeAttribute('aria-disabled');
  });
  const pull=$('[data-gpio-pull]',row);
  if(pull){
    pull.disabled=blocked;
    if(pull.value!==p.pull)pull.value=p.pull;
    pull._hubSync?.();
    const wrapper=pull.closest('.custom-select'),trigger=wrapper?$('.custom-select-trigger',wrapper):null;
    if(trigger){trigger.disabled=!state.connected;if(p.pending)trigger.setAttribute('aria-disabled','true');else trigger.removeAttribute('aria-disabled');}
    if(blocked)closeCustomSelect(wrapper);
  }
  // Restore only a focused value control removed by a mode change, never steal focus on a reply.
  if(hadFocus&&!row.contains(active)&&state.connected&&!p.pending){
    const target=$(focusSelector||previousFocus||`[data-gpio-mode-choice="${pin}:${p.mode}"]`,row)||$(`[data-gpio-mode-choice="${pin}:${p.mode}"]`,row);
    target?.focus({preventScroll:true});
  }
}
function wireGpio(){
  const add=$('#configure-selected-pin');if(add)add.onclick=()=>{const target=gpioConfigTarget();if(!target||state.configuredGpio.includes(target.gpio))return;state.configuredGpio.push(target.gpio);state.configuredGpio.sort((a,b)=>a-b);rememberGpioPins(activeDeviceId,state);render();};
  $$('[data-gpio-row]').forEach(wireGpioRow);
}
// Debug records retain bytes, so changing display format never re-encodes the data.
function serialRecordText(record,debug,decoders){
  if(record.type==='TX'&&!debug.showTx)return '';
  let body;
  if(debug.rxFormat==='hex')body=record.data.map(value=>value.toString(16).padStart(2,'0').toUpperCase()).join(' ');
  else{
    const decoder=decoders[record.type]||=(new TextDecoder());
    body=decoder.decode(Uint8Array.from(record.data),{stream:true}).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,value=>`\\x${value.charCodeAt(0).toString(16).padStart(2,'0').toUpperCase()}`);
  }
  if(!body)return '';
  const time=debug.timestamp?`${new Date(record.time).toLocaleTimeString(HubI18n.getLanguage(),{hour12:false})}.${String(record.time%1000).padStart(3,'0')} `:'';
  return `[${time}${record.type}] ${body.replace(/\r\n|\r|\n/g,'\n').replace(/\n$/,'').replace(/\n/g,'\r\n')}\r\n`;
}
function serialDebugViewKey(debug){return `${debug.rxFormat}:${debug.timestamp}:${debug.showTx}`;}
function writeSerialDebugRecords(current,records,replace=false){
  const session=current.session,route=current.route,generation=current.displayGeneration||0;
  const debug=serialDebug(session.serial,route),terminal=current.terminal,viewport=terminal.buffer.active.viewportY;
  const text=(replace?'\x1bc':'')+records.map(record=>serialRecordText(record,debug,debug.decoders)).join('');
  if(records.length)current.displayCursor=records[records.length-1].id;
  if(text)terminal.write(text,()=>{
    if(serialTerminal!==current||current.session!==session||current.route!==route||current.displayGeneration!==generation)return;
    if(debug.autoScroll)terminal.scrollToBottom();else terminal.scrollToLine(viewport);
  });
}
function refreshSerialDebugDisplay(){
  const current=serialTerminal;if(!current)return;
  const {session,route,terminal}=current,serial=session.serial,debug=serialDebug(serial,route);
  current.displayGeneration=(current.displayGeneration||0)+1;
  if(serialInputMode(serial,route)==='command'){
    current.debugViewKey=null;current.displayCursor=0;
    const chunks=serial.terminalDataByRoute[route]||[],data=new Uint8Array(2+chunks.reduce((size,chunk)=>size+chunk.length,0));
    data.set([0x1b,0x63]);let offset=2;
    for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}
    terminal.write(data);
  }else{
    debug.decoders={};current.debugViewKey=serialDebugViewKey(debug);current.displayCursor=0;
    writeSerialDebugRecords(current,debug.paused?(debug.pausedRecords||[]):debug.records,true);
  }
}
function resumeSerialDebugDisplay(){
  const current=serialTerminal;if(!current)return;
  const debug=serialDebug(current.session.serial,current.route);
  if(current.debugViewKey!==serialDebugViewKey(debug)){refreshSerialDebugDisplay();return;}
  const pending=debug.records.filter(record=>record.id>(current.displayCursor||0));
  // If the bounded log dropped a UTF-8 fragment, begin the retained stream afresh.
  if(pending.length&&pending[0].id>(current.displayCursor||0)+1)debug.decoders={};
  writeSerialDebugRecords(current,pending);
}
function serialSetText(selector,value){
  const element=$(selector),text=String(value);if(element&&element.textContent!==text)element.textContent=text;
}
function serialSetDisabled(element,disabled){
  if(!element)return;
  if(element.disabled!==!!disabled)element.disabled=!!disabled;
  if(element.tagName==='SELECT'){
    const wrapper=element.closest('.custom-select'),trigger=wrapper?.querySelector('.custom-select-trigger');
    if(trigger&&trigger.disabled!==!!disabled)trigger.disabled=!!disabled;
    if(disabled&&wrapper?.classList.contains('open'))closeCustomSelect(wrapper);
  }
}
function updateSerialPresets(serial){
  const select=$('#serial-presets');if(!select)return;
  const items=storedSerialCommands(),signature=JSON.stringify(items.map(item=>item.name));
  if(select.dataset.commands!==signature){
    const existing=[...select.options].map(option=>option.textContent),labels=[tr('serial.chooseCommand'),...items.map(item=>item.name)];
    if(JSON.stringify(existing)!==JSON.stringify(labels)){
      select.replaceChildren(...labels.map((label,index)=>new Option(label,index?String(index-1):'')));
      select._hubRefreshOptions?.();
    }
    select.dataset.commands=signature;
  }
  const selected=serial.selectedCommand!==''&&items[serial.selectedCommand]?String(serial.selectedCommand):'';
  if(select.value!==selected){select.value=selected;select._hubSync?.();}
}
function updateSerialWorkspace(){
  const current=serialTerminal;
  if(state.page!=='serial'||!current||current.session!==state||current.route!==state.serial.port||!current.host?.isConnected)return;
  const serial=state.serial,route=serial.port,debug=serialDebug(serial,route),commandMode=serialInputMode(serial,route)==='command';
  const open=serialRouteOpen(serial,route),uploading=serialUploadLocksRoute(serial,route),locked=!!debug.periodic||!!debug.file?.active;
  const panel=$('.serial-terminal-panel');panel.classList.toggle('command-mode',commandMode);panel.classList.toggle('button-mode',!commandMode);
  $('.serial-receive-toolbar').hidden=commandMode;$('.serial-debug-composer').hidden=commandMode;
  for(const button of $$('[data-serial-mode]')){
    const selected=(button.dataset.serialMode==='command')===commandMode;
    button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));serialSetDisabled(button,uploading);
  }
  for(const [attribute,value] of [['serialFormat',serial.format],['serialRxFormat',debug.rxFormat]]){
    const selector=attribute==='serialFormat'?'[data-serial-format]':'[data-serial-rx-format]';
    for(const button of $$(selector)){
      const selected=button.dataset[attribute]===value;
      button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));
      if(attribute==='serialFormat')serialSetDisabled(button,locked||uploading);
    }
  }
  const draft=$('#serial-send'),draftValue=serial.format==='hex'?serial.hexDraft:serial.draft;
  if(draft.value!==draftValue)draft.value=draftValue;
  const placeholder=tr(serial.format==='hex'?'serial.enterHexadecimalBytesEG7072696e':'serial.enterDataToSend');
  if(draft.placeholder!==placeholder)draft.placeholder=placeholder;
  serialSetDisabled(draft,locked||uploading);
  $('.serial-ending-field').hidden=serial.format!=='text';
  const ending=$('#serial-ending');if(ending.value!==serial.ending){ending.value=serial.ending;ending._hubSync?.();}serialSetDisabled(ending,locked||uploading);
  const interval=$('#serial-interval');if(interval.value!==String(debug.interval))interval.value=debug.interval;serialSetDisabled(interval,locked||uploading);
  const periodic=$('#serial-periodic');periodic.checked=!!debug.periodic;serialSetDisabled(periodic,!serialDebugCanSend(state,route)||!!debug.file?.active);
  const cancel=$('#serial-file-cancel');cancel.hidden=!debug.file?.active;serialSetDisabled(cancel,!!debug.file?.cancelled);
  for(const [id,key] of [['serial-timestamp','timestamp'],['serial-show-tx','showTx'],['serial-auto-scroll','autoScroll']])$(`#${id}`).checked=debug[key];
  const pause=$('#serial-pause');pause.setAttribute('aria-pressed',String(debug.paused));serialSetText('#serial-pause',tr(debug.paused?'serial.resume':'serial.pause'));
  updateSerialPresets(serial);
  serialSetDisabled($('#serial-presets'),locked||uploading||serialCommandsSaving);serialSetDisabled($('#serial-save-command'),locked||uploading||serialCommandsSaving);
  serialSetDisabled($('#serial-delete-command'),locked||uploading||serialCommandsSaving||!storedSerialCommands()[serial.selectedCommand]);
  const settings=serialSettings(serial,route),lineLocked=open||serial.busy;
  const baud=$('#serial-baud');if(baud.value!==serial.baudRates[route])baud.value=serial.baudRates[route];serialSetDisabled(baud,lineLocked);
  for(const key of ['dataBits','stopBits','parity']){
    const input=$(`#serial-${key}`);if(!input)continue;
    if(input.value!==String(settings[key])){input.value=settings[key];input._hubSync?.();}serialSetDisabled(input,lineLocked);
  }
  const connected=state.connected&&serviceConnected,blocked=!connected||serial.busy||uploading;
  const action=serial.busy?tr('i2c.working'):open?tr('common.closeCurrentSerialPort'):tr('serial.openSerialPort');
  for(const button of [$('#serial-connect'),$('[data-signal-connect]')])if(button){serialSetDisabled(button,blocked);button.classList.toggle('primary',!open);if(button.textContent!==action)button.textContent=action;}
  serialSetText('#route-status',!connected?tr('common.deviceOffline'):open?tr('common.serialPortOpen'):tr('common.selectedReadyToOpen'));
  $('#route-status').classList.toggle('off',!connected||!open);
  for(const channel of $$('[data-signal-channel]')){
    const name=channel.dataset.signalChannel,isOpen=serialRouteOpen(serial,name);
    channel.dataset.open=String(isOpen);channel.setAttribute('aria-label',`${name}/${serialCom(name)} ${tr(isOpen?'common.open2':'common.closed')}`);serialSetDisabled(channel,serial.busy);
    const title=channel.querySelector('strong'),text=`${name}/${serialCom(name)}`;if(title&&title.textContent!==text)title.textContent=text;
  }
  serialSetText('.serial-terminal-panel .panel-title p',`${serialCom(route)} · ${route}`);
  serialSetDisabled($('#serial-script-upload'),!connected||!open||serial.busy||uploading);
  if($('#serial-script-button-label'))serialSetText('#serial-script-button-label',serialScriptButtonLabel(serial.scriptUpload));
  const disableStdin=uploading||commandMode===false||!open||!connected;
  if(current.terminal.options.disableStdin!==disableStdin)current.terminal.options.disableStdin=disableStdin;
  if(current.mode!==serialInputMode(serial,route)){
    current.mode=serialInputMode(serial,route);refreshSerialDebugDisplay();
    requestAnimationFrame(()=>{if(current===serialTerminal&&current.host.isConnected)current.fit.fit();});
  }
  updateSerialSendControls(state,route);updateSerialDebugStatus(state,route);
}
function updateSerialDebugStatus(session,route){
  if(state!==session||state.page!=='serial'||session.serial.port!==route)return;
  const debug=serialDebug(session.serial,route);
  serialSetText('[data-serial-rx-count]',debug.rx.toLocaleString());serialSetText('[data-serial-tx-count]',debug.tx.toLocaleString());
  serialSetText('#serial-file-progress',debug.file?`${debug.file.name} · ${debug.file.sent.toLocaleString()} / ${debug.file.size.toLocaleString()} B`:'');
}
function updateSerialSendControls(session,route){
  if(state!==session||state.page!=='serial'||session.serial.port!==route)return;
  const debug=serialDebug(session.serial,route),blocked=!serialDebugCanSend(session,route)||session.serial.busy||!!debug.periodic||!!debug.file?.active;
  serialSetDisabled($('#serial-send-button'),blocked||debug.sending);
  serialSetDisabled($('#serial-file-send'),blocked);
}
function recordSerialDebug(session,route,type,data){
  const debug=serialDebug(session.serial,route);
  debug.recordId=(debug.recordId||0)+1;
  const record={id:debug.recordId,time:Date.now(),type,data:[...data]};
  debug[type==='RX'?'rx':'tx']+=data.length;
  debug.records.push(record);debug.bytes+=data.length;
  while(debug.bytes>1048576||debug.records.length>4096){debug.bytes-=debug.records.shift().data.length;debug.dropped++;}
  if(state===session&&state.page==='serial'&&session.serial.port===route&&serialInputMode(session.serial,route)==='button'&&!debug.paused&&serialTerminal?.session===session&&serialTerminal.route===route){
    writeSerialDebugRecords(serialTerminal,[record]);
  }
  updateSerialDebugStatus(session,route);
}
function serialDebugPayload(serial){
  const raw=serial.format==='hex'?serial.hexDraft:serial.draft;
  if(!raw.length)throw new Error(tr('common.enterDataToSend'));
  let data;
  if(serial.format==='hex'){
    data=hexBytes(raw,4096);if(!data?.length)throw new Error(tr('common.enterCompleteHexBytesEG01A0Ff'));
  }else{
    data=[...new TextEncoder().encode(raw)];
    if(!/[\r\n]$/.test(raw))data.push(...({LF:[10],CRLF:[13,10],CR:[13],NONE:[]}[serial.ending]||[]));
  }
  if(data.length>4096)throw new Error(tr('common.eachSendIsLimitedTo4096Bytes'));
  return data;
}
function serialDebugCanSend(session,route){return serviceConnected&&session.connected&&serialRouteOpen(session.serial,route)&&!serialUploadLocksRoute(session.serial,route);}
async function sendSerialDebug(session,deviceId,route,data,job=null){
  if(!serialDebugCanSend(session,route))throw new Error(tr('common.deviceDisconnected'));
  const debug=serialDebug(session.serial,route);if(debug.sending)return false;
  debug.sending=true;updateSerialSendControls(session,route);
  const epoch=debug.epoch||0,previous=session.serial.terminalWritesByRoute[route]||Promise.resolve();
  // Share the keyboard queue, which the Pika uploader drains after taking its lock.
  const pending=previous.catch(()=>{}).then(async()=>{
    if((debug.epoch||0)!==epoch||!serialDebugCanSend(session,route)||job?.cancelled)return false;
    await backend.command(deviceId,'serial.write',{route,data});recordSerialDebug(session,route,'TX',data);return true;
  });
  const settled=pending.finally(()=>{debug.sending=false;updateSerialSendControls(session,route);});
  session.serial.terminalWritesByRoute[route]=settled;
  return await settled;
}
function stopSerialDebug(session,route){
  const debug=session.serial.debugByRoute?.[route];if(!debug)return;
  debug.epoch=(debug.epoch||0)+1;
  if(debug.periodic){clearTimeout(debug.periodic.timer);debug.periodic=null;}
  if(debug.file?.active)debug.file.cancelled=true;
  if(state===session&&state.page==='serial'&&session.serial.port===route){const toggle=$('#serial-periodic');if(toggle)toggle.checked=false;}
}
function startSerialPeriodic(session,deviceId,route){
  const debug=serialDebug(session.serial,route),interval=Number(debug.interval);
  if(!Number.isInteger(interval)||interval<10||interval>3600000)throw new Error(tr('serial.invalidInterval'));
  const data=serialDebugPayload(session.serial),job={timer:null};debug.periodic=job;
  const tick=async()=>{
    if(debug.periodic!==job)return;
    if(state!==session||session.page!=='serial'||session.serial.port!==route||serialInputMode(session.serial,route)!=='button'||!serialDebugCanSend(session,route)){stopSerialDebug(session,route);return;}
    try{await sendSerialDebug(session,deviceId,route,data);}
    catch(error){stopSerialDebug(session,route);log(error.message,'ERROR',deviceId);if(state===session){toast(error.message);render();}return;}
    if(debug.periodic===job)job.timer=setTimeout(tick,interval);
  };
  job.timer=setTimeout(tick,0);
}
async function sendSerialFile(session,deviceId,route,file){
  const debug=serialDebug(session.serial,route);
  if(!serialDebugCanSend(session,route)||debug.periodic||debug.file?.active)return;
  if(file.size<1||file.size>16*1024*1024){toast(msg('serial.fileSizeLimit'));return;}
  const job={active:true,name:file.name,size:file.size,sent:0,cancelled:false};debug.file=job;
  if(state===session)render();
  try{
    await (session.serial.terminalWritesByRoute[route]||Promise.resolve()).catch(()=>{});
    for(let offset=0;offset<file.size;offset+=4096){
      if(job.cancelled||state!==session||session.page!=='serial'||session.serial.port!==route||!serialDebugCanSend(session,route))break;
      const data=[...new Uint8Array(await file.slice(offset,offset+4096).arrayBuffer())];
      if(job.cancelled||state!==session||session.page!=='serial'||session.serial.port!==route||!serialDebugCanSend(session,route))break;
      if(!await sendSerialDebug(session,deviceId,route,data,job))break;
      job.sent+=data.length;updateSerialDebugStatus(session,route);
    }
    if(state===session)toast(msg(job.sent===job.size?'serial.fileSent':'serial.fileCancelled',{count:job.sent}));
  }catch(error){log(error.message,'ERROR',deviceId);if(state===session)toast(error.message);}
  finally{job.active=false;if(state===session&&state.page==='serial'&&session.serial.port===route)render();}
}
function saveSerialDebugLog(serial,route){
  const debug=serialDebug(serial,route),decoders={};
  if(!debug.records.length){toast(msg('common.theTerminalHasNoContentToCopy'));return;}
  const text=debug.records.map(record=>serialRecordText(record,debug,decoders)).join('');
  const url=URL.createObjectURL(new Blob(['\uFEFF'+text],{type:'text/plain;charset=utf-8'})),link=document.createElement('a');
  link.href=url;link.download=`HALOHUB-${route}-${new Date().toISOString().replace(/[:.]/g,'-')}.txt`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function detachSerialTerminal(){
  if(!serialTerminal)return;
  serialTerminal.observer?.disconnect();
  serialTerminal.observer=null;
  serialTerminal.terminal.element.remove();
}
function queueTerminalWrite(session,deviceId,route,data){
  const serial=session.serial,previous=serial.terminalWritesByRoute[route]||Promise.resolve();
  const pending=previous.catch(()=>{}).then(async()=>{
    if(!session.connected||!serialRouteOpen(serial,route))return;
    try{await backend.command(deviceId,'serial.write',{route,data});recordSerialDebug(session,route,'TX',data);}
    catch(error){log(error.message,'ERROR',deviceId);if(state===session)toast(error.message);}
  });
  serial.terminalWritesByRoute[route]=pending;
}
function watchPikaOutput(deviceId,route,match,timeoutMs){
  let finish,stream='',closed=false;
  const promise=new Promise(resolve=>{finish=resolve;});
  const close=result=>{
    if(closed)return;
    closed=true;
    clearTimeout(timer);
    backend.removeEventListener('serial.data',onData);
    backend.removeEventListener('serial.closed',onClosed);
    backend.removeEventListener('devices.snapshot',onSnapshot);
    backend.removeEventListener('service.connection',onConnection);
    finish(result);
  };
  const onData=event=>{
    if(event.detail.deviceId!==deviceId||event.detail.route!==route)return;
    stream=(stream+new TextDecoder().decode(Uint8Array.from(event.detail.data||[]))).slice(-16384);
    const result=match(stream.replace(/\x1b\[[0-9;]*[A-Za-z]/g,''));
    if(result)close({status:'matched',value:result});
  };
  const onClosed=event=>{if(event.detail.deviceId===deviceId&&event.detail.route===route)close({status:'disconnected'});};
  const onSnapshot=event=>{
    const device=event.detail.devices?.find(item=>item.id===deviceId);
    if(!device?.connected||device.reconnecting)close({status:'disconnected'});
  };
  const onConnection=event=>{if(!event.detail.connected)close({status:'disconnected'});};
  backend.addEventListener('serial.data',onData);
  backend.addEventListener('serial.closed',onClosed);
  backend.addEventListener('devices.snapshot',onSnapshot);
  backend.addEventListener('service.connection',onConnection);
  const timer=setTimeout(()=>close({status:'timeout'}),timeoutMs);
  return {promise,cancel:()=>close({status:'cancelled'})};
}
async function requestPikaPrompt(deviceId,route,data,session){
  const watcher=watchPikaOutput(deviceId,route,text=>text.match(/(?:>>> |vcom> )$/)?.[0],4000);
  try{
    await backend.command(deviceId,'serial.write',{route,data});
    if(session)recordSerialDebug(session,route,'TX',data);
    const result=await watcher.promise;
    if(result.status==='disconnected')throw new Error(tr("common.vcomDisconnected"));
    const prompt=result.value;
    if(!prompt)throw new Error(tr("common.noVcomPromptReceivedMakeSureTheInterpreterIs"));
    return prompt;
  }catch(error){watcher.cancel();throw error;}
}
function updatePikaUpload(session,changes){
  Object.assign(session.serial.scriptUpload,changes);
  if(state===session&&state.page==='serial'&&session.serial.port==='VCOM'){
    const label=$('#serial-script-button-label');
    if(label)label.textContent=serialScriptButtonLabel(session.serial.scriptUpload);
  }
}
async function uploadPikaScript(session,deviceId,file){
  const serial=session.serial,upload=serial.scriptUpload,route='VCOM';
  if(upload.active||!session.connected||!serialRouteOpen(serial,route))return;
  upload.active=true;
  updatePikaUpload(session,{phase:'preparing',name:file.name,progress:0,message:msg("common.readingScript")});
  if(state===session&&state.page==='serial')render();
  let completion;
  try{
    const payload=pikaScriptPayload(await file.text());
    await (serial.terminalWritesByRoute[route]||Promise.resolve()).catch(()=>{});
    if(!session.connected||!serialRouteOpen(serial,route))throw new Error(tr("common.vcomDisconnected"));
    updatePikaUpload(session,{message:msg("common.checkingPikapython")});
    let prompt=await requestPikaPrompt(deviceId,route,[13],session);
    if(prompt==='vcom> ')prompt=await requestPikaPrompt(deviceId,route,[...new TextEncoder().encode('pika\r')],session);
    if(prompt!=='>>> ')throw new Error(tr("common.unableToEnterPikapython"));
    updatePikaUpload(session,{phase:'transferring',message:msg("common.uploading0"),progress:0});
    let runStarted=false;
    completion=watchPikaOutput(deviceId,route,text=>{
      const runIndex=text.indexOf('=============== [ Run]');
      if(runIndex>=0){runStarted=true;text=text.slice(runIndex+'=============== [ Run]'.length);}
      if(!runStarted)return false;
      const fatal=text.match(/FatalError: (?:heap exhausted|VM stack exhausted|PikaPython stopped)[^\r\n]*/)?.[0];
      if(fatal)return {error:fatal};
      return /(?:>>> |vcom> )$/.test(text);
    },60000);
    for(let offset=0;offset<payload.length;offset+=64){
      if(!session.connected||!serialRouteOpen(serial,route))throw new Error(tr("common.vcomDisconnected"));
      const data=[...payload.slice(offset,offset+64)];
      await backend.command(deviceId,'serial.write',{route,data});
      recordSerialDebug(session,route,'TX',data);
      const progress=Math.min(100,Math.round((offset+64)/payload.length*100));
      updatePikaUpload(session,{progress,message:msg("common.uploadingValue",{value1:progress})});
      await new Promise(resolve=>setTimeout(resolve,12));
    }
    updatePikaUpload(session,{phase:'running',message:msg("common.uploadedScriptRunning"),progress:100});
    const result=await completion.promise;
    if(result.status==='disconnected')throw new Error(tr("common.vcomDisconnected"));
    if(result.value?.error)throw new Error(result.value.error);
    const finished=result.status==='matched';
    updatePikaUpload(session,{phase:finished?'done':'running',message:finished?msg("common.scriptComplete"):msg("common.uploadedWaitingForTheScriptToFinish")});
    log(msg('serial.scriptFinished',{name:file.name,status:finished?msg('common.complete'):msg('common.uploadedScriptStillRunning')}),'UART',deviceId);
  }catch(error){
    completion?.cancel();
    updatePikaUpload(session,{phase:'error',message:error.message});
    log(msg("common.scriptUploadFailedValue",{value1:error.message}),'ERROR',deviceId);
    if(state===session)toast(error.message);
  }finally{
    upload.active=false;
    if(state===session&&state.page==='serial'&&serial.port===route)render();
  }
}
function serialTerminalText(terminal){
  const buffer=terminal.buffer.active,lines=[];
  for(let index=0;index<buffer.length;index++){
    const line=buffer.getLine(index);
    if(!line)continue;
    const value=line.translateToString(true);
    if(line.isWrapped&&lines.length)lines[lines.length-1]+=value;
    else lines.push(value);
  }
  return lines.join('\n').trimEnd();
}
async function copySerialTerminal(terminal=serialTerminal?.terminal){
  if(!terminal)return;
  const selected=terminal.getSelection(),content=selected||serialTerminalText(terminal);
  if(!content){toast(msg("common.theTerminalHasNoContentToCopy"));return;}
  try{
    await navigator.clipboard.writeText(content);
    toast(selected?msg("common.selectionCopied"):msg("common.terminalContentCopied"));
  }catch{toast(msg("common.copyFailedCheckClipboardPermissions"));}
}
function serialTerminalTheme(){
  const css=getComputedStyle(document.documentElement),value=name=>css.getPropertyValue(name).trim();
  const dark=document.documentElement.dataset.theme==='dark';
  const palette=dark
    ? ['#94949c','#e99a9a','#9ed2ae','#dbc38b','#a6c8f5','#d9acd8','#91cbd2','#e5e5ea']
    : ['#27272b','#b42d36','#286c42','#81600d','#315ca8','#8b428e','#226f79','#63636b'];
  const theme={background:value('--terminal-bg'),foreground:value('--terminal-ink'),cursor:value('--terminal-cursor'),cursorAccent:value('--terminal-bg'),selectionBackground:value('--terminal-selection'),selectionInactiveBackground:value('--terminal-selection')};
  ['black','red','green','yellow','blue','magenta','cyan','white'].forEach((name,index)=>{
    theme[name]=palette[index];
    theme[`bright${name[0].toUpperCase()}${name.slice(1)}`]=palette[index];
  });
  return theme;
}
function refreshSerialTerminalTheme(){
  if(serialTerminal)serialTerminal.terminal.options.theme=serialTerminalTheme();
}
window.addEventListener('hub-theme-change',refreshSerialTerminalTheme);
function mountSerialTerminal(session,deviceId,route){
  const host=$('#serial-console');
  if(!window.Terminal||!window.FitAddon?.FitAddon){host.textContent=tr("common.terminalComponentFailedToLoad");return;}
  if(!serialTerminal){
    const terminal=new window.Terminal({cursorBlink:true,fontFamily:'Cascadia Code, Consolas, monospace',fontSize:13,lineHeight:1.3,scrollback:2000,theme:serialTerminalTheme()});
    const fit=new window.FitAddon.FitAddon();
    terminal.loadAddon(fit);
    terminal.open(host);
    serialTerminal={terminal,fit,session,deviceId,route,observer:null};
    terminal.onData(input=>{
      const current=serialTerminal;
      if(!current||state!==current.session||serialUploadLocksRoute(current.session.serial,current.route)||serialInputMode(current.session.serial,current.route)!=='command'||!serialRouteOpen(current.session.serial,current.route))return;
      const encoded=new TextEncoder().encode(input);
      for(let offset=0;offset<encoded.length;offset+=4096)queueTerminalWrite(current.session,current.deviceId,current.route,[...encoded.slice(offset,offset+4096)]);
    });
    terminal.attachCustomKeyEventHandler(event=>{
      if(event.type!=='keydown'||!(event.ctrlKey||event.metaKey)||event.altKey)return true;
      if(event.key.toLowerCase()==='c'&&(event.shiftKey||terminal.hasSelection())){
        event.preventDefault();
        void copySerialTerminal(terminal);
        return false;
      }
      if(event.key.toLowerCase()!=='v'||!navigator.clipboard?.readText)return true;
      const current=serialTerminal;
      if(!current||state!==current.session||serialUploadLocksRoute(current.session.serial,current.route)||serialInputMode(current.session.serial,current.route)!=='command'||!serialRouteOpen(current.session.serial,current.route))return true;
      const {session,route}=current;
      event.preventDefault();
      navigator.clipboard.readText().then(text=>{
        if(text&&serialTerminal===current&&state===session&&current.session===session&&current.route===route&&session.serial.port===route&&!serialUploadLocksRoute(session.serial,route)&&serialInputMode(session.serial,route)==='command'&&serialRouteOpen(session.serial,route))terminal.paste(text);
      }).catch(()=>toast(msg("common.cannotReadTheClipboardCheckPastePermissions")));
      return false;
    });
  }else{
    host.append(serialTerminal.terminal.element);
    Object.assign(serialTerminal,{session,deviceId,route});
  }
  const {terminal,fit}=serialTerminal;
  Object.assign(serialTerminal,{host,language:HubI18n.getLanguage(),mode:serialInputMode(session.serial,route)});
  terminal.options.disableStdin=serialUploadLocksRoute(session.serial,route)||serialInputMode(session.serial,route)!=='command'||!serialRouteOpen(session.serial,route);
  fit.fit();
  refreshSerialDebugDisplay();
  const observer=new ResizeObserver(()=>{if(serialTerminal?.terminal===terminal&&host.isConnected&&terminal.element.parentElement===host)fit.fit();});
  observer.observe(host);
  serialTerminal.observer=observer;
}
function wireSerial(){
  const session=state,s=session.serial,route=s.port;
  const debug=serialDebug(s,route),deviceId=activeDeviceId;
  mountSerialTerminal(session,activeDeviceId,route);
  $('#serial-port').onchange=e=>chooseSignalChannel(e.target.value);
  $('#serial-baud').onchange=e=>s.baudRates[s.port]=e.target.value;
  const ending=$('#serial-ending');if(ending)ending.onchange=e=>s.ending=e.target.value;
  const buttonDraft=$('#serial-send');if(buttonDraft){buttonDraft.oninput=e=>s[s.format==='hex'?'hexDraft':'draft']=e.target.value;buttonDraft.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();$('#serial-send-button')?.click();}};}
  for(const key of ['dataBits','stopBits','parity']){const input=$(`#serial-${key}`);if(input)input.onchange=()=>serialSettings(s,route)[key]=key==='parity'?input.value:Number(input.value);}
  const scriptFile=$('#serial-script-file'),scriptButton=$('#serial-script-upload');
  if(scriptButton)scriptButton.onclick=()=>scriptFile.click();
  if(scriptFile)scriptFile.onchange=()=>{const file=scriptFile.files?.[0];scriptFile.value='';if(file)void uploadPikaScript(session,activeDeviceId,file);};
  $('#serial-copy').onclick=()=>copySerialTerminal();
  $$('[data-serial-format]').forEach(button=>button.onclick=()=>{
    const nextFormat=button.dataset.serialFormat;
    if(s.format===nextFormat)return;
    if(s.format==='text'&&s.draft.length){
      const data=new TextEncoder().encode(s.draft);
      if(data.length>4096){toast(msg("common.eachSendIsLimitedTo4096Bytes"));return;}
      s.hexDraft=[...data].map(value=>value.toString(16).padStart(2,'0').toUpperCase()).join(' ');
    }else if(s.format==='hex'&&s.hexDraft.length){
      const data=hexBytes(s.hexDraft,4096);
      if(!data){toast(msg("common.enterCompleteHexBytesEG01A0Ff"));return;}
      try{s.draft=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(Uint8Array.from(data));}
      catch{toast(msg("common.hexContentIsNotValidUtf8Text"));return;}
    }
    s.format=nextFormat;
    render();

  });
  $$('[data-serial-mode]').forEach(button=>button.onclick=()=>{
    const mode=button.dataset.serialMode;
    if(serialInputMode(s,route)===mode)return;
    stopSerialDebug(session,route);
    s.inputModeByRoute[route]=mode;
    render();
    if(mode==='command')serialTerminal?.terminal.focus();

  });
  $('#serial-connect').onclick=async()=>{
    const route=s.port;if(s.busy||serialUploadLocksRoute(s,route))return;
    s.busy=true;render();
    try{
      if(serialRouteOpen(s,route)){stopSerialDebug(session,route);await backend.command(deviceId,'serial.close',{route});delete s.openRoutes[route];}
      else{await backend.command(deviceId,'serial.open',{route,baudRate:Number(s.baudRates[route]),...serialSettings(s,route)});s.openRoutes[route]=true;}
      const settings=serialSettings(s,route);
      if(state===session)log(msg("common.valueValueSerialPortValueValue",{value1:serialCom(route),value2:route,value3:serialRouteOpen(s,route)?msg("common.open"):msg("common.off2"),value4:route==='VCOM'?'USB CDC':`${s.baudRates[route]} / ${settings.dataBits}${{none:'N',odd:'O',even:'E'}[settings.parity]}${settings.stopBits}`}),'UART');
    }catch(error){log(error.message,'ERROR',deviceId);if(state===session)toast(error.message);}finally{s.busy=false;if(state===session)render();}
  };
  $('#serial-clear').onclick=()=>{
    s.linesByRoute[route]=[];
    s.terminalDataByRoute[route]=[];
    s.terminalDataSizes[route]=0;
    debug.records=[];debug.pausedRecords=[];debug.bytes=0;debug.dropped=0;debug.decoders={};
    if(serialTerminal){
      serialTerminal.displayGeneration=(serialTerminal.displayGeneration||0)+1;
      serialTerminal.displayCursor=debug.recordId||0;
      serialTerminal.terminal.write('\x1bc');
    }
    updateSerialDebugStatus(session,route);
  };
  const sendButton=$('#serial-send-button');if(sendButton)sendButton.onclick=async()=>{
    if(!serialDebugCanSend(session,route)||debug.periodic||debug.file?.active||debug.sending)return;
    try{const data=serialDebugPayload(s);sendButton.disabled=true;await sendSerialDebug(session,deviceId,route,data);}
    catch(error){log(error.message,'ERROR',deviceId);if(state===session)toast(error.message);}
    finally{updateSerialSendControls(session,route);}
  };
  $$('[data-serial-rx-format]').forEach(button=>button.onclick=()=>{
    if(debug.rxFormat===button.dataset.serialRxFormat)return;
    debug.rxFormat=button.dataset.serialRxFormat;updateSerialWorkspace();if(!debug.paused)refreshSerialDebugDisplay();
  });
  for(const [id,key] of [['serial-timestamp','timestamp'],['serial-show-tx','showTx']]){const input=$(`#${id}`);if(input)input.onchange=()=>{debug[key]=input.checked;if(!debug.paused)refreshSerialDebugDisplay();};}
  const autoScroll=$('#serial-auto-scroll');if(autoScroll)autoScroll.onchange=()=>{debug.autoScroll=autoScroll.checked;if(debug.autoScroll)serialTerminal.terminal.scrollToBottom();};
  const pause=$('#serial-pause');if(pause)pause.onclick=()=>{debug.paused=!debug.paused;debug.pausedRecords=debug.paused?[...debug.records]:null;serialSetText('#serial-pause',tr(debug.paused?'serial.resume':'serial.pause'));pause.setAttribute('aria-pressed',String(debug.paused));if(!debug.paused)resumeSerialDebugDisplay();};
  const save=$('#serial-save');if(save)save.onclick=()=>saveSerialDebugLog(s,route);
  $('#serial-reset-counts').onclick=()=>{debug.rx=0;debug.tx=0;updateSerialDebugStatus(session,route);};
  const interval=$('#serial-interval');if(interval)interval.oninput=()=>debug.interval=interval.value;
  const periodic=$('#serial-periodic');if(periodic)periodic.onchange=()=>{
    if(!periodic.checked){stopSerialDebug(session,route);render();return;}
    try{startSerialPeriodic(session,deviceId,route);render();}catch(error){periodic.checked=false;toast(error.message);}
  };
  const file=$('#serial-file'),fileButton=$('#serial-file-send');
  if(fileButton)fileButton.onclick=()=>file.click();
  if(file)file.onchange=()=>{const selected=file.files?.[0];file.value='';if(selected)void sendSerialFile(session,deviceId,route,selected);};
  const cancel=$('#serial-file-cancel');if(cancel)cancel.onclick=()=>{if(debug.file)debug.file.cancelled=true;cancel.disabled=true;};
  const presets=$('#serial-presets'),saveCommand=$('#serial-save-command'),deleteCommand=$('#serial-delete-command');
  if(presets)presets.onchange=()=>{
    s.selectedCommand=presets.value;
    const item=presets.value===''?null:storedSerialCommands()[Number(presets.value)];
    if(item){s.format=item.format;s.ending=item.ending;s[item.format==='hex'?'hexDraft':'draft']=item.content;}
    render();
  };
  if(deleteCommand)deleteCommand.onclick=async()=>{
    if(serialCommandsSaving)return;
    const items=storedSerialCommands();if(s.selectedCommand===''||!items[s.selectedCommand])return;
    items.splice(Number(s.selectedCommand),1);
    deleteCommand.disabled=true;
    try{await persistSerialCommands(items);s.selectedCommand='';}catch{toast(msg('serial.storageFailed'));}finally{if(state===session&&state.page==='serial')render();}
  };
  if(saveCommand)saveCommand.onclick=async()=>{
    if(serialCommandsSaving)return;
    try{
      serialDebugPayload(s);const items=storedSerialCommands();if(items.length>=30){toast(msg('serial.commandLimit'));return;}
      const content=s.format==='hex'?s.hexDraft:s.draft,name=content.replace(/\s+/g,' ').slice(0,40);
      items.push({name,content,format:s.format,ending:s.ending});saveCommand.disabled=true;await persistSerialCommands(items);toast(msg('serial.commandSaved'));
    }catch(error){toast(error.message);}finally{if(state===session&&state.page==='serial')render();}
  };
  updateSerialWorkspace();
}
function wirePower(){const s=state.supply;const markDraft=()=>{s.draftDirty=true;};const setDraft=v=>{s.draft=Number(v);markDraft();$('#voltage-number').value=Number(v).toFixed(2);$('#voltage-slider').value=v;$$('[data-voltage]').forEach(b=>{const selected=Math.abs(+b.dataset.voltage-s.draft)<.001;b.classList.toggle('primary',selected);b.setAttribute('aria-pressed',String(selected));});};$('#voltage-slider').oninput=e=>setDraft(e.target.value);$('#voltage-number').oninput=e=>{s.draft=Number(e.target.value);s.draftDirty=true;$('#voltage-slider').value=s.draft;};$$('[data-voltage]').forEach(b=>b.onclick=()=>setDraft(b.dataset.voltage));$('#current-limit').oninput=e=>{s.draftLimit=Number(e.target.value);markDraft();};$('#apply-supply').onclick=async()=>{if(supplyApplyView().blocked)return;const v=s.draft,a=s.draftLimit;if(!Number.isFinite(v)||v<1.3||v>4.4||Math.abs(v*20-Math.round(v*20))>.00001){toast(msg("common.voltageMustBe130440VIn"));return;}if(!Number.isInteger(a)||a<100||a>MAX_DCDC_CURRENT_MA||a%100!==0){toast(msg("common.currentLimitMustBe100ValueMaIn100",{value1:MAX_DCDC_CURRENT_MA}));return;}s.applying=true;updateOutputSwitch('power',s.on,s.shortCircuit);try{const response=await sendCommand('dcdc.set',{targetMv:Math.round(v*1000),maxCurrentMa:a,enabled:s.on},msg("common.appliedValueVValueMa",{value1:v.toFixed(2),value2:a}));s.target=(response?.targetMv||Math.round(v*1000))/1000;s.limit=normalizeDcdcCurrentLimit(response?.maxCurrentMa||a);s.draft=s.target;s.draftLimit=s.limit;s.draftDirty=false;$('#voltage-number').value=s.draft.toFixed(2);$('#voltage-slider').value=s.draft;$('#current-limit').value=s.draftLimit;setText('[data-supply-target]',s.target.toFixed(2));}catch{}finally{s.applying=false;if(state.supply===s)updateOutputSwitch('power',s.on,s.shortCircuit);}};if($('#clear-dcdc-fault'))$('#clear-dcdc-fault').onclick=async()=>{try{await sendCommand('dcdc.clearFault',{},msg("common.adjustablePowerFaultCleared"));}catch{}};}
$('#refresh-devices').innerHTML=icon('refresh');
$('#rename-device').innerHTML=icon('edit');
$('#firmware-nav [data-firmware-icon]').innerHTML=icon('firmware');
$('#reconnect-service [data-reconnect-icon]').innerHTML=icon('refresh');
$('#reconnect-service').addEventListener('click',reconnectService);
$('#open-settings').innerHTML=icon('settings');
$$('.icon-btn[data-close]').forEach(button=>button.innerHTML=icon('close'));
function renderNavigation(){
  $('#navigation').innerHTML=pages.filter(p=>!p.topbar).map((p,i)=>`<a href="#${p.id}" class="nav-link ${state.page===p.id?'active':''}" data-page="${p.id}" title="${esc(p.title)}" aria-label="${esc(p.title)}" aria-current="${state.page===p.id?'page':'false'}">${icon(p.icon)}<span>${esc(p.title)}</span><span class="nav-number">0${i+1}</span></a>`).join('');
  document.title=`HALOHUB Studio · ${pages.find(page=>page.id===state.page).title}`;
  $('#breadcrumb').textContent=pages.find(page=>page.id===state.page).title;
}

function refreshDialogLanguage(){
  renderBulkOutputReport();
  const renameDevice=devices.find(device=>device.id===renameTargetId);
  if(renameDevice)$('#rename-device-title').textContent=tr('device.renameTitle',{name:renameDevice.name});
  const powerOffDevice=devices.find(device=>device.id===pendingPowerOffDeviceId);
  if(powerOffDevice){
    $('#confirm-title').textContent=tr('device.powerOffTitle',{name:powerOffDevice.name});
    $('#confirm-description').textContent=tr('device.powerOffDescription',{serial:powerOffDevice.serial});
  }
}

function refreshLanguage(){
  const main=$('#main'),fields=$$('input:not([type="file"]),textarea,select',main);
  const drafts=fields.map((field,index)=>({index,id:field.id,tag:field.tagName,type:field.type,value:field.value,checked:field.checked}));
  const active=document.activeElement,focusIndex=fields.indexOf(active),scrollX=window.scrollX,scrollY=window.scrollY;
  const selection=focusIndex>=0&&typeof active.selectionStart==='number'?[active.selectionStart,active.selectionEnd]:null;
  const scrollAreas=$$('[id]',main).filter(element=>element.scrollTop).map(element=>({id:element.id,top:element.scrollTop}));
  // A detached overview cache contains old text. The visible model is retained
  // by render(), including its camera, labels toggle and current pin selection.
  overviewCache?.fragment.querySelector('#cad-viewer')?._hubViewer?.destroy();overviewCache=null;
  HubI18n.applyTranslations();renderNavigation();render({preserveViewer:true});
  const refreshed=$$('input:not([type="file"]),textarea,select',main);
  for(const draft of drafts){const field=draft.id?document.getElementById(draft.id):refreshed[draft.index];if(!field||field.tagName!==draft.tag||field.type!==draft.type)continue;field.value=draft.value;if('checked'in field)field.checked=draft.checked;field._hubSync?.();}
  for(const area of scrollAreas){const element=document.getElementById(area.id);if(element)element.scrollTop=area.top;}
  const focus=focusIndex>=0?refreshed[focusIndex]:null;
  if(focus){focus.focus({preventScroll:true});if(selection)focus.setSelectionRange?.(...selection);}
  window.scrollTo(scrollX,scrollY);
  syncSettingsForm();
  updateServiceStatus(serviceConnected,serviceStatusMessage);refreshDialogLanguage();
  if($('#toast').classList.contains('show'))$('#toast').textContent=toastMessage;
}

$('#language-select').innerHTML=HubI18n.languages.map(language=>`<option value="${esc(language.code)}" lang="${esc(language.code)}">${esc(language.name)}</option>`).join('');
$('#language-select').value=HubI18n.getLanguage();
let languageSavesPending=0,languageChosenByUser=false,settingsLanguageDirty=false,settingsError=null;
function applyTheme(theme){
  const value=theme==='dark'?'dark':'light';
  document.documentElement.dataset.theme=value;
  try{localStorage.setItem('halohub.theme',value);}catch{}
  window.dispatchEvent(new CustomEvent('hub-theme-change',{detail:{theme:value}}));
}
function selectedTheme(){return $('#settings-form input[name="theme"]:checked')?.value||'light';}
function syncSettingsForm(reset=false){
  const dialog=$('#settings-dialog'),select=$('#language-select'),applying=languageSavesPending>0;
  if(reset){settingsLanguageDirty=false;settingsError=null;closeCustomSelect(select.closest('.custom-select'));}
  if(reset||!dialog.open||!settingsLanguageDirty)select.value=HubI18n.getLanguage();
  if(reset||!dialog.open)$$('input[name="theme"]',dialog).forEach(input=>input.checked=input.value===(document.documentElement.dataset.theme||'light'));
  $$('input[name="theme"]',dialog).forEach(input=>input.disabled=applying);
  select.disabled=applying;select._hubSync?.();
  const trigger=$('.custom-select-trigger',dialog),menu=$('.custom-select-menu',dialog);
  if(trigger){trigger.disabled=applying;trigger.setAttribute('aria-label',tr('language.label'));}
  if(menu)menu.setAttribute('aria-label',tr('language.label'));
  $$('[data-close]',dialog).forEach(button=>button.disabled=applying);
  $('#settings-form').setAttribute('aria-busy',String(applying));
  $('#apply-settings').disabled=applying||(select.value===HubI18n.getLanguage()&&selectedTheme()===(document.documentElement.dataset.theme||'light'));
  $('#apply-settings').textContent=tr(applying?'common.applying2':'settings.apply');
  $('#settings-error').hidden=!settingsError;
  $('#settings-error').textContent=settingsError||'';
}
enhanceSelects($('#settings-dialog'));
$('#language-select').onchange=()=>{settingsLanguageDirty=$('#language-select').value!==HubI18n.getLanguage();settingsError=null;syncSettingsForm();};
$$('#settings-form input[name="theme"]').forEach(input=>input.addEventListener('change',()=>{settingsError=null;syncSettingsForm();}));
$('#settings-form').onsubmit=async event=>{
  event.preventDefault();
  const language=$('#language-select').value;
  const theme=selectedTheme();
  if(languageSavesPending||(language===HubI18n.getLanguage()&&theme===(document.documentElement.dataset.theme||'light'))||!HubI18n.isSupportedLanguage(language))return;
  languageSavesPending++;settingsError=null;syncSettingsForm();
  try{
    await backend.savePreferences({language,theme});
    languageChosenByUser=true;
    applyTheme(theme);
    await HubI18n.changeLanguage(language);
    $('#settings-dialog').close();
  }catch(error){settingsError=msg('settings.saveFailed',{reason:error.message});}
  finally{languageSavesPending--;syncSettingsForm();}
};
$('#settings-dialog').addEventListener('cancel',event=>{
  const openMenu=$('.custom-select.open',$('#settings-dialog'));
  if(openMenu){event.preventDefault();closeCustomSelect(openMenu,true);}
  else if(languageSavesPending)event.preventDefault();
});
$('#settings-dialog').addEventListener('close',()=>syncSettingsForm(true));
window.addEventListener('hub:languagechange',refreshLanguage);
backend.addEventListener('preferences',event=>{
  const preferences=event.detail.preferences||event.detail;
  const commands=Array.isArray(preferences.serialCommands)?preferences.serialCommands:[];
  if(JSON.stringify(commands)!==JSON.stringify(serialSavedCommands)){serialSavedCommands=commands;if(state.page==='serial')render();}
  const language=preferences.language;
  if(!languageSavesPending&&['light','dark'].includes(preferences.theme))applyTheme(preferences.theme);
  if(languageSavesPending||languageChosenByUser&&!event.detail.preferences)return;
  if(HubI18n.isSupportedLanguage(language))HubI18n.changeLanguage(language);
});
HubI18n.applyTranslations();renderNavigation();syncSettingsForm();
// A small screen uses a labelled navigation sheet. Focus returns to the trigger on dismissal.
function setMobileNavigation(open,{restoreFocus=false}={}){
  document.body.classList.toggle('nav-open',open);
  $('#mobile-menu').setAttribute('aria-expanded',String(open));
  $('#nav-scrim').hidden=!open;
  if(open)$('#navigation .nav-link.active')?.focus();
  else if(restoreFocus)$('#mobile-menu').focus();
}
$('#mobile-menu').onclick=()=>setMobileNavigation(!document.body.classList.contains('nav-open'),{restoreFocus:true});
$('#nav-scrim').onclick=()=>setMobileNavigation(false,{restoreFocus:true});
$('#navigation').addEventListener('click',event=>{if(event.target.closest('a'))setMobileNavigation(false);});
document.addEventListener('keydown',event=>{
  if(!document.body.classList.contains('nav-open'))return;
  if(document.querySelector('dialog[open]'))return;
  if(event.key==='Escape'){event.preventDefault();setMobileNavigation(false,{restoreFocus:true});}
  if(event.key==='Tab'){
    const controls=[...$('#app-sidebar').querySelectorAll('a,button:not(:disabled)')].filter(el=>el.getClientRects().length);
    const first=controls[0],last=controls.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
  }
});
matchMedia('(min-width: 901px)').addEventListener('change',()=>setMobileNavigation(false));
window.addEventListener('hashchange',()=>{
  setMobileNavigation(false);navigate(location.hash.slice(1));
  $('#main').focus({preventScroll:true});window.scrollTo(0,0);
});
$('.skip-link').onclick=e=>{e.preventDefault();$('#main').focus();};
$$('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('#i2c-config-apply').onclick=applyImportedI2cConfig;
$('#i2c-config-dialog').addEventListener('close',()=>{pendingI2cConfig=null;});
$('#open-settings').onclick=()=>{syncSettingsForm(true);$('#settings-dialog').showModal();$('#settings-dialog .custom-select-trigger').focus();};
$('#confirm-off').onclick=confirmDevicePowerOff;
$('#confirm-calibration').onclick=confirmUsbCalibration;
$('#refresh-devices').onclick=async()=>{try{await backend.refresh();toast(msg("common.deviceListRefreshed"));}catch(error){toast(error.message);}};
$('#rename-device').onclick=openRenameDeviceDialog;
$('#rename-device-form').onsubmit=event=>{event.preventDefault();saveDeviceName($('#rename-device-input').value);};
$('#rename-device-reset').onclick=()=>saveDeviceName(null);
$('#rename-device-input').oninput=()=>$('#rename-device-error').hidden=true;
$('#rename-device-dialog').addEventListener('close',()=>renameTargetId=null);
setInterval(tickDevices,1000);
navigate(location.hash.slice(1)||'overview');

function cadPort(id){return (window.HUB_CAD_PORTS||[]).find(p=>p.id===id);}
function setSelectedPins(pins=[]){state.selectedPins=[...new Set(pins.filter(Number.isInteger))];state.selectedPin=state.selectedPins.length===1?state.selectedPins[0]:null;}
function locateCad({target=null,view=null,pins=[],closeup=false}={}){state.selectedCad=cadPort(target)?target:null;setSelectedPins(pins);state.focusCadOnReady={target:state.selectedCad,view,pins:state.selectedPins,closeup};location.hash='overview';}
function syncCadVoltagePresets(){const supply=state.supply;$$('[data-cad-voltage]').forEach(button=>{const selected=Math.abs(Number(button.dataset.cadVoltage)-supply.target)<.001;button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));button.disabled=!serviceConnected||!state.connected||supply.shortCircuit||supply.applying||state.pendingOutputs.has('power');});}
async function applyCadVoltagePreset(button){const ownerState=state,supply=ownerState.supply,voltage=Number(button.dataset.cadVoltage);if(!ownerState.connected||supply.shortCircuit||supply.applying||ownerState.pendingOutputs.has('power')||!VOLTAGE_PRESETS.includes(voltage))return;supply.applying=true;updateOutputSwitch('power',supply.on,supply.shortCircuit);$$('[data-cad-voltage]').forEach(control=>{control.disabled=true;control.setAttribute('aria-busy',String(control===button));});try{const response=await sendCommand('dcdc.set',{targetMv:Math.round(voltage*1000),maxCurrentMa:supply.limit,enabled:supply.on},msg("common.adjustablePowerTargetSetToValueV",{value1:voltage.toFixed(1)}));supply.target=(response?.targetMv||Math.round(voltage*1000))/1000;supply.limit=response?.maxCurrentMa||supply.limit;supply.draft=supply.target;supply.draftLimit=supply.limit;supply.draftDirty=false;}catch{}finally{supply.applying=false;if(state===ownerState)updateOutputSwitch('power',supply.on,supply.shortCircuit);if(state===ownerState&&state.page==='overview'&&state.selectedCad==='U27'&&state.selectedPin===VADJ_PIN)selectCadPort('U27');}}
function wireCadInspector(){const root=$('#port-inspector');if(!root)return;$$('[data-toggle]',root).forEach(b=>b.onclick=()=>toggleOutput(b.dataset.toggle));$$('[data-go]',root).forEach(b=>b.onclick=()=>location.hash=b.dataset.go);$$('[data-cad-voltage]',root).forEach(b=>b.onclick=()=>applyCadVoltagePreset(b));}
function selectCadPort(id){state.selectedCad=cadPort(id)?id:null;const root=$('#port-inspector');if(root){root.innerHTML=cadInspector();wireCadInspector();}$$('[data-cad-focus]').forEach(b=>{const active=b.dataset.cadFocus===state.selectedCad&&!(state.selectedCad==='U27'&&state.selectedPin===VADJ_PIN);b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});$$('[data-cad-pin-focus]').forEach(b=>{const active=state.selectedCad==='U27'&&Number(b.dataset.cadPinFocus)===state.selectedPin;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});}
function applyPendingCadFocus(root){
  const request=state.focusCadOnReady,viewer=root?._hubViewer;if(!request||!viewer)return;
  state.focusCadOnReady=null;
  const target=typeof request==='string'?request:request.target;
  const view=typeof request==='string'&&request==='U27'?'right':request.view;
  const pins=Array.isArray(request.pins)?request.pins:state.selectedPins||[];
  setSelectedPins(pins);
  if(target==='U27'&&request.closeup===true&&viewer.focusPins)viewer.focusPins(pins);
  else{
    viewer.exitPinFocus?.({redraw:false});
    if(view)viewer.setStandardView(view,true);else if(target)viewer.focus(target);
    viewer.select(target||null);if(target)viewer.selectPins?.(pins);
  }
  selectCadPort(target||null);
  viewer.emphasizeSelection?.();
}
function setOverviewCadSelection(root,target,pins=[]){
  const viewer=root?._hubViewer;setSelectedPins(pins);
  viewer?.exitPinFocus?.({redraw:false});
  viewer?.setStandardView('right',true);
  viewer?.select(target);viewer?.selectPins?.(state.selectedPins);
  selectCadPort(target);
}
function toggleCadPinShortcut(root,pin){
  const active=state.selectedCad==='U27'&&state.selectedPin===pin;
  setOverviewCadSelection(root,'U27',active?[]:[pin]);
  if(!active)root._hubViewer?.emphasizeSelection?.();
}
function toggleOverviewCadPort(root,id){
  if(id==='U27'){
    const active=state.selectedCad==='U27'&&state.selectedPins.length===0;
    setOverviewCadSelection(root,active?null:'U27');
  }else{
    setSelectedPins([]);root._hubViewer?.selectPins?.([]);root._hubViewer?.toggle(id);
  }
}
function wire3dPage(){
  if(state.page!=='overview')return;
  const root=$('#cad-viewer');if(!root)return;
  const wireShortcuts=()=>{if(!root.isConnected||$('#cad-viewer')!==root)return;$$('[data-cad-focus]').forEach(b=>b.onclick=()=>toggleOverviewCadPort(root,b.dataset.cadFocus));$$('[data-cad-pin-focus]').forEach(b=>b.onclick=()=>toggleCadPinShortcut(root,Number(b.dataset.cadPinFocus)));applyPendingCadFocus(root);};
  if(root._hubViewer&&root.dataset.ready==='true')wireShortcuts();
  else Hub3D.mount(root,{selected:state.selectedCad,selectedPins:state.selectedPins,onSelect:id=>{setSelectedPins([]);root._hubViewer?.selectPins?.([]);selectCadPort(id);},onPinSelect:pin=>{setSelectedPins(Number.isInteger(pin)?[pin]:[]);selectCadPort('U27');},onHover:id=>{const tip=$('.cad-hover',root);if(!id){tip.hidden=true;return;}const p=cadPort(id);if(p){tip.textContent=p.label;tip.hidden=false;}},onRetry:render,onReady:wireShortcuts});
  wireCadInspector();
}

// Device registry is separate from the currently selected device session.
function activeDevice(){return devices.find(d=>d.id===activeDeviceId);}
function devicePower(d){const s=d.session;if(!s.connected)return 0;return s.usb.reduce((sum,p)=>sum+(p.on?p.w:0),0)+(s.supply.on?s.supply.power:0);}
function renderDeviceChrome(){
  const current=activeDevice();
  $('#rename-device').disabled=!serviceConnected||!!current.placeholder||!state.available;
  const discovered=devices.filter(d=>!d.placeholder&&d.session.available).length;
  $('#device-count').textContent=serviceConnected?String(discovered):tr("common.serviceOffline");
  $('#device-count').setAttribute('aria-label',serviceConnected?tr('device.discoveredCount',{count:discovered}):tr("common.serviceOffline"));
  $('#device-count').title=serviceConnected?tr('device.discoveredCount',{count:discovered}):tr("common.serviceOffline");
  const deviceList=$('#device-list'),previousScroll=deviceList.scrollTop;
  deviceList.innerHTML=devices.filter(d=>!d.placeholder).map((d,i)=>{
    const connected=serviceConnected&&d.session.connected,available=serviceConnected&&d.session.available;
    const status=!serviceConnected?tr("common.serviceOffline"):d.session.reconnecting?tr("common.reconnecting"):connected?tr("common.connected"):available?tr("common.discovered2"):d.session.offlineCached?tr("session.offlineSaved"):tr("common.notFound");
    const className=connected?'online':available?'available':'offline';
    const pending=connectionPending?.deviceId===d.id;
    const action=!serviceConnected?tr("common.serviceOffline"):d.session.reconnecting?tr("common.reconnecting"):pending?(connectionPending.action==='connect'?tr("common.connecting"):tr("common.disconnecting")):connected?tr("common.disconnect"):available?tr("common.connect"):tr("common.waitingForDevice");
    const blocked=!serviceConnected||!!connectionPending||d.session.reconnecting||d.placeholder||(!connected&&!available);
    return `<div class="device-row ${d.id===activeDeviceId?'active':''} ${className}"><button class="device-row-select" data-device-id="${esc(d.id)}" title="${esc(d.name)} · ${esc(d.serial)}" aria-label="${trHtml("common.selectValueValueValue",{value1:d.name,value2:status,value3:d.serial})}" aria-pressed="${d.id===activeDeviceId}"><span class="device-avatar">${icon('usb')}<b class="device-index">${String(i+1).padStart(2,'0')}</b></span><span class="device-row-copy"><strong>${esc(d.name)}</strong><small>${status}</small></span></button><button class="device-row-connect ${connected?'connected':available?'ready':'missing'} ${pending?'pending':''}" data-device-connection="${esc(d.id)}" title="${action} ${esc(d.name)}" aria-label="${action} ${esc(d.name)}" aria-pressed="${connected}" aria-busy="${pending}"${blocked?' disabled':''}>${icon('stop')}</button></div>`;
  }).join('');
  $$('[data-device-id]').forEach(b=>b.onclick=()=>selectDevice(b.dataset.deviceId));
  $$('[data-device-connection]').forEach(b=>b.onclick=()=>toggleDeviceConnection(b.dataset.deviceConnection));
  deviceList.scrollTop=previousScroll;
  const activeRow=deviceList.querySelector('.device-row.active');
  if(activeRow){if(activeRow.offsetTop<deviceList.scrollTop)deviceList.scrollTop=activeRow.offsetTop;else if(activeRow.offsetTop+activeRow.offsetHeight>deviceList.scrollTop+deviceList.clientHeight)deviceList.scrollTop=activeRow.offsetTop+activeRow.offsetHeight-deviceList.clientHeight;}
  const status=!serviceConnected?tr("common.serviceOffline"):state.reconnecting?tr("common.reconnecting"):state.connected?tr("common.connected"):state.available?tr("common.discovered2"):tr("common.notFound");
  const pendingAction=connectionPending?.deviceId===current.id?connectionPending.action:null;
  const action=!serviceConnected?tr("common.serviceOffline"):state.reconnecting?tr("common.reconnecting2"):pendingAction==='connect'?tr("common.connecting2"):pendingAction==='disconnect'?tr("common.disconnecting2"):state.connected?tr("common.disconnectDevice"):state.available?tr("common.connectDevice"):tr("common.waitingForDevice");
  const presenceNotice=$('#device-presence-notice');
  if(presenceNotice){const showNotice=serviceConnected&&state.available&&!state.connected&&!state.reconnecting;presenceNotice.hidden=!showNotice;presenceNotice.textContent=showNotice?tr("common.deviceDiscoveredConnectItFromDeviceOverview"):'';}
  $$('[data-connection-toggle]').forEach(control=>{setText('[data-connection-command]',action,control);control.title=!serviceConnected?tr("common.localServiceDisconnected"):state.reconnecting?tr("common.reconnectingUsb"):state.connected?tr("common.disconnectThisHub"):state.available?tr("common.connectThisHub"):tr("common.noHubDiscoveredYet");control.setAttribute('aria-label',!serviceConnected?tr("common.localServiceDisconnected"):state.reconnecting?tr('common.valueIsReconnecting',{value1:current.name}):state.connected?tr('common.disconnectValue',{value1:current.name}):state.available?tr('common.connectValue',{value1:current.name}):tr("common.noHubDiscoveredYet"));control.disabled=!serviceConnected||!!connectionPending||state.reconnecting||current.placeholder||(!state.connected&&!state.available);control.classList.toggle('ready',serviceConnected&&state.available&&!state.connected&&!state.reconnecting);control.classList.toggle('connected',serviceConnected&&state.connected);control.classList.toggle('pending',serviceConnected&&(!!pendingAction||state.reconnecting));});
  $('#footer-state').textContent=current.name+' '+status;
  $('.sidebar-registry-summary').classList.toggle('no-online',!serviceConnected||!devices.some(d=>d.session.connected));
  $('#sidebar-device-summary').textContent=serviceConnected?tr('device.connectedCount',{count:devices.filter(d=>d.session.connected).length}):tr("common.serviceOffline");
  $$('[data-all-off]').forEach(control=>control.disabled=!serviceConnected||!state.connected);
  document.body.classList.toggle('disconnected',!serviceConnected||!state.connected);
  const firmwareNav=$('#firmware-nav');firmwareNav.classList.toggle('pending',state.firmware.pending);firmwareNav.setAttribute('aria-busy',String(state.firmware.pending));
}
function selectDevice(id){
  const next=devices.find(d=>d.id===id);if(!next||id===activeDeviceId||connectionPending)return;
  const currentPage=state.page;
  $('#confirm-dialog').close();pendingPowerOffDeviceId=null;
  $('#calibrate-dialog').close();pendingUsbCalibrationDeviceId=null;
  activeDeviceId=id;state=next.session;state.page=currentPage;
  refreshFromBackend(true);
}
function openRenameDeviceDialog(){
  const device=activeDevice();
  if(!device||device.placeholder)return;
  renameTargetId=device.id;
  $('#rename-device-title').textContent=tr('device.renameTitle',{name:device.name});
  $('#rename-device-serial').textContent=device.serial;
  $('#rename-device-input').value=device.name;
  $('#rename-device-error').hidden=true;
  $('#rename-device-dialog').showModal();
  $('#rename-device-input').select();
}
async function saveDeviceName(value){
  const name=value===null?null:value.trim();
  const error=$('#rename-device-error');
  if(name!==null&&(!name||[...name].length>40||/[\u0000-\u001f\u007f]/u.test(name))){error.textContent=tr("common.enter140CharactersWithoutControlCharacters");error.hidden=false;return;}
  const deviceId=renameTargetId;
  if(!deviceId)return;
  const controls=[$('#rename-device-input'),$('#rename-device-save'),$('#rename-device-reset')];
  controls.forEach(control=>control.disabled=true);
  try{
    const result=await backend.renameDevice(deviceId,name);
    const device=devices.find(item=>item.id===deviceId);
    if(device){device.name=result.name;renderDeviceChrome();}
    $('#rename-device-dialog').close();
    toast(name===null?msg("common.defaultNameRestored"):msg("common.deviceNameSaved"));
  }catch(cause){error.textContent=cause.message;error.hidden=false;}
  finally{controls.forEach(control=>control.disabled=false);}
}
async function toggleDeviceConnection(deviceId){const device=devices.find(item=>item.id===deviceId);if(!device||device.placeholder||connectionPending||device.session.reconnecting||(!device.session.connected&&!device.session.available))return;const connecting=!device.session.connected;connectionPending={deviceId:device.id,action:connecting?'connect':'disconnect'};renderDeviceChrome();try{await backend.command(device.id,connecting?'device.connect':'device.disconnect',{});toast(`${device.name} ${connecting?msg("common.connected"):msg("common.disconnected2")}`);}catch(error){toast(error.message);}finally{connectionPending=null;renderDeviceChrome();}}
function toggleConnection(){return toggleDeviceConnection(activeDeviceId);}
function openPowerOffDialog(){
  const d=activeDevice();pendingPowerOffDeviceId=d.id;
  if(!d.session.connected||pendingBulkActions.has(d.id)){pendingPowerOffDeviceId=null;return;}
  $('#confirm-title').textContent=tr('device.powerOffTitle',{name:d.name});
  $('#confirm-description').textContent=tr('device.powerOffDescription',{serial:d.serial});
  $('#confirm-dialog').showModal();
}
async function confirmDevicePowerOff(){
  const d=devices.find(d=>d.id===pendingPowerOffDeviceId);$('#confirm-dialog').close();pendingPowerOffDeviceId=null;if(!d)return;
  await runBulkOutputAction(d.id,'outputs.allOff');
}
function openUsbCalibrationDialog(){
  if(!serviceConnected||!state.connected||state.calibratingPorts||pendingBulkActions.has(activeDeviceId))return;
  pendingUsbCalibrationDeviceId=activeDeviceId;
  $('#calibrate-dialog').showModal();
}
async function confirmUsbCalibration(){
  const device=devices.find(item=>item.id===pendingUsbCalibrationDeviceId);
  $('#calibrate-dialog').close();pendingUsbCalibrationDeviceId=null;
  if(!serviceConnected||!device?.session.connected||device.session.calibratingPorts||pendingBulkActions.has(device.id))return;
  const ownerState=device.session;
  ownerState.calibratingPorts=true;
  if(device.id===activeDeviceId)render();
  try{
    await backend.command(device.id,'ports.calibrate',{});
    log(msg("usb.usbNoLoadCalibrationComplete"),'SYSTEM',device.id);
    toast(msg('usb.calibrationComplete',{name:device.name}));
  }catch(error){
    const reason=error.message==='Transfer failed'?tr("usb.makeSureThePortsHaveNoLoadOrOvercurrent"):error.message;
    log(msg('usb.calibrationFailed',{reason}),'ERROR',device.id);
    toast(msg('usb.calibrationFailed',{reason}));
  }finally{
    ownerState.calibratingPorts=false;
    if(device.id===activeDeviceId)render();
  }
}
function tickDevices(){
  $('#clock').textContent=new Date().toLocaleTimeString(HubI18n.getLanguage(),{hour:'2-digit',minute:'2-digit',hour12:false});
}

function wireI2c(){const s=state.i2c,ownerState=state,ownerId=activeDeviceId;
  $('#i2c-bus').onchange=e=>{s.bus=e.target.value;s.scanned=false;s.found=[];s.result=msg("common.waitingForTransfer");s.epoch++;s.scanning=false;render();log(msg("common.switchedToValue",{value1:s.bus}),'INFO',ownerId);loadI2cSlaveState(ownerId,s.bus);};
  $$('[data-i2c-role]').forEach(button=>button.onclick=()=>{s.role=button.dataset.i2cRole;render();if(s.role==='slave')loadI2cSlaveState(ownerId,s.bus);});
  if(s.role==='slave'){wireI2cSlave();return;}
  $('#apply-clock').onclick=async()=>{
    if(s.clockApplying)return;
    const bus=s.bus,clock=$('#i2c-clock').value;
    const frequencyHz=Number.parseInt(clock,10)*(clock.includes('MHz')?1000000:1000);
    s.clockApplying=true;
    $('#apply-clock').disabled=true;
    try{
      await sendCommand('i2c.setSpeed',{bus,frequencyHz},msg("common.valueClockSetToValue",{value1:bus,value2:clock}));
      s.clocks[bus]=clock;
    }catch{}finally{
      s.clockApplying=false;
      if(state===ownerState&&activeDeviceId===ownerId&&state.page==='i2c')render();
    }
  };
  $('#scan-start').oninput=e=>{s.start=e.target.value;updateI2cScanValidation(s);};$('#scan-end').oninput=e=>{s.end=e.target.value;updateI2cScanValidation(s);};updateI2cScanValidation(s);$('#scan-reserved').onchange=e=>s.reserved=e.target.checked;
  $('#scan-bus').onclick=()=>{
    if(!ownerState.connected||s.scanning)return;const range=updateI2cScanValidation(s);
    if(!range){$('#scan-start[aria-invalid="true"],#scan-end[aria-invalid="true"]')?.focus();return;}
    s.scanning=true;s.scanned=false;s.found=[];const epoch=++s.epoch;log(msg("common.valueScanning0xvalue0xvalue",{value1:s.bus,value2:s.start,value3:s.end}),'I2C',ownerId);render();
    sendCommand('i2c.scan',{bus:s.bus,...range}).then(result=>{if(epoch!==s.epoch||!ownerState.connected)return;s.scanning=false;s.scanned=true;s.found=result.addresses||[];log(msg("common.valueScanCompleteValueDevicesResponded",{value1:s.bus,value2:s.found.length}),'I2C',ownerId);if(activeDeviceId===ownerId){if(state.page==='i2c')render();toast(msg("common.scanCompleteValueDevices",{value1:s.found.length}));}}).catch(()=>{s.scanning=false;if(activeDeviceId===ownerId)render();});
  };
  $$('[data-address]').forEach(b=>b.onclick=()=>{const a=+b.dataset.address;if(!s.reserved&&(a<8||a>119)){toast(msg("common.thisAddressIsReservedEnableReservedAddressesToSelect"));return;}s.address=s.address===a?null:a;render();});
  $$('[data-i2c-mode]').forEach(b=>b.onclick=()=>{s.mode=b.dataset.i2cMode;render();});
  const register=$('#register');
  if(register){
    register.oninput=e=>{s.register=e.target.value;updateI2cRegisterValidation(s);};
    // Reject the entire invalid paste; maxlength alone would silently truncate it.
    register.onpaste=e=>{
      if(!e.clipboardData)return;
      const text=e.clipboardData.getData('text').trim(),start=register.selectionStart,end=register.selectionEnd;
      const value=register.value.slice(0,start)+text+register.value.slice(end);
      e.preventDefault();
      if(parseI2cRegisterAddress(value,s.width)===null){toast(i2cRegisterAddressMessage(s.width));return;}
      register.setRangeText(text,start,end,'end');s.register=register.value;updateI2cRegisterValidation(s);
    };
    updateI2cRegisterValidation(s);
  }
  if($('#reg-width'))$('#reg-width').onchange=e=>{s.width=e.target.value;updateI2cRegisterValidation(s);};
  if($('#read-length'))$('#read-length').oninput=e=>s.length=e.target.value;
  if($('#i2c-write'))wireI2cHexInput($('#i2c-write'),()=>240,value=>s.write=value);
  $$('[data-transfer]').forEach(b=>b.onclick=()=>transferI2c(b.dataset.transfer));
  if(s.mode==='batch')wireI2cBatch();
}

function wireI2cSlaveRow(element,owner,bus){
  const slave=owner.i2c.slaves[bus],rowId=Number(element.dataset.slaveRow);
  const lengthField=$('[data-slave-field="length"]',element),dataField=$('[data-slave-field="data"]',element);
  const markDirty=()=>{slave.mappingDirty=true;$('#slave-sync')?.classList.add('outline-accent');};
  wireI2cHexInput(dataField,()=>slave.mappings.find(item=>item.id===rowId)?.length,value=>{
    const row=slave.mappings.find(item=>item.id===rowId);
    if(!row||slave.active||slave.busy)return;
    row.data=value;row.dirty=true;dataField.setAttribute('value',value);markDirty();
  });
  $$('[data-slave-field]',element).filter(field=>field!==dataField).forEach(field=>field.oninput=event=>{
    const row=slave.mappings.find(item=>item.id===rowId);
    if(!row||slave.active||slave.busy)return;
    row[event.target.dataset.slaveField]=event.target.value;row.dirty=true;slave.mappingDirty=true;
    event.target.setAttribute('value',event.target.value);
    markDirty();
    if(field.dataset.slaveField==='offset')updateI2cSlaveAddressInputs(slave);
    if(field===lengthField){
      const length=Number(lengthField.value),data=dataField.value.trim()?hexBytes(dataField.value):[];
      if(Number.isInteger(length)&&length>=1&&length<=240&&data){
        row.data=[...data.slice(0,length),...Array(Math.max(0,length-data.length)).fill(0xFF)].map(i2cHex).join(' ');
        dataField.value=row.data;dataField.i2cHexValue=row.data;dataField.setAttribute('value',row.data);
      }else if(Number.isInteger(length)&&length>=1&&length<=240&&/^[0-9a-f\s]*$/i.test(dataField.value)){
        // A draft may end in a half-byte while its length is being reduced.
        row.data=(dataField.value.replace(/\s/g,'').slice(0,length*2).toUpperCase().match(/.{1,2}/g)||[]).join(' ');
        dataField.value=row.data;dataField.i2cHexValue=row.data;dataField.setAttribute('value',row.data);
      }
    }
  });
  const addressField=$('[data-slave-field="offset"]',element);
  addressField.onpaste=event=>{
    if(slave.active||slave.busy||!event.clipboardData)return;
    const text=event.clipboardData.getData('text').trim().replace(/^0x/i,'').toUpperCase(),start=addressField.selectionStart,end=addressField.selectionEnd;
    const value=addressField.value.slice(0,start)+text+addressField.value.slice(end),maximum=i2cSlaveRegisterMax(slave.width);
    event.preventDefault();
    if(!/^[0-9a-f]+$/i.test(text)||value.length>Math.max(2,Number(slave.width)*2)||maximum===null||parseHex(value,maximum)===null){toast(addressField.title);return;}
    addressField.setRangeText(text,start,end,'end');addressField.dispatchEvent(new Event('input',{bubbles:true}));
  };
  $$('[data-slave-field]',element).forEach(field=>field.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();field.blur();}});
  $('[data-slave-remove]',element).onclick=()=>removeI2cSlaveRegister(rowId);
}
function wireI2cSlave(){
  const owner=state,bus=owner.i2c.bus,slave=owner.i2c.slaves[bus];
  wireI2cConfig('slave');
  const blockSyncInteraction=event=>{
    if(!slave.syncing||!event.target.closest('button'))return;
    if(event.type==='keydown'&&!['Enter',' ','ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
    event.preventDefault();event.stopImmediatePropagation();
  };
  const root=$('.i2c-slave-layout');root.addEventListener('click',blockSyncInteraction,true);root.addEventListener('keydown',blockSyncInteraction,true);
  $$('[data-slave-address]').forEach(button=>button.onclick=()=>{
    if(slave.busy||slave.active)return;
    const address=i2cHex(Number(button.dataset.slaveAddress));
    slave.address=slave.address===address?null:address;
    $$('[data-slave-address]').forEach(item=>{const selected=slave.address!==null&&item===button;item.classList.toggle('chosen',selected);item.setAttribute('aria-pressed',String(selected));item.setAttribute('aria-label',tr("i2c.value8BitWriteAddress0xvalue7BitAddress",{value1:selected?tr("i2c.deselect"):tr("i2c.select"),value2:i2cHex(Number(item.dataset.slaveAddress)),value3:i2cHex(Number(item.dataset.slaveAddress)>>1)}));});
    $('#slave-address').textContent=slave.address?`0x${slave.address}`:tr("i2c.notSelected");
    $('#i2c-slave-address-reference').innerHTML=i2cSlaveAddressReference(slave.address);
  });
  $('#slave-width').onchange=event=>{if(slave.busy||slave.active){event.target.value=slave.width;return;}slave.width=event.target.value;updateI2cSlaveAddressInputs(slave);};
  $$('[data-slave-row]').forEach(element=>wireI2cSlaveRow(element,owner,bus));
  $('#slave-add').onclick=()=>{if(slave.busy||slave.active)return;if(slave.mappings.length>=32){toast(msg("common.upTo32RegistersCanBeConfigured"));return;}const id=slave.nextId++;slave.mappings.push({id,offset:'00',length:'1',data:'FF'});slave.mappingDirty=true;renderI2cSlave('end');$(`[data-slave-row="${id}"] [data-slave-field="offset"]`)?.focus({preventScroll:true});};
  $('#slave-refresh').onclick=async()=>{
    if(!state.connected||slave.busy||slave.polling)return;
    const deviceId=activeDeviceId,bus=state.i2c.bus,owner=state,epoch=owner.connectionEpoch;
    slave.polling=true;
    try{await refreshI2cSlaveMemory(deviceId,bus,owner,slave,true);}catch(error){if(currentI2cConnection(deviceId,owner,epoch))toast(error.message);}finally{if(currentI2cConnection(deviceId,owner,epoch))slave.polling=false;}
  };
  $('#slave-toggle').onclick=toggleI2cSlave;
  $('#slave-sync').onclick=syncI2cSlave;
  enhanceSelects(root);
  updateI2cSlaveSyncControls(slave);
  updateI2cSlaveAddressInputs(slave);
}

function wireI2cBatch(){
  const s=state.i2c;
  wireI2cConfig('batch');
  $('#batch-register-width').onchange=e=>{if(s.batchBusy)return;s.batchRegisterWidth=e.target.value;s.batchRows.forEach(row=>{row.status=null;row.readData=[];});s.batchSummary=msg("common.configurationChanged");render();};
  $$('[data-batch-row]').forEach(element=>{
    const row=s.batchRows.find(item=>item.id===Number(element.dataset.batchRow));if(!row)return;
    $$('[data-batch-field]',element).forEach(control=>{
      const update=()=>{if(s.batchBusy)return;row[control.dataset.batchField]=control.type==='number'?Number(control.value):control.value;row.status=null;row.readData=[];s.batchSummary=msg("common.configurationChanged");if(control.dataset.batchField==='direction'||control.dataset.batchField==='dataType'){const fixed=batchFixedLength(row.dataType);if(fixed)row.length=fixed;render();}};
      if(control.dataset.batchField==='write')wireI2cHexInput(control,()=>240,update);
      else control.addEventListener(control.tagName==='SELECT'?'change':'input',update);
    });
    $$('[data-batch-move]',element).forEach(button=>button.onclick=()=>{if(s.batchBusy)return;const index=s.batchRows.indexOf(row),offset=button.dataset.batchMove==='up'?-1:1,target=index+offset;if(target<0||target>=s.batchRows.length)return;[s.batchRows[index],s.batchRows[target]]=[s.batchRows[target],s.batchRows[index]];render();});
    const remove=$('[data-batch-remove]',element);if(remove)remove.onclick=()=>{if(s.batchBusy||s.batchRows.length===1)return;s.batchRows=s.batchRows.filter(item=>item!==row);s.batchSummary=msg("common.configurationChanged");render();};
  });
  $('#batch-add').onclick=()=>{
    if(s.batchBusy||s.batchRows.length>=16)return;
    const table=$('.batch-table-wrap'),previousScroll=table?.scrollTop||0;
    const atBottom=table&&table.scrollHeight-table.clientHeight-table.scrollTop<=8;
    s.batchRows.push({id:s.batchNextId++,direction:'read',address:'00',dataType:'1',length:1,write:'',status:null,readData:[]});
    s.batchSummary=msg("common.configurationChanged");render();
    const nextTable=$('.batch-table-wrap');
    if(nextTable)nextTable.scrollTop=atBottom?nextTable.scrollHeight:previousScroll;
    $('#batch-add')?.focus({preventScroll:true});
  };
  $('#batch-send').onclick=executeI2cBatch;
  // A page revisited during a pending request needs the same appearance as a
  // request started here, including the custom select buttons created below.
  const panel=$('.i2c-transfer-panel');enhanceSelects(panel);updateI2cBatch(s);
}

// Route identity belongs to the selected HUB session, while the pinout is common hardware metadata.
function serialCom(port,device=activeDevice()){
  return device?.session.serial.ports?.[port]?.path||tr("common.notFound");
}
function activeSignalRoute(family){return family==='i2c'?state.i2c.bus:state.serial.port;}
function routePins(route){const r=HUB_PIN_MAP.routes[route];if(!r?.confirmed)return [];return r.family==='serial'?[r.tx,r.rx]:[r.scl,r.sda];}
function routePinText(route){const pins=routePins(route);return pins.length?pins.map(n=>'P'+n).join(' / '):tr("common.pinMappingUnconfirmed");}
function signalPanel(family){
  const route=activeSignalRoute(family),pins=routePins(route),serial=family==='serial';
  const channels=serial?['VCOM','UART3','UART4','UART6']:['I2C0','I2C1'];
  const running=state.connected&&(serial?serialRouteOpen():true);
  const stageStatus=!state.connected?tr("common.deviceOffline"):serial?(serialRouteOpen()?tr("common.serialPortOpen"):tr("common.selectedReadyToOpen")):(state.i2c.role==='slave'?(state.i2c.slaves[route].active?tr("common.slaveRunning"):tr("common.slaveReadyToStart")):(state.i2c.scanning?tr("common.scanningBus"):tr("common.currentBus")));
  return signalPanelMarkup({route,pins,serial,channels,running,stageStatus});
}
function mappedGpioRow(i){
  const p=state.gpio[i];
  const selected=state.selectedPin===i,pinLink=`<button class="gpio-pin-link" data-gpio-pin="${i}" aria-pressed="${selected}" title="${selected?tr("i2c.deselect"):tr("common.locateInPinMap")} P${i}"><span><strong>P${i}/GPIO${i}</strong><small>${trHtml("common.digitalChannelValue",{value1:i})}</small></span></button>`;
  const output=p.mode==='Output',level=state.connected?(p.high?'HIGH':'LOW'):'—',blocked=!state.connected||p.pending,controlDisabled=!state.connected?' disabled':p.pending?' aria-disabled="true"':'',selectDisabled=blocked?' disabled':'';
  return `<article data-gpio-row="${i}" class="gpio-channel-card ${selected?'linked':''}" aria-busy="${!!p.pending}"><div class="gpio-channel-header">${pinLink}<div class="gpio-channel-actions"><span class="gpio-state-badge ${output?(p.high?'high':'low'):'input'}"${output?'':` data-input-level="${i}"`}>${output?level:tr("common.inputValue",{value1:level})}</span><button class="icon-btn gpio-remove" data-gpio-remove="${i}" title="${trHtml("common.removeGpioValue",{value1:i})}" aria-label="${trHtml("common.removeGpioValue",{value1:i})}">${icon('trash')}</button></div></div><div class="gpio-control-block"><span class="gpio-control-label">${trHtml("i2c.direction")}</span><div class="gpio-segmented" role="group" aria-label="${trHtml("common.gpioValueDirection",{value1:i})}"><button data-gpio-mode-choice="${i}:Input" aria-pressed="${!output}" class="${!output?'chosen':''}"${controlDisabled}>${trHtml("common.input2")}</button><button data-gpio-mode-choice="${i}:Output" aria-pressed="${output}" class="${output?'chosen':''}"${controlDisabled}>${trHtml("common.output")}</button></div></div><div class="gpio-control-block"><span class="gpio-control-label">${output?tr("common.outputLevel"):tr("common.inputPull")}</span>${output?`<div class="gpio-segmented level-buttons" role="group" aria-label="${trHtml("common.gpioValueOutputLevel",{value1:i})}"><button class="${!p.high?'chosen':''}" data-gpio-level="${i}:0"${controlDisabled} aria-pressed="${!p.high}">LOW</button><button class="${p.high?'chosen':''}" data-gpio-level="${i}:1"${controlDisabled} aria-pressed="${p.high}">HIGH</button></div>`:`<select aria-label="${trHtml("common.gpioValueInputPull",{value1:i})}" data-gpio-pull="${i}"${selectDisabled}>${[['Floating',tr("common.floating")],['Pull-up',tr("common.pullUp")],['Pull-down',tr("common.pullDown")]].map(([value,label])=>`<option value="${value}" ${p.pull===value?'selected':''}>${label}</option>`).join('')}</select>`}</div></article>`;
}
function mappedGpioRows(){
  return state.configuredGpio.map(mappedGpioRow).join('');
}
async function chooseSignalChannel(route){
  const r=HUB_PIN_MAP.routes[route];if(!r&&route!=='VCOM')return;
  if(route==='VCOM'||r?.family==='serial'){
    const session=state,s=session.serial;if(s.busy||s.port===route)return;
    s.port=route;setSelectedPins(routePins(route));
    if(state===session)log(msg("common.selectedValueValueSerialPortValue",{value1:serialCom(route),value2:route,value3:serialRouteOpen(s,route)?msg("common.open2"):msg("common.readyToOpen")}),'UART');
    if(state.page!=='serial'){navigate('serial');location.hash='serial';}else render();
  }else{
    if(state.i2c.bus!==route){state.i2c.bus=route;state.i2c.epoch++;state.i2c.scanning=false;state.i2c.found=[];state.i2c.scanned=false;state.i2c.result=msg("common.waitingForTransfer");log(msg("common.switchedToValueValue",{value1:route,value2:routePinText(route)}),'I2C');}
    if(state.i2c.slaves[route].active)state.i2c.role='slave';
    setSelectedPins(routePins(route));
    if(state.page!=='i2c'){navigate('i2c');location.hash='i2c';}else render();
    loadI2cSlaveState(activeDeviceId,route);
  }
}
function flashSignalPins(){
  const panel=$('#signal-panel');if(!panel)return;
  const cells=$$('.pin-cell.route-pin,.pin-active',panel);cells.forEach(c=>c.classList.add('signal-traffic'));
  setTimeout(()=>cells.forEach(c=>c.classList.remove('signal-traffic')),850);
}
function selectPhysicalPin(pin,reveal=false){
  const nextPin=state.selectedPin===pin?null:pin;state.selectedPin=nextPin;
  state.selectedPins=nextPin===null?[]:[nextPin];
  $$('[data-pin]').forEach(cell=>{const selected=Number(cell.dataset.pin)===nextPin;cell.classList.toggle('inspected-pin',selected);cell.setAttribute('aria-pressed',String(selected));});
  $$('[data-gpio-row]').forEach(row=>row.classList.toggle('linked',Number(row.dataset.gpioRow)===nextPin));
  $$('[data-gpio-pin]').forEach(button=>{const selected=Number(button.dataset.gpioPin)===nextPin;button.setAttribute('aria-pressed',String(selected));button.title=`${selected?tr("i2c.deselect"):tr("common.locateInPinMap")} P${button.dataset.gpioPin}`;});
  const configure=$('#configure-selected-pin');if(configure){const target=gpioConfigTarget(nextPin),configured=!!target&&state.configuredGpio.includes(target.gpio);configure.disabled=!target||configured;configure.innerHTML=`${icon(configured?'overview':'plus')}<span>${configured?tr("gpio.configured"):tr("gpio.configurePin")}</span>`;configure.title=target?(configured?tr("common.gpioValueConfigured",{value1:target.gpio}):tr("common.configureGpioValue",{value1:target.gpio})):nextPin===null?tr("common.selectAPinFirst"):tr("common.thisPinIsNotAConfigurableDigitalGpio");}
  if(reveal&&nextPin!==null){const board=$('.pin-board-scroll'),cell=$(`[data-pin="${nextPin}"]`);if(board&&cell)board.scrollLeft=Math.max(0,cell.offsetLeft-board.clientWidth/2+cell.offsetWidth/2);}
}
function wireSignalMapping(){
  if(!['gpio','serial','i2c'].includes(state.page))return;
  $$('[data-signal-channel]').forEach(b=>b.onclick=()=>chooseSignalChannel(b.dataset.signalChannel));
  $$('[data-pin]').forEach(b=>b.onclick=()=>selectPhysicalPin(Number(b.dataset.pin)));
  const boardScroll=$('.pin-board-scroll'),activePin=$('.pin-cell.route-pin');
  if(boardScroll&&activePin){const reveal=()=>{boardScroll.scrollLeft=Math.max(0,activePin.offsetLeft-boardScroll.clientWidth/2+activePin.offsetWidth/2);};const disclosure=$('.pin-details');if(disclosure)disclosure.ontoggle=()=>{if(disclosure.open)reveal();};}
  $$('[data-locate-u27]').forEach(b=>b.onclick=()=>locateCad({target:'U27',view:'right',pins:state.selectedPin===null?[]:[state.selectedPin],closeup:true}));
  $$('[data-locate-signal]').forEach(b=>b.onclick=()=>{const route=activeSignalRoute(state.page==='serial'?'serial':'i2c'),pins=routePins(route);if(route==='UART3')locateCad({target:'CN1'});else locateCad({target:'U27',view:'right',pins});});
  if(state.page==='serial'){
    const selector=$('#serial-port');if(selector)selector.onchange=e=>chooseSignalChannel(e.target.value);
    const baud=$('#serial-baud');if(baud)baud.onchange=e=>{state.serial.baudRates[state.serial.port]=e.target.value;};
    const toggle=$('[data-signal-connect]');if(toggle)toggle.onclick=()=>$('#serial-connect').click();
    const send=$('#serial-send-button');if(send){const original=send.onclick;send.onclick=()=>{const before=state.logs[0];original();if(state.logs[0]!==before)flashSignalPins();};}
  }else if(state.page==='i2c'){
    const bus=$('#i2c-bus');if(bus)bus.onchange=e=>chooseSignalChannel(e.target.value);
    const scan=$('[data-signal-scan]');if(scan)scan.onclick=()=>$('#scan-bus').click();
    $$('[data-transfer]').forEach(b=>{const original=b.onclick;b.onclick=()=>{const before=state.logs[0];original();if(state.logs[0]!==before)flashSignalPins();};});
  }
}

// Product UI: concise controls and essential connection information.
function deviceContextMarkup(){const device=activeDevice();return device&&!device.placeholder&&state.offlineCached?`<section class="offline-session-notice" data-offline-session="${esc(device.id)}"><p role="status">${trHtml('session.offlineNotice')}</p><button class="btn" type="button" data-clear-offline-session>${trHtml('session.clear')}</button></section>`:'';}
function wireOfflineSessionClear(){const button=$('[data-clear-offline-session]');if(button)button.onclick=clearOfflineSession;}
function syncOfflineSessionNotice(){const existing=$('[data-offline-session]');if(!state.offlineCached){existing?.remove();return;}if(!existing){$('#main').insertAdjacentHTML('afterbegin',deviceContextMarkup());wireOfflineSessionClear();}}
function clearOfflineSession(){
  const device=activeDevice();if(!device||device.placeholder||device.session.available||device.session.connected)return;
  if(!window.confirm(tr('session.clearConfirm',{name:device.name})))return;
  const page=state.page,index=devices.indexOf(device);devices.splice(index,1);firmwareReconnectedDevices.delete(device.id);
  if(!devices.length)devices.push(waitingDevice);
  activeDeviceId=devices.find(item=>item.session.connected)?.id||devices[0].id;state=activeDevice().session;state.page=page;
  refreshFromBackend(true);
}
function heading(id,_subtitle,actions=''){const p=pages.find(p=>p.id===id);return `<div class="page-heading"><h1>${p.title}</h1><div class="heading-actions">${actions}</div></div>`;}
function logPanel(){return '';}
function connectionControlMarkup(){
  const current=activeDevice(),pendingAction=connectionPending?.deviceId===current.id?connectionPending.action:null;
  const action=!serviceConnected?tr("common.serviceOffline"):state.reconnecting?tr("common.reconnecting2"):pendingAction==='connect'?tr("common.connecting2"):pendingAction==='disconnect'?tr("common.disconnecting2"):state.connected?tr("common.disconnectDevice"):state.available?tr("common.connectDevice"):tr("common.waitingForDevice");
  const blocked=!serviceConnected||connectionPending||state.reconnecting||current.placeholder||(!state.connected&&!state.available);
  const label=!serviceConnected?tr("common.localServiceDisconnected"):state.reconnecting?tr("common.valueIsReconnecting",{value1:current.name}):state.connected?tr("common.disconnectValue",{value1:current.name}):state.available?tr("common.connectValue",{value1:current.name}):tr("common.noHubDiscoveredYet");
  return `<button class="connection overview-connection ${serviceConnected&&state.available&&!state.connected&&!state.reconnecting?'ready':''} ${serviceConnected&&state.connected?'connected':''} ${serviceConnected&&(pendingAction||state.reconnecting)?'pending':''}" id="overview-connection" data-connection-toggle title="${esc(label)}" aria-label="${esc(label)}"${blocked?' disabled':''}><span class="status-dot" aria-hidden="true"></span><span class="connection-action" id="overview-connection-action" data-connection-command>${action}</span></button>`;
}
function overviewPage(){return heading('overview','',`${connectionControlMarkup()}${bulkOutputToggle('ports','overview')}`)+`<section class="overview-stats" aria-label="${trHtml("common.deviceStatus")}"><div><span>${trHtml("common.outputPower")}</span><strong><b id="total-power">${totalPowerText()}</b><small>W</small></strong></div><div><span>${trHtml("common.activeOutputs")}</span><strong><b id="active-outputs">${activeOutputs()}</b><small>/ 7</small></strong></div></section><section class="cockpit cockpit-3d">${Hub3D.stageMarkup()}<aside class="port-inspector cad-inspector" id="port-inspector" aria-label="${trHtml("common.selectedPortControls")}">${cadInspector()}</aside></section><div class="cad-port-list" aria-label="${trHtml("common.selectPort")}">${cadPortListMarkup()}</div>`;}
function cadPortListMarkup(){const vadjActive=state.selectedCad==='U27'&&state.selectedPin===VADJ_PIN;return (window.HUB_CAD_PORTS||[]).map(p=>{const active=state.selectedCad===p.id&&!(p.id==='U27'&&vadjActive),button=`<button data-cad-focus="${p.id}" class="${active?'active':''}" aria-pressed="${active}">${esc(p.short||p.label)}</button>`;if(p.id!=='U27')return button;return button+`<button data-cad-pin-focus="${VADJ_PIN}" class="${vadjActive?'active':''}" aria-label="${trHtml("cad.selectP17AdjustablePowerOutput")}" aria-pressed="${vadjActive}">${trHtml("navigation.power")}</button>`;}).join('');}
function cadInspector(){
  const p=cadPort(state.selectedCad);if(!p)return `<div class="cad-idle"><img src="assets/halohub-mark.svg" alt="" width="36" height="36"><h2>HALOHUB</h2><p>${trHtml("cad.selectAPort")}</p><dl><div><dt>${trHtml("navigation.usb")}</dt><dd>USB 2 / 3 / 4</dd></div><div><dt>${trHtml("navigation.magnetic")}</dt><dd>MAG 1 / 2 / 3</dd></div><div><dt>GPIO</dt><dd>U27 · 20 pin</dd></div></dl></div>`;
  const vadjSelected=p.id==='U27'&&state.selectedPin===VADJ_PIN,id=vadjSelected?'power':p.controlId,on=id?.startsWith('mag')?(state.connected&&state.magnetic[+id.slice(3)]):id?isOn(id):false;
  const title=`<div class="inspector-title"><span class="port-icon">${icon(vadjSelected?'power':p.icon||'usb')}</span><h2>${vadjSelected?tr("navigation.power"):esc(p.label)}</h2></div>`;
  if(id?.startsWith('usb')){
    const port=state.usb.find(x=>x.id===+id.slice(3));
    return title+measurementHealthMarkup('usb-'+port.id,port)+`<span class="tag ${on?'':'off'}" data-live-status>${!state.connected?tr("common.disconnected"):port.overcurrent?tr("cad.overcurrentLock"):on?tr("common.powerOn"):tr("common.off")}</span><div class="inspector-reading"><strong data-live-voltage>${state.connected?(on?measurementValue(port,port.v.toFixed(2)):'0.00'):'—'}</strong><span>V</span></div><div class="inspector-measures"><div><span>${trHtml("chart.current")}</span><b><span data-live-current>${state.connected?(on?measurementValue(port,Math.round(port.a*1000)):0):'—'}</span> <small>mA</small></b></div><div><span>${trHtml("chart.power")}</span><b><span data-live-power>${state.connected?(on?measurementValue(port,port.w.toFixed(2)):'0.00'):'—'}</span> <small>W</small></b></div></div><div class="control-pair"><span>${trHtml("cad.power")}</span>${switchButton(id,on,p.label+tr("cad.power"),port.overcurrent?' disabled':'')}</div><button class="btn full" data-go="usb">${trHtml("cad.usbControls")} ${icon('arrow')}</button>`;
  }
  if(id?.startsWith('mag'))return title+`<div class="inspector-status" data-live-status>${!state.connected?tr("common.disconnected"):on?tr("common.powerOn"):tr("common.powerOff")}</div><div class="control-pair"><span>${trHtml("cad.power")}</span>${switchButton(id,on,p.label+tr("cad.power"))}</div><button class="btn full" data-go="magnetic">${trHtml("navigation.magnetic")} ${icon('arrow')}</button>`;
  if(id==='power'){
    const supply=state.supply,fault=state.connected&&supply.shortCircuit;
    const presetBlocked=!serviceConnected||!state.connected||fault||supply.applying||state.pendingOutputs.has('power');
    const presets=`<div class="cad-voltage-quick"><span>${trHtml("cad.voltagePresets")}</span><div class="cad-voltage-presets" role="group" aria-label="${trHtml("cad.chooseAdjustablePowerTargetVoltage")}">${VOLTAGE_PRESETS.map(v=>{const selected=Math.abs(v-supply.target)<.01;return `<button data-cad-voltage="${v}" class="${selected?'active':''}" aria-label="${trHtml("cad.setAdjustablePowerToValueVolts",{value1:v.toFixed(1)})}" aria-pressed="${selected}"${presetBlocked?' disabled':''}>${v.toFixed(1)} V</button>`;}).join('')}</div></div>`;
    return title+measurementHealthMarkup('supply',supply)+(vadjSelected?compactCadPin():'')+`<div class="cad-power-reading-row"><div class="inspector-reading"><strong data-live-voltage>${state.connected&&on?measurementValue(state.supply,supplyVoltage().toFixed(2)):state.connected?'0.00':'—'}</strong><span>V</span></div><span class="tag ${fault?'warn':on?'':'off'}" data-live-status role="status" aria-atomic="true">${!state.connected?tr("common.disconnected"):fault?tr("common.faultLocked"):on?tr("common.outputOn"):tr("common.off")}</span></div><div class="inspector-measures"><div><span>${trHtml("chart.current")}</span><b><span data-live-current>${state.connected&&on?measurementValue(supply,supply.current):state.connected?'0':'—'}</span> <small>mA</small></b></div><div><span>${trHtml("chart.power")}</span><b><span data-live-power>${state.connected&&on?measurementValue(supply,supply.power.toFixed(2)):state.connected?'0.00':'—'}</span> <small>W</small></b></div></div>${presets}<div class="control-pair"><span>${trHtml("cad.adjustableOutput")}</span>${switchButton('power',on,tr("common.adjustablePowerOutput"),fault?' disabled':'')}</div><button class="btn full" data-go="power">${trHtml("cad.powerSettings")} ${icon('arrow')}</button>`;
  }
  if(id==='gpio')return title+compactCadPin()+`<div class="inspector-nav"><button class="btn full ${state.selectedPin===null?'':'primary'}" data-go="gpio">${state.selectedPin===null?'GPIO / PIN MAP':tr("cad.viewPvalueInPinMap",{value1:state.selectedPin})} ${icon('arrow')}</button></div>`;
  if(id==='upstream')return title+`<div class="inspector-status">${state.connected?tr("common.connected"):tr("common.disconnected")}</div><p class="muted">${state.connected?tr("cad.thisHubIsConnectedToTheComputer"):tr("cad.waitingForComputerConnection")}</p>`;
  return title+`<div class="inspector-empty">${trHtml("cad.noOutputData")}</div>`;
}
function compactCadPin(){const pin=HUB_PIN_MAP.pins.find(item=>item.n===state.selectedPin);if(!pin)return '';return `<div class="cad-selected-pin ${pin.kind}"><span>${trHtml("common.selectedPin")}</span><strong>P${pin.n}</strong><b>${esc(pin.signal)}</b><small>${esc(pin.function)}</small></div>`;}
function i2cConnectionMarkup(route,pins){
  const magnetic=window.HUB_MAGNETIC_PIN_MAPS?.find(map=>map.bus===route);
  const magneticNumber=magnetic?.connector.replace('CN','');
  const magneticGroup=magnetic?`<div class="signal-active-pins" role="group" aria-label="${trHtml("i2c.valueMagneticConnectorPins",{value1:route})}"><div class="pin-active pin-magnetic"><span>SCL / SDA</span><strong>${trHtml("i2c.magneticConnectorValue",{value1:magneticNumber})}</strong><small>MAG${magneticNumber}</small></div></div>`:'';
  const expansionGroup=`<div class="signal-active-pins" role="group" aria-label="${trHtml("i2c.valueExtensionConnectorPins",{value1:route})}">${pins.map((pin,index)=>`<div class="pin-active"><span>${index?'SDA':'SCL'}</span><strong>P${pin}</strong><small>${index?tr("i2c.data"):tr("i2c.clock")}</small></div>`).join('')}</div>`;
  return `<div class="i2c-connections">${magneticGroup}${expansionGroup}</div>`;
}
function serialConnectionSettings(serial,route){
  const settings=serialSettings(serial,route),locked=serialRouteOpen(serial,route)||serial.busy;
  return `<div class="signal-settings serial-line-settings"><label for="serial-baud">${trHtml('common.baudRate')}<input id="serial-baud" type="number" min="300" max="3000000" step="1" list="serial-baud-options" value="${esc(serial.baudRates[route])}" ${locked?'disabled':''}><datalist id="serial-baud-options">${[1200,2400,4800,9600,19200,38400,57600,115200,230400,460800,921600,1000000,2000000,3000000].map(value=>`<option value="${value}"></option>`).join('')}</datalist></label><div class="serial-line-grid"><label for="serial-dataBits">${trHtml('serial.dataBits')}<select id="serial-dataBits" ${locked?'disabled':''}>${[5,6,7,8].map(value=>`<option ${settings.dataBits===value?'selected':''}>${value}</option>`).join('')}</select></label><label for="serial-stopBits">${trHtml('serial.stopBits')}<select id="serial-stopBits" ${locked?'disabled':''}>${[1,2].map(value=>`<option ${settings.stopBits===value?'selected':''}>${value}</option>`).join('')}</select></label><label for="serial-parity">${trHtml('serial.parity')}<select id="serial-parity" ${locked?'disabled':''}>${['none','odd','even'].map(value=>`<option value="${value}" ${settings.parity===value?'selected':''}>${trHtml({none:'serial.parity.none',odd:'serial.parity.odd',even:'serial.parity.even'}[value])}</option>`).join('')}</select></label></div></div>`;
}
function signalPanelMarkup({route,pins,serial,channels,running,stageStatus}){
  const roles=serial?['TX','RX']:['SCL','SDA'];
  const isVcom=serial&&route==='VCOM';
  const uploading=serial&&serialUploadLocksRoute(state.serial,route);
  // UART3 has no confirmed connector pins: it is routed to the magnetic connector, so the
  // two pin slots collapse into one bar with the same footprint as a TX/RX pair.
  const pinContent=pins.length?pins.map((n,i)=>`<div class="pin-active"><span>${roles[i]}</span><strong>P${n}</strong><small>${serial?(i?tr("common.receive"):tr("serial.send")):(i?tr("i2c.data"):tr("i2c.clock"))}</small></div>`).join(''):`<div class="pin-active pin-magnetic"><span>${roles.join(' / ')}</span><strong>${trHtml("common.magneticConnector1")}</strong><small>MAG1</small></div>`;
  const settings=serial?`<select id="serial-port" hidden>${channels.map(c=>`<option value="${c}" ${c===route?'selected':''}>${c}</option>`).join('')}</select>${isVcom?'<select id="serial-baud" hidden><option value="115200">115200</option></select>':serialConnectionSettings(state.serial,route)}`:`<select id="i2c-bus" hidden>${channels.map(c=>`<option ${c===route?'selected':''}>${c}</option>`).join('')}</select>${state.i2c.role==='slave'?`<div class="signal-settings"><span>${trHtml("common.slaveUpTo400Khz")}</span></div>`:`<div class="signal-settings"><label for="i2c-clock">${trHtml("i2c.clock")}<select id="i2c-clock">${['100 kHz','400 kHz','1 MHz'].map(v=>`<option ${v===state.i2c.clocks[route]?'selected':''}>${v}</option>`).join('')}</select></label><button class="btn" id="apply-clock"${state.i2c.clockApplying?' disabled':disabled()}>${state.i2c.clockApplying?tr("common.applying"):tr("common.apply")}</button></div>`}`;
  const vcomTools=`<div class="vcom-script-tools"><input id="serial-script-file" type="file" accept=".py,text/x-python" hidden aria-label="${trHtml("common.selectPythonScript")}"><button class="btn vcom-script-button" id="serial-script-upload" type="button"${!running||state.serial.busy||uploading?' disabled':''}>${icon('upload')}<span id="serial-script-button-label" aria-live="polite">${serialScriptButtonLabel(state.serial.scriptUpload)}</span></button></div>`;
  return `<section class="signal-panel ${serial?'serial-mapping':'i2c-mapping'}" id="signal-panel" data-route="${route}" aria-label="${serial?tr("common.serialConnection"):tr("common.selectI2cBus")}"><div class="signal-heading"><h2>${serial?tr("common.serialConnection"):tr("common.busConnection")}</h2><span class="tag ${running?'':'off'}" id="route-status">${stageStatus}</span></div><div class="signal-channel-list">${channels.map(c=>`<button class="signal-channel ${c===route?'selected':''}" data-signal-channel="${c}"${serial?` data-open="${serialRouteOpen(state.serial,c)}" aria-label="${c}/${esc(serialCom(c))} ${serialRouteOpen(state.serial,c)?tr("common.open2"):tr("common.closed")}"`:''} aria-pressed="${c===route}" ${serial&&state.serial.busy?'disabled':''}>${serial?`<span class="serial-channel-label"><i class="serial-open-dot" aria-hidden="true"></i><strong>${c}/${esc(serialCom(c))}</strong></span>`:`<strong>${c}</strong>`}</button>`).join('')}</div>${isVcom?vcomTools:serial?`<div class="signal-active-pins" id="signal-active-pins">${pinContent}<div class="signal-ground"><span>GND</span><b>P16 / P18</b></div></div>`:i2cConnectionMarkup(route,pins)}<div class="signal-foot">${settings}${serial?`<button class="btn ${serialRouteOpen()?'':'primary'}" data-signal-connect${disabled()}${state.serial.busy||uploading?' disabled':''}>${state.serial.busy?tr("i2c.working"):serialRouteOpen()?tr("common.closeCurrentSerialPort"):tr("serial.openSerialPort")}</button>`:''}</div>${isVcom?'':`<button class="btn full signal-locate" data-locate-signal>${icon('cursor')}${trHtml("gpio.locate")}</button>`}</section>`;
}
function pinCell(n,pins){const p=HUB_PIN_MAP.pins.find(p=>p.n===n),active=pins.includes(n),gpioSignal=/^GPIO\d+$/.test(p.signal);const text=gpioSignal?p.signal:p.group?p.direction:p.signal==='VCC_3V3'?'3V3':p.signal==='VADJ_OUT'?'VADJ':p.signal;return `<button class="pin-cell ${p.kind} ${active?'route-pin':''} ${state.selectedPin===n?'inspected-pin':''}" data-pin="${n}" aria-label="P${n} ${esc(p.signal)}${active?tr("common.currentChannel"):''}" aria-pressed="${state.selectedPin===n}" title="P${n} ${p.signal}"><span class="pin-number">P${n}</span><span class="pin-socket" aria-hidden="true"></span><strong>${text}</strong></button>`;}
function usbPage(){const calibrating=state.calibratingPorts;return heading('usb','',`${metricSwitchMarkup()}<button class="btn" id="usb-calibrate" aria-busy="${calibrating}"${!state.connected||calibrating?' disabled':''}>${icon('refresh')}${calibrating?tr("common.calibrating"):tr("common.noLoadCalibration")}</button>${bulkOutputToggle('ports')}`)+`<div class="port-cards">${state.usb.map(p=>{const on=state.connected&&p.on,fault=state.connected&&p.overcurrent;return `<section class="power-card" data-usb-card="${p.id}"><div class="card-top"><div class="card-title">${icon('usb')}<h2>USB ${p.id}</h2></div><span class="tag ${fault?'warn':on?'':'off'}" data-live-status>${fault?tr("cad.overcurrentLock"):on?tr("common.powerOn"):tr("common.off")}</span></div><div class="big-reading"><span data-live-power>${on?measurementValue(p,p.w.toFixed(2)):'0.00'}</span><small>W</small></div><div class="triplet"><div><label>${trHtml("chart.voltage")}</label><strong><span data-live-voltage>${on?measurementValue(p,p.v.toFixed(2)):'0.00'}</span> V</strong></div><div><label>${trHtml("chart.current")}</label><strong><span data-live-current>${on?measurementValue(p,Math.round(p.a*1000)):0}</span> mA</strong></div></div>${measurementHealthMarkup(`usb-${p.id}`,p)}${chartFrameMarkup({key:`usb-${p.id}`,hostId:`usb-chart-${p.id}`,target:p,label:`USB ${p.id}`,paused:p.paused,smoothing:p.smoothing,pauseId:p.id,pauseDisabled:disabled()})}<div class="card-bottom"><span>${trHtml("cad.power")}</span>${switchButton('usb'+p.id,on,tr("common.usbValuePower",{value1:p.id}),fault?' disabled':'')}</div>${fault?`<button class="btn full fault-action" data-clear-port="${state.usb.indexOf(p)}">${trHtml("common.clearOvercurrentLock")}</button>`:''}</section>`;}).join('')}</div>`;}
function magneticPinout(index){const map=window.HUB_MAGNETIC_PIN_MAPS?.[index];if(!map)return '';return `<div class="magnetic-pinout" role="group" aria-label="${trHtml("common.value5PinDefinitions",{value1:esc(map.label)})}"><div class="magnetic-pinout-head"><span>${trHtml("common.5PinDefinitions")}</span><b>${esc(map.connector)} · ${esc(map.bus)}</b></div><ol>${map.pins.map(pin=>`<li class="${pin.kind}" title="${esc(pin.signal)} · ${esc(pin.function)}"><span>P${pin.n}</span><i aria-hidden="true"></i><strong>${esc(pin.short)}</strong><small>${esc(pin.diagramLabel)}</small></li>`).join('')}</ol></div>`;}
function magneticPage(){return heading('magnetic','',`${bulkOutputToggle('magnetic')}<button class="btn magnetic-locate" data-locate-view="back">${icon('cursor')}${trHtml("gpio.locate")}</button>`)+`<div class="port-cards magnetic-port-cards">${[2,0,1].map(i=>{const on=state.magnetic[i]&&state.connected;return `<section class="power-card magnetic-card" data-mag-card="${i}"><div class="card-top"><div class="card-title">${icon('magnetic')}<h2>${trHtml("common.magneticValue",{value1:i+1})}</h2></div><span class="tag ${on?'':'off'}" data-live-status>${on?tr("common.powerOn"):tr("common.powerOff")}</span></div><div class="magnetic-state ${on?'active':''}">${icon('power')}<span>${on?tr("common.powerOn"):tr("common.powerOff")}</span></div>${magneticPinout(i)}<div class="card-bottom"><span>${trHtml("cad.power")}</span>${switchButton('mag'+i,on,tr("common.magneticChannelValuePower",{value1:i+1}))}</div></section>`;}).join('')}</div>`;}
function firmwarePresentation(){
  const firmware=state.firmware;
  const phases={preparing:'firmware.preparingTransfer',transferring:'firmware.transferringFirmware',verifying:'firmware.verifyingFirmware',rebooting:'firmware.deviceRestartingToInstallFirmware',failed:'batch.transferFailed',reconnect_failed:'firmware.automaticReconnectionFailed',reconnected:'firmware.deviceReconnected'};
  const failed=['failed','reconnect_failed'].includes(firmware.phase);
  const busy=firmware.pending||firmware.requested;
  let title,detail,tone='idle';
  if(failed){title=tr(phases[firmware.phase]);detail=tr(firmware.phase==='reconnect_failed'?'common.deviceDidNotReconnectAfterRestartingCheckItAnd':'firmware.retryHint');tone='error';}
  else if(busy){title=tr(phases[firmware.phase]||'firmware.updating');detail=tr(firmware.requested?'firmware.theBootloaderWillVerifyAndInstallTheFirmware':'firmware.keepUsbConnectedAndTheDevicePowered');tone='active';}
  else if(!serviceConnected){title=tr('common.localServiceDisconnected');detail=tr('firmware.serviceRequired');}
  else if(!state.connected){title=tr('common.deviceDisconnected');detail=tr('firmware.connectHint');}
  else if(firmware.inspecting){title=tr('firmware.inspecting');detail=tr('firmware.checkingHint');tone='active';}
  else if(firmware.error){title=tr('firmware.invalidFile');detail=tr('firmware.retryHint');tone='error';}
  else if(firmware.phase==='reconnected'){title=tr(phases.reconnected);detail=tr('firmware.reconnectedHint');tone='ready';}
  else if(firmware.file&&firmware.version){title=tr('firmware.readyToUpdate');detail=tr('firmware.readyHint');tone='ready';}
  else{title=tr('firmware.waitingForFile');detail=tr('firmware.selectAnRblFirmwarePackageToStart');}
  const percent=firmware.size>0?Math.max(0,Math.min(100,Math.floor(firmware.transferred/firmware.size*100)||0)):0;
  const progressText=firmware.phase==='verifying'?tr('firmware.transferCompleteVerifying'):firmware.phase==='rebooting'?tr('firmware.transferCompleteWaitingForDeviceRestart'):firmware.phase==='preparing'?tr('firmware.preparingTransfer'):tr('firmware.transferringValue',{value1:percent});
  return {title,detail,tone,busy,percent,progressText};
}
function syncFirmwareProgress(){
  const view=firmwarePresentation(),status=$('#firmware-status'),readiness=$('#firmware-readiness'),block=$('.firmware-status-block');
  if(status&&status.textContent!==view.title)status.textContent=view.title;
  if(readiness&&readiness.textContent!==view.detail)readiness.textContent=view.detail;
  if(block){block.dataset.tone=view.tone;block.dataset.busy=String(view.busy);}
  const bar=$('#firmware-progress'),label=$('#firmware-progress-label'),value=$('#firmware-progress-value');
  if(bar)bar.value=view.percent;
  if(label&&label.textContent!==view.progressText)label.textContent=view.progressText;
  if(value)value.textContent=`${view.percent}%`;
}
function firmwarePage(){
  const device=activeDevice(),firmware=state.firmware,connected=state.connected,view=firmwarePresentation();
  const protocolVersion=connected&&typeof state.protocolVersion==='string'&&state.protocolVersion.trim()||'—';
  const firmwareVersion=connected&&typeof state.firmwareVersion==='string'&&state.firmwareVersion.trim()||'—';
  const appVersion=appInfo?.version||'—',gitSha1=appInfo?.gitSha1?.slice(0,8)||'—';
  const fileLocked=view.busy||!serviceConnected;
  const canUpdate=serviceConnected&&connected&&!view.busy&&!firmware.inspecting&&!!firmware.file&&!!firmware.version;
  const fileVersion=firmware.inspecting?tr('firmware.inspecting'):firmware.version||'—';
  const fileProtocol=firmware.inspecting?tr('firmware.inspecting'):firmware.protocolVersion||'—';
  const fileSize=firmware.file?`${(firmware.file.size/1024).toLocaleString(HubI18n.getLanguage(),{maximumFractionDigits:1})} KiB`:'—';
  const libraryOptions=firmwareLibrary.files.map(item=>`<option value="${esc(item.id)}" data-firmware-name="${esc(item.name)}" data-firmware-version="${esc(item.version)}"${firmware.libraryId===item.id?' selected':''}>${esc(item.name)} · v${esc(item.version)}</option>`).join('');
  const libraryPlaceholder=firmwareLibrary.loading?tr('firmware.loading'):firmwareLibrary.files.length?tr('firmware.selectFirmware'):tr('firmware.noFirmware');
  const summary=`<aside class="firmware-update-summary">
    <section class="panel firmware-device-panel" aria-labelledby="firmware-device-title">
      <div class="firmware-section-heading"><h2 id="firmware-device-title">${icon('usb')}${trHtml('firmware.targetDevice')}</h2><span class="tag ${connected?'':'off'}">${connected?trHtml('firmware.deviceConnected'):trHtml('common.deviceDisconnected')}</span></div>
      <h3 class="firmware-device-name">${device.placeholder?'—':esc(device.name)}</h3>
      <dl class="firmware-device">
        <div class="firmware-device-serial"><dt>${trHtml('firmware.deviceSerialNumber')}</dt><dd class="mono">${device.placeholder?'—':esc(device.serial)}</dd></div>
        <div><dt>${trHtml('firmware.firmwareVersion')}</dt><dd data-firmware-version>${esc(firmwareVersion)}</dd></div>
        <div><dt>${trHtml('firmware.protocolVersion')}</dt><dd data-protocol-version>${esc(protocolVersion)}</dd></div>
        <div><dt>${trHtml('firmware.updateInterface')}</dt><dd>${connected?'WinUSB · Misc':'—'}</dd></div>
      </dl>
    </section>
    <section class="panel firmware-app-panel" aria-labelledby="firmware-app-title"><h2 id="firmware-app-title">${trHtml('firmware.applicationInfo')}</h2><dl class="firmware-app-info"><div><dt>${trHtml('firmware.applicationVersion')}</dt><dd data-app-version>${esc(appVersion)}</dd></div><div><dt>Git SHA1</dt><dd class="mono" data-app-sha1>${esc(gitSha1)}</dd></div></dl></section>
  </aside>`;
  // Measure the known phase messages in the current language and available width.
  // Invisible copies reserve wrapping space without exposing idle progress to assistive technology.
  const reserveCopy=values=>`<span class="firmware-copy-reserve" aria-hidden="true">${values.map(value=>`<span>${esc(value)}</span>`).join('')}</span>`;
  const titleSpace=reserveCopy(['common.deviceDisconnected','common.localServiceDisconnected','firmware.waitingForFile','firmware.readyToUpdate','firmware.inspecting','firmware.invalidFile','firmware.preparingTransfer','firmware.transferringFirmware','firmware.verifyingFirmware','firmware.deviceRestartingToInstallFirmware','firmware.deviceReconnected','batch.transferFailed','firmware.automaticReconnectionFailed'].map(key=>tr(key)));
  const detailSpace=reserveCopy(['firmware.connectHint','firmware.serviceRequired','firmware.selectAnRblFirmwarePackageToStart','firmware.readyHint','firmware.checkingHint','firmware.retryHint','firmware.keepUsbConnectedAndTheDevicePowered','firmware.theBootloaderWillVerifyAndInstallTheFirmware','firmware.reconnectedHint'].map(key=>tr(key)));
  const progressSpace=reserveCopy([tr('firmware.preparingTransfer'),tr('firmware.transferringValue',{value1:100}),tr('firmware.transferCompleteVerifying'),tr('firmware.transferCompleteWaitingForDeviceRestart')]);
  const details=`<section class="panel firmware-update-details" aria-labelledby="firmware-update-title">
    <div class="firmware-section-heading"><h2 id="firmware-update-title">${icon('firmware')}${trHtml('firmware.firmwareFile')}</h2><span class="firmware-file-format">.rbl</span></div>
    <div class="firmware-file-field">
      <label class="firmware-field-label" for="firmware-library">${trHtml('firmware.selectSavedFirmware')}</label>
      <div class="firmware-library-picker"><select id="firmware-library" aria-label="${trHtml('firmware.selectSavedFirmware')}"${fileLocked||firmwareLibrary.loading||!firmwareLibrary.files.length?' disabled':''}><option value="">${libraryPlaceholder}</option>${libraryOptions}</select><button class="btn firmware-library-refresh" id="refresh-firmware-library" type="button" title="${trHtml('firmware.refreshFirmwareList')}" aria-label="${trHtml('firmware.refreshFirmwareList')}" aria-busy="${firmwareLibrary.loading}"${fileLocked||firmwareLibrary.loading?' disabled':''}>${icon('refresh')}</button></div>
      <div class="firmware-file-picker"><div class="firmware-file-actions"><input id="firmware-file" type="file" accept=".rbl" aria-label="${trHtml('firmware.uploadRblFirmwareFile')}"${fileLocked?' disabled':''}><label for="firmware-file">${icon('upload')}${trHtml('firmware.uploadFile')}</label><button class="btn firmware-folder-open" id="open-firmware-folder" type="button" aria-busy="${firmwareLibrary.opening}"${firmwareLibrary.opening||!serviceConnected?' disabled':''}>${icon('folder')}${trHtml('firmware.openSavedFolder')}</button></div></div>
      <dl class="firmware-file-versions"><div><dt>${trHtml('firmware.fileFirmwareVersion')}</dt><dd data-file-firmware-version title="${esc(fileVersion)}">${esc(fileVersion)}</dd></div><div><dt>${trHtml('firmware.protocolVersion')}</dt><dd data-file-protocol-version title="${esc(fileProtocol)}">${esc(fileProtocol)}</dd></div><div><dt>${trHtml('firmware.fileSize')}</dt><dd data-file-size>${esc(fileSize)}</dd></div></dl>
      ${firmwareLibrary.error?`<p class="firmware-error" role="alert">${esc(firmwareLibrary.error)}</p>`:''}
      <p id="firmware-folder-error" class="firmware-error" role="alert"${firmwareLibrary.folderError?'':' hidden'}>${esc(firmwareLibrary.folderError)}</p>
      ${firmware.error?`<p class="firmware-error" role="alert">${esc(firmware.error)}</p>`:''}
    </div>
    <div class="firmware-status-block" data-tone="${view.tone}" data-busy="${view.busy}"><h3>${trHtml('firmware.statusTitle')}</h3><div class="firmware-status-line"><i aria-hidden="true"></i><div class="firmware-status-title">${titleSpace}<strong id="firmware-status" role="status" aria-live="polite">${esc(view.title)}</strong></div></div><div class="firmware-status-description">${detailSpace}<p id="firmware-readiness">${esc(view.detail)}</p></div>
      <div class="firmware-progress-slot"><div class="firmware-progress-reserve" aria-hidden="true"><div class="firmware-progress-caption">${progressSpace}<span>100%</span></div><div class="firmware-progress-track"></div></div>
        ${view.busy?`<div class="firmware-progress"><div class="firmware-progress-caption"><span id="firmware-progress-label" role="status" aria-live="polite">${esc(view.progressText)}</span><span id="firmware-progress-value">${view.percent}%</span></div><progress id="firmware-progress" max="100" value="${view.percent}" aria-label="${trHtml('firmware.firmwareTransferProgress')}"></progress></div>`:''}
      </div>
    </div>
    <div class="firmware-update-footer"><p>${trHtml('firmware.keepUsbConnectedAndTheDevicePowered')}</p><button class="btn primary firmware-update-action" type="button" id="enter-firmware-update" aria-busy="${view.busy}" aria-describedby="firmware-readiness"${canUpdate?'':' disabled'}>${icon(view.busy?'refresh':'play')}${view.busy?trHtml('firmware.updating'):trHtml('firmware.startUpdate')}</button></div>
  </section>`;
  return heading('firmware','')+`<p class="firmware-page-description">${trHtml('firmware.pageHint')}</p><div class="firmware-update-panel">${summary}${details}</div>`;
}

function updateServiceStatus(connected,message){
  if(!connected)for(const device of devices){device.session.pendingOutputs.clear();for(const target of [...device.session.usb,device.session.supply])target.chartResumePending=true;for(const route of Object.keys(device.session.serial.debugByRoute||{}))stopSerialDebug(device.session,route);}
  const changed=serviceConnected!==connected;
  serviceConnected=connected;
  serviceStatusMessage=message||null;
  document.body.classList.toggle('service-offline',!connected);
  const label=$('#service-status span');
  if(label)label.textContent=message||(connected?tr("common.localServiceConnected"):tr("common.localServiceDisconnected"));
  const reconnect=$('#reconnect-service');
  reconnect.hidden=connected||message?.key==='common.connectingToLocalService';
  reconnect.disabled=serviceReconnectPending;
  reconnect.classList.toggle('pending',serviceReconnectPending);
  reconnect.setAttribute('aria-busy',String(serviceReconnectPending));
  reconnect.querySelector('[data-reconnect-label]').textContent=serviceReconnectPending?tr('service.reconnecting'):tr('service.reconnect');
  if(changed){renderDeviceChrome();updateLivePage();syncFirmwareFolderControl();if(state.page==='serial'||state.page==='firmware')render();}
}
async function reconnectService(){
  if(serviceReconnectPending||serviceConnected)return;
  serviceReconnectPending=true;
  updateServiceStatus(false,msg('service.reconnecting'));
  try{
    await backend.reconnect();
    toast(msg('service.reconnected'));
  }catch(error){
    updateServiceStatus(false,msg('service.reconnectFailed'));
    log(error.message,'ERROR');
    toast(error.message);
  }finally{
    serviceReconnectPending=false;
    updateServiceStatus(serviceConnected,serviceStatusMessage);
  }
}
function appendSerialLine(detail,type='RX'){
  const device=devices.find(item=>item.id===detail.deviceId);if(!device)return;
  const serial=device.session.serial,route=detail.route;if(!route)return;
  const data=Uint8Array.from(detail.data||[]);
  const chunks=serial.terminalDataByRoute[route]||[];
  chunks.push([...data]);
  let bytes=(serial.terminalDataSizes[route]||0)+data.length;
  while(bytes>131072||chunks.length>512)bytes-=chunks.shift().length;
  serial.terminalDataByRoute[route]=chunks;
  serial.terminalDataSizes[route]=bytes;
  const text=serial.format==='hex'?[...data].map(value=>value.toString(16).padStart(2,'0').toUpperCase()).join(' '):new TextDecoder().decode(data);
  const lines=serial.linesByRoute[route]||[];lines.push({time:new Date().toLocaleTimeString(HubI18n.getLanguage(),{hour12:false}),type,text});serial.linesByRoute[route]=lines.slice(-100);
  recordSerialDebug(device.session,route,type,data);
  if(serialInputMode(serial,route)==='command'&&device.id===activeDeviceId&&serial.port===route&&state.page==='serial'&&serialTerminal?.session===device.session&&serialTerminal.route===route)serialTerminal.terminal.write(data);
}
backend.addEventListener('devices.snapshot',event=>applyBackendSnapshot(event.detail));
backend.addEventListener('app.info',event=>{appInfo=event.detail;if(state.page==='firmware')render();});
backend.addEventListener('firmware.progress',event=>{
  const detail=event.detail,device=devices.find(item=>item.id===detail.deviceId);if(!device)return;
  const firmware=device.session.firmware;firmware.phase=detail.phase;firmware.transferred=detail.transferred;firmware.size=detail.size;
  if(device.id!==activeDeviceId||state.page!=='firmware')return;
  syncFirmwareProgress();
});
backend.addEventListener('firmware.reconnect',event=>{
  if(event.detail.status==='connected'){
    const device=devices.find(item=>item.id===event.detail.deviceId);
    if(!device?.session.connected)firmwareReconnectedDevices.add(event.detail.deviceId);
    if(device){device.session.firmware.requested=false;device.session.firmware.phase='reconnected';device.session.firmware.error='';if(device.id===activeDeviceId&&state.page==='firmware')render();}
    return;
  }
  if(event.detail.status!=='timeout')return;
  const message=tr("common.deviceDidNotReconnectAfterRestartingCheckItAnd");
  const device=devices.find(item=>item.id===event.detail.deviceId);
  if(device){const firmware=device.session.firmware;firmware.requested=false;firmware.phase='reconnect_failed';firmware.error=message;if(device.id===activeDeviceId&&state.page==='firmware')render();}
  toast(message);
});
backend.addEventListener('telemetry',event=>applyTelemetry(event.detail));
backend.addEventListener('service.connection',event=>updateServiceStatus(event.detail.connected));
backend.addEventListener('service.error',event=>{updateServiceStatus(false,msg("common.localServiceError"));log(event.detail.message||msg("common.localServiceError"),'ERROR');toast(event.detail.message||msg("common.localServiceError"));});
backend.addEventListener('serial.data',event=>appendSerialLine(event.detail));
backend.addEventListener('serial.error',event=>{const device=devices.find(item=>item.id===event.detail.deviceId);if(device)log(event.detail.message||msg("common.serialPortError"),'ERROR',device.id);});
backend.addEventListener('serial.closed',event=>{const device=devices.find(item=>item.id===event.detail.deviceId);if(device){delete device.session.serial.openRoutes[event.detail.route];if(device.id===activeDeviceId&&state.page==='serial')render();}});
window.addEventListener('pagehide',event=>{if(!event.persisted)backend.stop();});
updateServiceStatus(false,msg("common.connectingToLocalService"));
setInterval(tickMeasurementHealth,1000);
backend.start();
