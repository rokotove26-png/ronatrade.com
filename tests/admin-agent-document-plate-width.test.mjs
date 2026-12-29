import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeAgentRegister} from '../portal-src/ecosystem-v2/assets/agent-register-ui.js';
const css=readFileSync(new URL('../portal-src/ecosystem-v2/assets/admin-client-glass.css',import.meta.url),'utf8');
const scope='body[data-role="admin"][data-lens="people"] .dos.agent-editor.from ';
const cssRule=s=>{const a=css.indexOf(scope+s+'{');assert.ok(a>=0,'missing '+s);return css.slice(a,css.indexOf('}',a)+1)};
test('document fieldsets explicitly discard legacy grid and retain full-width contract controls',()=>{
 const plate=cssRule('.agent-form-column>fieldset');for(const declaration of ['display:block','width:100%','min-width:0','max-width:100%','box-sizing:border-box','grid-column:auto','grid-row:auto','grid-template-columns:none','grid-template-rows:none'])assert.ok(plate.includes(declaration),declaration);
 const contract=cssRule('.agent-form-column>fieldset>:is(.fd,.contract-check)');assert.match(contract,/width:100%;min-width:0;max-width:100%/);assert.match(contract,/grid-column:1\/-1;grid-row:auto/);
 assert.match(cssRule('.agent-form-column>fieldset>.contract-check'),/display:grid/);
});
test('company picker fills its plate, hides redundant label and wraps long names without shrinking search',()=>{
 assert.match(cssRule('.agent-companies-plate>.agent-client-picker'),/width:100%;min-width:0;max-width:100%/);
 assert.match(cssRule('.agent-companies-plate>.agent-client-picker>.fd'),/display:none!important/);
 assert.match(cssRule('.agent-companies-plate :is(.agent-picker-toggle,.agent-picker-popup,.find9,.agent-picker-results,.agent-picker-option,.agent-selected,.agent-client-choice,.agent-commission-note)'),/width:100%;min-width:0;max-width:100%/);
 assert.match(cssRule('.agent-companies-plate :is(.agent-picker-results,.agent-selected)'),/grid-template-columns:minmax\(0,1fr\)/);
 assert.match(cssRule('.agent-companies-plate :is(.agent-picker-option>b,.agent-picker-option>small,.agent-client-choice>b,.agent-commission-note)'),/white-space:normal;overflow-wrap:anywhere;word-break:normal/);
});
test('the existing Agent form renders both contract and searchable company picker in the scoped documents columns',()=>{
 const company='Сверхдлинноенаименованиеорганизациитранспортлогистики';
 const ui=makeAgentRegister({read:async()=>({data:{agents:[]}}),render(){},companies:()=>[{client_id:'c1',legal_name:company,lifecycle_state:'ACTIVE'}],open(){},back(){},esc:String,t:s=>s,pwText:s=>s});
 ui.event({type:'click',target:{closest(){return {dataset:{arWay:'docs'}}}},preventDefault(){}});
 const html=ui.form();assert.match(html,/agent-editor from/);assert.match(html,/<fieldset class="agent-companies-plate"><legend>Компании агента<\/legend><div class="agent-client-picker">/);assert.match(html,/data-ar-picker-search/);assert.ok(html.includes(company));assert.match(html,/<fieldset><legend>Работа с RONA<\/legend><label class="fd"><span>Номер договора/);
 ui.event({type:'click',target:{closest(){return {dataset:{arWay:'hand'}}}},preventDefault(){}});assert.doesNotMatch(ui.form(),/agent-companies-plate/);
});
