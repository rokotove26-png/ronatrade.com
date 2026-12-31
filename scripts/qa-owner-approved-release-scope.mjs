import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const blob=(ref,path)=>execFileSync('git',['show',`${ref}:${path}`],{maxBuffer:32*1024*1024});
const digest=b=>createHash('sha256').update(b).digest('hex');
export const APPROVAL_FILE='governance/owner-approved-canonical-risk-release-20261230.json';
const ACCEPTED_CANONICAL_BASE='088687ad9811748aaa650c9c91963f29449954ec';
const ACCEPTED_CANONICAL_HEAD='ce9cff47523b2730cdb06ca4bb76a17d35a32fa8';
const CONTACT_APPROVAL_FILE='governance/owner-approved-public-contact-phone-release-20261230.json';
const ACCEPTED_CONTACT_HEAD='6cb7d6cf97bb4cea86e693758bfb249698f5e7fd';
const RISK_OWNER_APPROVAL_FILE='governance/owner-approved-risk-resume-v6-release-20261230.json';
const ACCEPTED_RISK_HEAD='b2ac9181bccac964747c36da9284db7c35a81609';
const ROLE_COOPERATION_APPROVAL_FILE='governance/owner-approved-role-cooperation-lock-release-20261230.json';
const ACCEPTED_ROLE_COOPERATION_HEAD='cd491b933eab89e8fb3fdf1bfae4e6ec77e4f54c';
const ADMIN_CALL_CENTER_APPROVAL_FILE='governance/owner-approved-admin-call-center-label-release-20261230.json';
const ACCEPTED_CALL_CENTER_HEAD='8cd83bda3208f063a4898ca501527c99b28d61a2';
const MANUAL_SUSPENSION_APPROVAL_FILE='governance/owner-approved-manual-suspension-v8-release-20261230.json';
const ACCEPTED_MANUAL_SUSPENSION_HEAD='51f884186f4f6356e98d1ec47c905a0dc9776799';
const ROLE_CALL_CENTER_APPROVAL_FILE='governance/owner-approved-client-agent-call-center-label-release-20261230.json';
const ACCEPTED_ROLE_CALL_CENTER_HEAD='dd1783a9eb79862f4d77b613185e3e29b38ee2bf';
const SANCTION_DIALOG_APPROVAL_FILE='governance/owner-approved-branded-sanction-dialog-release-20261230.json';
const ACCEPTED_SANCTION_DIALOG_HEAD='3c6807c6ec0aa994f445342ecec9c771d871d9f0';
const ROLE_COMPANY_VISUAL_APPROVAL_FILE='governance/owner-approved-role-company-visual-release-20261230.json';
const ACCEPTED_ROLE_COMPANY_VISUAL_HEAD='66df4088359deaac563616e1ef7c28a4e2be2b84';
const ROLE_COMPANY_POLISH_APPROVAL_FILE='governance/owner-approved-role-company-polish-release-20261230.json';
const ACCEPTED_ROLE_COMPANY_POLISH_HEAD='045368680411c497511e2ce63dc8e115ef8f38ce';
const CI_EFFICIENCY_APPROVAL_FILE='governance/owner-approved-ci-efficiency-phase1-release-20261230.json';
const ACCEPTED_CI_EFFICIENCY_HEAD='2a66786da4048ebd7c4249843ae2f4dfd4fec435';
const AGENT_CONTRACT_APPROVAL_FILE='governance/owner-approved-agent-linked-contract-metadata-release-20261230.json';
const ACCEPTED_AGENT_CONTRACT_HEAD='83e4a6433ff2a94ff91c23c26cef117cd7333077';
const ADMIN_PRICES_VISUAL_APPROVAL_FILE='governance/owner-approved-admin-prices-canonical-visual-release-20261230.json';
const ACCEPTED_ADMIN_PRICES_VISUAL_HEAD='eb7a5b13362f566182ab009e2c8b8558c0f97839';
const CI_DURABLE_PHASE2_APPROVAL_FILE='governance/owner-approved-ci-efficiency-phase2-release-20261230.json';
const ACCEPTED_CI_DURABLE_PHASE2_HEAD='21d348568c2ac25d64f29990d594ed700c834a02';
const LEGACY_PRICE_RETIREMENT_APPROVAL_FILE='governance/owner-approved-legacy-price-retirement-release-20261230.json';
const ACCEPTED_LEGACY_PRICE_RETIREMENT_HEAD='37f57dbf34fbde95ad9073144f8306ffcb31a8bd';
const ADMIN_PRICE_DRAFTS_APPROVAL_FILE='governance/owner-approved-admin-price-drafts-release-20261231.json';
const ACCEPTED_ADMIN_PRICE_DRAFTS_HEAD='0085a16636efadb01ef64934a1542e303c8dbe51';
const PUBLIC_MESSENGERS_APPROVAL_FILE='governance/owner-approved-public-contact-messengers-release-20261231.json';
const ACCEPTED_PUBLIC_MESSENGERS_HEAD='8f4c0ee14b446daf91af30b65116906bba3fe548';
const ACCEPTED_ADMIN_PRICE_MONITOR_HEAD='cb7c84fed667c2a658241a465731c5db4dd8ce42';
const ACCEPTED_CONTACTS_LAYOUT_HEAD='0086a85580b5b540d8455b6cdf460822bfed9d20';
const ADMIN_MONITOR_EXACT_DEMO_APPROVAL_FILE='governance/owner-approved-admin-monitor-exact-demo-release-20261231.json';
const ACCEPTED_ADMIN_MONITOR_EXACT_DEMO_HEAD='aeb3056f6914d7473ff838eef22bcb5981a3eee0';
const ACCEPTED_ADMIN_PRICE_PASSPORT_HEAD='e196b67fe8e556a201976ddd8c6c5b1b9ec9c36a';
const ACCEPTED_ROLE_PRICES_DEMO_SHELL_HEAD='b4a4664c5f838b4dc2a6d7a3ee2976d9b7b52534';
const SALES_PRICE_PUBLICATION_APPROVAL_FILE='governance/owner-approved-sales-price-publication-release-20261231.json';
const ACCEPTED_SALES_PRICE_PUBLICATION_HEAD='e7395798c00df1ee51c51c53cc03747cea3a7eaa';
const PRICE_DEMO_FUNCTIONAL_APPROVAL_FILE='governance/owner-approved-price-demo-graphs-passports-event-cache-release-20261231.json';
const ACCEPTED_PRICE_DEMO_FUNCTIONAL_HEAD='aa8ce82a48797e46be5f816d2c411c18a7c137a0';
const EXACT_FILENAME_APPROVAL_FILE='governance/owner-approved-price-passport-original-filename-release-20261231.json';
const ACCEPTED_EXACT_FILENAME_HEAD='a82dd7dabbf49aac37589fae857bc97cbf6ee061';
const ACCEPTED_PRICE_LABEL_CENTER_HEAD='e868c8672f9f14c6765f7b1357bafae3db721a9d';
const ACCEPTED_MARKET_TERMINAL_HEAD='7fe7b2036dad8f8f5474bcdd18d771f0115df993';
const ACCEPTED_GOLD_TERMINAL_HEAD='1ff4062b26300e008456cea9028148e49c3c622e';
const SESSION_TRANSPORT_APPROVAL_FILE='governance/owner-approved-market-session-transport-release-20261231.json';
const GOLD_TERMINAL_APPROVAL_FILE='governance/owner-approved-gold-market-carousel-release-20261231.json';
const MARKET_TERMINAL_APPROVAL_FILE='governance/owner-approved-market-terminal-release-20261231.json';
const PRICE_LABEL_CENTER_APPROVAL_FILE='governance/owner-approved-price-button-label-center-release-20261231.json';
const ROLE_PRICES_DEMO_SHELL_APPROVAL_FILE='governance/owner-approved-role-prices-demo-shell-release-20261231.json';
const ADMIN_PRICE_PASSPORT_APPROVAL_FILE='governance/owner-approved-admin-price-passport-release-20261231.json';
const CONTACTS_LAYOUT_APPROVAL_FILE='governance/owner-approved-public-contact-layout-release-20261231.json';
const ADMIN_PRICE_MONITOR_APPROVAL_FILE='governance/owner-approved-admin-price-monitor-release-20261231.json';
// Each release has its own exact manifest. An accepted historical release is
// evaluated at its immutable committed endpoint, never against later website
// edits. The new release is verified independently against its exact base.
// Compare committed bytes (never a build-mutated working tree) and every
// changed path against the owner's reviewed manifest. No fallback on mismatch.
function verifyExact(base,head,approvalFile){
 assert.match(base,/^[0-9a-f]{40}$/);assert.match(head,/^[0-9a-f]{40}$/);
 const approval=JSON.parse(blob(head,approvalFile).toString('utf8'));
 assert.equal(approval.version,'RONA_OWNER_APPROVED_EXACT_DELTA_V1');
 assert.equal(approval.productionBase,base,'owner approval must bind the exact current release');
 assert.equal(git('merge-base',base,head),base,'candidate must descend from approved release');
 const actual=git('diff','--name-only',base,head).split('\n').filter(Boolean).sort();
 const expected=[...Object.keys(approval.files),approvalFile].sort();
 assert.deepEqual(actual,expected,'unexpected changed/absent file outside exact owner approval');
 for(const [path,sha] of Object.entries(approval.files)){
  assert.match(sha,/^[0-9a-f]{64}$/);assert.equal(digest(blob(head,path)),sha,`owner-approved bytes changed: ${path}`);
 }
 return {base,head,files:actual.length,approval:approvalFile};
}
export function verifyOwnerApprovedReleaseScope(base,head=git('rev-parse','HEAD')){
 assert.ok([ACCEPTED_CANONICAL_BASE,ACCEPTED_CANONICAL_HEAD,ACCEPTED_CONTACT_HEAD,ACCEPTED_RISK_HEAD,ACCEPTED_ROLE_COOPERATION_HEAD,ACCEPTED_CALL_CENTER_HEAD,ACCEPTED_MANUAL_SUSPENSION_HEAD,ACCEPTED_ROLE_CALL_CENTER_HEAD,ACCEPTED_SANCTION_DIALOG_HEAD,ACCEPTED_ROLE_COMPANY_VISUAL_HEAD,ACCEPTED_ROLE_COMPANY_POLISH_HEAD,ACCEPTED_CI_EFFICIENCY_HEAD,ACCEPTED_AGENT_CONTRACT_HEAD,ACCEPTED_ADMIN_PRICES_VISUAL_HEAD,ACCEPTED_CI_DURABLE_PHASE2_HEAD,ACCEPTED_LEGACY_PRICE_RETIREMENT_HEAD,ACCEPTED_ADMIN_PRICE_DRAFTS_HEAD,ACCEPTED_PUBLIC_MESSENGERS_HEAD,ACCEPTED_ADMIN_PRICE_MONITOR_HEAD,ACCEPTED_CONTACTS_LAYOUT_HEAD,ACCEPTED_ADMIN_MONITOR_EXACT_DEMO_HEAD,ACCEPTED_ADMIN_PRICE_PASSPORT_HEAD,ACCEPTED_ROLE_PRICES_DEMO_SHELL_HEAD,ACCEPTED_SALES_PRICE_PUBLICATION_HEAD,ACCEPTED_PRICE_DEMO_FUNCTIONAL_HEAD,ACCEPTED_EXACT_FILENAME_HEAD,ACCEPTED_PRICE_LABEL_CENTER_HEAD,ACCEPTED_MARKET_TERMINAL_HEAD,ACCEPTED_GOLD_TERMINAL_HEAD].includes(base),'unknown release base outside exact approved chain');
 const historic=verifyExact(ACCEPTED_CANONICAL_BASE,ACCEPTED_CANONICAL_HEAD,APPROVAL_FILE);
 // The old release's original proof stays independently reproducible.
 if(head===ACCEPTED_CANONICAL_HEAD){assert.equal(base,ACCEPTED_CANONICAL_BASE);return historic;}
 assert.equal(digest(blob(head,APPROVAL_FILE)),digest(blob(ACCEPTED_CANONICAL_HEAD,APPROVAL_FILE)),'historical approval manifest must remain byte-identical');
 const contact=verifyExact(ACCEPTED_CANONICAL_HEAD,ACCEPTED_CONTACT_HEAD,CONTACT_APPROVAL_FILE);
 if(head===ACCEPTED_CONTACT_HEAD){assert.ok([ACCEPTED_CANONICAL_BASE,ACCEPTED_CANONICAL_HEAD].includes(base));return {...contact,requestedBase:base,historical:historic};}
 assert.equal(digest(blob(head,CONTACT_APPROVAL_FILE)),digest(blob(ACCEPTED_CONTACT_HEAD,CONTACT_APPROVAL_FILE)),'accepted contact approval manifest must remain byte-identical');
 const risk=verifyExact(ACCEPTED_CONTACT_HEAD,ACCEPTED_RISK_HEAD,RISK_OWNER_APPROVAL_FILE);
 if(head===ACCEPTED_RISK_HEAD){assert.ok([ACCEPTED_CANONICAL_BASE,ACCEPTED_CANONICAL_HEAD,ACCEPTED_CONTACT_HEAD].includes(base));return {...risk,requestedBase:base,historical:historic,contact};}
 assert.equal(digest(blob(head,RISK_OWNER_APPROVAL_FILE)),digest(blob(ACCEPTED_RISK_HEAD,RISK_OWNER_APPROVAL_FILE)),'accepted risk approval manifest must remain byte-identical');
 const cooperation=verifyExact(ACCEPTED_RISK_HEAD,ACCEPTED_ROLE_COOPERATION_HEAD,ROLE_COOPERATION_APPROVAL_FILE);
 if(head===ACCEPTED_ROLE_COOPERATION_HEAD){assert.ok([ACCEPTED_CANONICAL_BASE,ACCEPTED_CANONICAL_HEAD,ACCEPTED_CONTACT_HEAD,ACCEPTED_RISK_HEAD].includes(base));return {...cooperation,requestedBase:base,historical:historic,contact,risk};}
 assert.equal(digest(blob(head,ROLE_COOPERATION_APPROVAL_FILE)),digest(blob(ACCEPTED_ROLE_COOPERATION_HEAD,ROLE_COOPERATION_APPROVAL_FILE)),'accepted cooperation approval manifest must remain byte-identical');
 const callCenter=verifyExact(ACCEPTED_ROLE_COOPERATION_HEAD,ACCEPTED_CALL_CENTER_HEAD,ADMIN_CALL_CENTER_APPROVAL_FILE);
 if(head===ACCEPTED_CALL_CENTER_HEAD)return {...callCenter,requestedBase:base,historical:historic,contact,risk,cooperation};
 assert.equal(digest(blob(head,ADMIN_CALL_CENTER_APPROVAL_FILE)),digest(blob(ACCEPTED_CALL_CENTER_HEAD,ADMIN_CALL_CENTER_APPROVAL_FILE)),'accepted call center approval manifest must remain byte-identical');
 const manualSuspension=verifyExact(ACCEPTED_CALL_CENTER_HEAD,ACCEPTED_MANUAL_SUSPENSION_HEAD,MANUAL_SUSPENSION_APPROVAL_FILE);
 if(head===ACCEPTED_MANUAL_SUSPENSION_HEAD)return {...manualSuspension,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter};
 assert.equal(digest(blob(head,MANUAL_SUSPENSION_APPROVAL_FILE)),digest(blob(ACCEPTED_MANUAL_SUSPENSION_HEAD,MANUAL_SUSPENSION_APPROVAL_FILE)),'accepted manual suspension approval manifest must remain byte-identical');
 const roleCallCenter=verifyExact(ACCEPTED_MANUAL_SUSPENSION_HEAD,ACCEPTED_ROLE_CALL_CENTER_HEAD,ROLE_CALL_CENTER_APPROVAL_FILE);
 if(head===ACCEPTED_ROLE_CALL_CENTER_HEAD)return {...roleCallCenter,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension};
 assert.equal(digest(blob(head,ROLE_CALL_CENTER_APPROVAL_FILE)),digest(blob(ACCEPTED_ROLE_CALL_CENTER_HEAD,ROLE_CALL_CENTER_APPROVAL_FILE)),'accepted role call center manifest must remain byte-identical');
 const sanctionDialog=verifyExact(ACCEPTED_ROLE_CALL_CENTER_HEAD,ACCEPTED_SANCTION_DIALOG_HEAD,SANCTION_DIALOG_APPROVAL_FILE);
 if(head===ACCEPTED_SANCTION_DIALOG_HEAD)return {...sanctionDialog,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter};
 assert.equal(digest(blob(head,SANCTION_DIALOG_APPROVAL_FILE)),digest(blob(ACCEPTED_SANCTION_DIALOG_HEAD,SANCTION_DIALOG_APPROVAL_FILE)),'accepted branded sanction dialog manifest must remain byte-identical');
 const roleVisual=verifyExact(ACCEPTED_SANCTION_DIALOG_HEAD,ACCEPTED_ROLE_COMPANY_VISUAL_HEAD,ROLE_COMPANY_VISUAL_APPROVAL_FILE);
 if(head===ACCEPTED_ROLE_COMPANY_VISUAL_HEAD)return {...roleVisual,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog};
 assert.equal(digest(blob(head,ROLE_COMPANY_VISUAL_APPROVAL_FILE)),digest(blob(ACCEPTED_ROLE_COMPANY_VISUAL_HEAD,ROLE_COMPANY_VISUAL_APPROVAL_FILE)),'accepted company visual manifest must remain byte-identical');
 const rolePolish=verifyExact(ACCEPTED_ROLE_COMPANY_VISUAL_HEAD,ACCEPTED_ROLE_COMPANY_POLISH_HEAD,ROLE_COMPANY_POLISH_APPROVAL_FILE);
 if(head===ACCEPTED_ROLE_COMPANY_POLISH_HEAD)return {...rolePolish,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual};
 assert.equal(digest(blob(head,ROLE_COMPANY_POLISH_APPROVAL_FILE)),digest(blob(ACCEPTED_ROLE_COMPANY_POLISH_HEAD,ROLE_COMPANY_POLISH_APPROVAL_FILE)),'accepted company polish manifest must remain byte-identical');
 const ciEfficiency=verifyExact(ACCEPTED_ROLE_COMPANY_POLISH_HEAD,ACCEPTED_CI_EFFICIENCY_HEAD,CI_EFFICIENCY_APPROVAL_FILE);
 if(head===ACCEPTED_CI_EFFICIENCY_HEAD)return {...ciEfficiency,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual,rolePolish};
 assert.equal(digest(blob(head,CI_EFFICIENCY_APPROVAL_FILE)),digest(blob(ACCEPTED_CI_EFFICIENCY_HEAD,CI_EFFICIENCY_APPROVAL_FILE)),'accepted CI efficiency manifest must remain byte-identical');
 const agentContract=verifyExact(ACCEPTED_CI_EFFICIENCY_HEAD,ACCEPTED_AGENT_CONTRACT_HEAD,AGENT_CONTRACT_APPROVAL_FILE);
 if(head===ACCEPTED_AGENT_CONTRACT_HEAD)return {...agentContract,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual,rolePolish,ciEfficiency};
 assert.equal(digest(blob(head,AGENT_CONTRACT_APPROVAL_FILE)),digest(blob(ACCEPTED_AGENT_CONTRACT_HEAD,AGENT_CONTRACT_APPROVAL_FILE)),'accepted agent contract metadata manifest must remain byte-identical');
 const pricesVisual=verifyExact(ACCEPTED_AGENT_CONTRACT_HEAD,ACCEPTED_ADMIN_PRICES_VISUAL_HEAD,ADMIN_PRICES_VISUAL_APPROVAL_FILE);
 if(head===ACCEPTED_ADMIN_PRICES_VISUAL_HEAD)return {...pricesVisual,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual,rolePolish,ciEfficiency,agentContract};
 assert.equal(digest(blob(head,ADMIN_PRICES_VISUAL_APPROVAL_FILE)),digest(blob(ACCEPTED_ADMIN_PRICES_VISUAL_HEAD,ADMIN_PRICES_VISUAL_APPROVAL_FILE)),'accepted admin prices visual manifest must remain byte-identical');
 const ciDurable=verifyExact(ACCEPTED_ADMIN_PRICES_VISUAL_HEAD,ACCEPTED_CI_DURABLE_PHASE2_HEAD,CI_DURABLE_PHASE2_APPROVAL_FILE);
 if(head===ACCEPTED_CI_DURABLE_PHASE2_HEAD)return {...ciDurable,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual,rolePolish,ciEfficiency,agentContract,pricesVisual};
 assert.equal(digest(blob(head,CI_DURABLE_PHASE2_APPROVAL_FILE)),digest(blob(ACCEPTED_CI_DURABLE_PHASE2_HEAD,CI_DURABLE_PHASE2_APPROVAL_FILE)),'accepted CI durable phase2 manifest must remain byte-identical');
 const legacyRetirement=verifyExact(ACCEPTED_CI_DURABLE_PHASE2_HEAD,ACCEPTED_LEGACY_PRICE_RETIREMENT_HEAD,LEGACY_PRICE_RETIREMENT_APPROVAL_FILE);
 if(head===ACCEPTED_LEGACY_PRICE_RETIREMENT_HEAD)return {...legacyRetirement,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual,rolePolish,ciEfficiency,agentContract,pricesVisual,ciDurable};
 assert.equal(digest(blob(head,LEGACY_PRICE_RETIREMENT_APPROVAL_FILE)),digest(blob(ACCEPTED_LEGACY_PRICE_RETIREMENT_HEAD,LEGACY_PRICE_RETIREMENT_APPROVAL_FILE)),'accepted legacy price retirement manifest must remain byte-identical');
 const priceDrafts=verifyExact(ACCEPTED_LEGACY_PRICE_RETIREMENT_HEAD,ACCEPTED_ADMIN_PRICE_DRAFTS_HEAD,ADMIN_PRICE_DRAFTS_APPROVAL_FILE);
 if(head===ACCEPTED_ADMIN_PRICE_DRAFTS_HEAD)return {...priceDrafts,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual,rolePolish,ciEfficiency,agentContract,pricesVisual,ciDurable,legacyRetirement};
 assert.equal(digest(blob(head,ADMIN_PRICE_DRAFTS_APPROVAL_FILE)),digest(blob(ACCEPTED_ADMIN_PRICE_DRAFTS_HEAD,ADMIN_PRICE_DRAFTS_APPROVAL_FILE)),'accepted admin price drafts manifest must remain byte-identical');
 const publicMessengers=verifyExact(ACCEPTED_ADMIN_PRICE_DRAFTS_HEAD,ACCEPTED_PUBLIC_MESSENGERS_HEAD,PUBLIC_MESSENGERS_APPROVAL_FILE);
 if(head===ACCEPTED_PUBLIC_MESSENGERS_HEAD)return {...publicMessengers,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual,rolePolish,ciEfficiency,agentContract,pricesVisual,ciDurable,legacyRetirement,priceDrafts};
 assert.equal(digest(blob(head,PUBLIC_MESSENGERS_APPROVAL_FILE)),digest(blob(ACCEPTED_PUBLIC_MESSENGERS_HEAD,PUBLIC_MESSENGERS_APPROVAL_FILE)),'accepted public contact messengers manifest must remain byte-identical');
 const priceMonitor=verifyExact(ACCEPTED_PUBLIC_MESSENGERS_HEAD,ACCEPTED_ADMIN_PRICE_MONITOR_HEAD,ADMIN_PRICE_MONITOR_APPROVAL_FILE);
 if(head===ACCEPTED_ADMIN_PRICE_MONITOR_HEAD)return {...priceMonitor,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual,rolePolish,ciEfficiency,agentContract,pricesVisual,ciDurable,legacyRetirement,priceDrafts,publicMessengers};
 assert.equal(digest(blob(head,ADMIN_PRICE_MONITOR_APPROVAL_FILE)),digest(blob(ACCEPTED_ADMIN_PRICE_MONITOR_HEAD,ADMIN_PRICE_MONITOR_APPROVAL_FILE)),'accepted admin price monitor manifest must remain byte-identical');
 const contactsLayout=verifyExact(ACCEPTED_ADMIN_PRICE_MONITOR_HEAD,ACCEPTED_CONTACTS_LAYOUT_HEAD,CONTACTS_LAYOUT_APPROVAL_FILE);
 if(head===ACCEPTED_CONTACTS_LAYOUT_HEAD)return {...contactsLayout,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual,rolePolish,ciEfficiency,agentContract,pricesVisual,ciDurable,legacyRetirement,priceDrafts,publicMessengers,priceMonitor};
 assert.equal(digest(blob(head,CONTACTS_LAYOUT_APPROVAL_FILE)),digest(blob(ACCEPTED_CONTACTS_LAYOUT_HEAD,CONTACTS_LAYOUT_APPROVAL_FILE)),'accepted public contact layout manifest must remain byte-identical');
 const monitorExact=verifyExact(ACCEPTED_CONTACTS_LAYOUT_HEAD,ACCEPTED_ADMIN_MONITOR_EXACT_DEMO_HEAD,ADMIN_MONITOR_EXACT_DEMO_APPROVAL_FILE);
 if(head===ACCEPTED_ADMIN_MONITOR_EXACT_DEMO_HEAD)return {...monitorExact,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual,rolePolish,ciEfficiency,agentContract,pricesVisual,ciDurable,legacyRetirement,priceDrafts,publicMessengers,priceMonitor,contactsLayout};
 assert.equal(digest(blob(head,ADMIN_MONITOR_EXACT_DEMO_APPROVAL_FILE)),digest(blob(ACCEPTED_ADMIN_MONITOR_EXACT_DEMO_HEAD,ADMIN_MONITOR_EXACT_DEMO_APPROVAL_FILE)),'accepted admin monitor exact Demo manifest must remain byte-identical');
 const pricePassport=verifyExact(ACCEPTED_ADMIN_MONITOR_EXACT_DEMO_HEAD,ACCEPTED_ADMIN_PRICE_PASSPORT_HEAD,ADMIN_PRICE_PASSPORT_APPROVAL_FILE);
 if(head===ACCEPTED_ADMIN_PRICE_PASSPORT_HEAD)return {...pricePassport,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual,rolePolish,ciEfficiency,agentContract,pricesVisual,ciDurable,legacyRetirement,priceDrafts,publicMessengers,priceMonitor,contactsLayout,monitorExact};
 assert.equal(digest(blob(head,ADMIN_PRICE_PASSPORT_APPROVAL_FILE)),digest(blob(ACCEPTED_ADMIN_PRICE_PASSPORT_HEAD,ADMIN_PRICE_PASSPORT_APPROVAL_FILE)),'accepted admin price passport manifest must remain byte-identical');
 const rolePricesShell=verifyExact(ACCEPTED_ADMIN_PRICE_PASSPORT_HEAD,ACCEPTED_ROLE_PRICES_DEMO_SHELL_HEAD,ROLE_PRICES_DEMO_SHELL_APPROVAL_FILE);
 if(head===ACCEPTED_ROLE_PRICES_DEMO_SHELL_HEAD)return {...rolePricesShell,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual,rolePolish,ciEfficiency,agentContract,pricesVisual,ciDurable,legacyRetirement,priceDrafts,publicMessengers,priceMonitor,contactsLayout,monitorExact,pricePassport};
 assert.equal(digest(blob(head,ROLE_PRICES_DEMO_SHELL_APPROVAL_FILE)),digest(blob(ACCEPTED_ROLE_PRICES_DEMO_SHELL_HEAD,ROLE_PRICES_DEMO_SHELL_APPROVAL_FILE)),'accepted role prices Demo shell manifest must remain byte-identical');
 const salesPublication=verifyExact(ACCEPTED_ROLE_PRICES_DEMO_SHELL_HEAD,ACCEPTED_SALES_PRICE_PUBLICATION_HEAD,SALES_PRICE_PUBLICATION_APPROVAL_FILE);
 if(head===ACCEPTED_SALES_PRICE_PUBLICATION_HEAD)return {...salesPublication,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual,rolePolish,ciEfficiency,agentContract,pricesVisual,ciDurable,legacyRetirement,priceDrafts,publicMessengers,priceMonitor,contactsLayout,monitorExact,pricePassport,rolePricesShell};
 assert.equal(digest(blob(head,SALES_PRICE_PUBLICATION_APPROVAL_FILE)),digest(blob(ACCEPTED_SALES_PRICE_PUBLICATION_HEAD,SALES_PRICE_PUBLICATION_APPROVAL_FILE)),'accepted sales publication manifest must remain byte-identical');
 const priceDemo=verifyExact(ACCEPTED_SALES_PRICE_PUBLICATION_HEAD,ACCEPTED_PRICE_DEMO_FUNCTIONAL_HEAD,PRICE_DEMO_FUNCTIONAL_APPROVAL_FILE);
 if(head===ACCEPTED_PRICE_DEMO_FUNCTIONAL_HEAD)return {...priceDemo,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual,rolePolish,ciEfficiency,agentContract,pricesVisual,ciDurable,legacyRetirement,priceDrafts,publicMessengers,priceMonitor,contactsLayout,monitorExact,pricePassport,rolePricesShell,salesPublication};
 assert.equal(digest(blob(head,PRICE_DEMO_FUNCTIONAL_APPROVAL_FILE)),digest(blob(ACCEPTED_PRICE_DEMO_FUNCTIONAL_HEAD,PRICE_DEMO_FUNCTIONAL_APPROVAL_FILE)),'accepted price Demo functional manifest must remain byte-identical');
 const exactFilename=verifyExact(ACCEPTED_PRICE_DEMO_FUNCTIONAL_HEAD,ACCEPTED_EXACT_FILENAME_HEAD,EXACT_FILENAME_APPROVAL_FILE);
 if(head===ACCEPTED_EXACT_FILENAME_HEAD)return {...exactFilename,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual,rolePolish,ciEfficiency,agentContract,pricesVisual,ciDurable,legacyRetirement,priceDrafts,publicMessengers,priceMonitor,contactsLayout,monitorExact,pricePassport,rolePricesShell,salesPublication,priceDemo};
 assert.equal(digest(blob(head,EXACT_FILENAME_APPROVAL_FILE)),digest(blob(ACCEPTED_EXACT_FILENAME_HEAD,EXACT_FILENAME_APPROVAL_FILE)),'accepted original filename manifest must remain byte-identical');
 const priceLabel=verifyExact(ACCEPTED_EXACT_FILENAME_HEAD,ACCEPTED_PRICE_LABEL_CENTER_HEAD,PRICE_LABEL_CENTER_APPROVAL_FILE);
 if(head===ACCEPTED_PRICE_LABEL_CENTER_HEAD)return {...priceLabel,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual,rolePolish,ciEfficiency,agentContract,pricesVisual,ciDurable,legacyRetirement,priceDrafts,publicMessengers,priceMonitor,contactsLayout,monitorExact,pricePassport,rolePricesShell,salesPublication,priceDemo,exactFilename};
 assert.equal(digest(blob(head,PRICE_LABEL_CENTER_APPROVAL_FILE)),digest(blob(ACCEPTED_PRICE_LABEL_CENTER_HEAD,PRICE_LABEL_CENTER_APPROVAL_FILE)),'accepted centered-label manifest must remain byte-identical');
 const marketTerminal=verifyExact(ACCEPTED_PRICE_LABEL_CENTER_HEAD,ACCEPTED_MARKET_TERMINAL_HEAD,MARKET_TERMINAL_APPROVAL_FILE);
 if(head===ACCEPTED_MARKET_TERMINAL_HEAD)return {...marketTerminal,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual,rolePolish,ciEfficiency,agentContract,pricesVisual,ciDurable,legacyRetirement,priceDrafts,publicMessengers,priceMonitor,contactsLayout,monitorExact,pricePassport,rolePricesShell,salesPublication,priceDemo,exactFilename,priceLabel};
 assert.equal(digest(blob(head,MARKET_TERMINAL_APPROVAL_FILE)),digest(blob(ACCEPTED_MARKET_TERMINAL_HEAD,MARKET_TERMINAL_APPROVAL_FILE)),'accepted market terminal manifest must remain byte-identical');
 const goldTerminal=verifyExact(ACCEPTED_MARKET_TERMINAL_HEAD,ACCEPTED_GOLD_TERMINAL_HEAD,GOLD_TERMINAL_APPROVAL_FILE);
 if(head===ACCEPTED_GOLD_TERMINAL_HEAD)return {...goldTerminal,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual,rolePolish,ciEfficiency,agentContract,pricesVisual,ciDurable,legacyRetirement,priceDrafts,publicMessengers,priceMonitor,contactsLayout,monitorExact,pricePassport,rolePricesShell,salesPublication,priceDemo,exactFilename,priceLabel,marketTerminal};
 assert.equal(digest(blob(head,GOLD_TERMINAL_APPROVAL_FILE)),digest(blob(ACCEPTED_GOLD_TERMINAL_HEAD,GOLD_TERMINAL_APPROVAL_FILE)),'accepted gold terminal manifest must remain byte-identical');
 const current=verifyExact(ACCEPTED_GOLD_TERMINAL_HEAD,head,SESSION_TRANSPORT_APPROVAL_FILE);
 return {...current,requestedBase:base,historical:historic,contact,risk,cooperation,callCenter,manualSuspension,roleCallCenter,sanctionDialog,roleVisual,rolePolish,ciEfficiency,agentContract,pricesVisual,ciDurable,legacyRetirement,priceDrafts,publicMessengers,priceMonitor,contactsLayout,monitorExact,pricePassport,rolePricesShell,salesPublication,priceDemo,exactFilename,priceLabel,marketTerminal,goldTerminal};
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href){const proof=verifyOwnerApprovedReleaseScope(process.argv[2],process.argv[3]||undefined);console.log('OWNER_APPROVED_EXACT_RELEASE_DELTA=PASS',JSON.stringify(proof));}
