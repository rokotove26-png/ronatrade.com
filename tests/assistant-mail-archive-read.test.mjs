import {test} from "node:test";
import assert from "node:assert/strict";
import {createArchiveReader} from "../supabase/functions/rona-mail-bridge/archive-read.mjs";
import {ASSISTANT_ADMIN_TOOLS, createAssistantAdminRuntime} from "../supabase/functions/rona-mcp-gateway/assistant-admin-tools.mjs";
const enc=new TextEncoder();
const office="office_kg@example.test";
function mock({epoch=23, readonly=true, mismatched=false, fetchSize=100, failUid}={}){
  const commands=[];
  let closed=0;
  let reader=createArchiveReader({
    mailbox:office,login:async()=>({close(){closed++}}),
    listMailboxes:async()=>[
      {name:"INBOX",decodedName:"INBOX",flags:[]},
      {name:"INBOX.&BB8EQAQ4BDwENQRA-",decodedName:"Пример",flags:[]},
      {name:"Sent Messages",decodedName:"Sent Messages",flags:["\\Sent"]},
      {name:"NoSelect",decodedName:"NoSelect",flags:["\\Noselect"]}
    ],
    writeLine:async(c,cmd)=>{commands.push(cmd)},
    readUntilTag:async(c,t)=>t==="ar001"?["* 4 EXISTS","* OK [UIDVALIDITY "+epoch+"]",t+" OK "+(readonly?"[READ-ONLY]":"[READ-WRITE]")]:["* SEARCH 1 4 9 10 10",t+" OK"],
    readFetch:async(c,t)=>{
      const uid=Number(commands.at(-1).match(/UID FETCH (\d+)/)[1]);
      return {lines:["* 1 FETCH (UID "+(mismatched?uid+1:uid)+" RFC822.SIZE "+fetchSize+")",t+(uid===failUid?" NO":" OK")],
        literals:commands.at(-1).includes("PEEK")?[enc.encode("MESSAGE-ID: <"+uid+"@test>")]:[]}
    },
    parseHeaders:()=>({from:office,to:"buyer@example.test",cc:"logist@example.test","message-id":"<abc@test>",subject:"Test"}),
    emails:s=>s?[s]:[],fromName:()=>null,
    parseMessage:async()=>({subject:"Test",text:"body",messageId:"<abc@test>",attachments:[{content:new Uint8Array([1,2,3])}]}),
    maxFetchBytes:500
  });
  return {reader,commands,get closed(){return closed}};
}
test("lists all selectable folders including Sent and modified UTF-7",async()=>{
  const m=mock();const r=await m.reader.list();
  assert.equal(r.folders.length,3);assert.equal(r.folders[2].name,"Sent Messages");
  assert.equal(m.closed,1);assert.deepEqual(m.commands,[]);
});
test("bounded pages use EXAMINE, UID SEARCH and BODY.PEEK only, exact UIDVALIDITY",async()=>{
  const m=mock();const r=await m.reader.page({folder:"Sent Messages",limit:2});
  assert.deepEqual(r.messages.map(x=>x.imap_uid),[10,9]);assert.equal(r.next_before_uid,9);
  assert.equal(r.messages[0].direction,"OUTBOUND");assert.equal(r.messages[0].uid_validity,23);
  assert.equal(r.messages[0].to_addrs[0],"buyer@example.test");
  const p=await m.reader.page({folder:"Sent Messages",limit:2,before_uid:9,uid_validity:23});
  assert.deepEqual(p.messages.map(x=>x.imap_uid),[4,1]);assert.equal(p.next_before_uid,null);
  assert(m.commands.every(x=>/^(ar\d+) (EXAMINE |UID SEARCH |UID FETCH )/.test(x)));
  assert(m.commands.filter(x=>x.includes("UID FETCH")).every(x=>x.includes("BODY.PEEK")));
});
test("does not accept stale epoch, nonexistent folder, injection or missing cursor epoch",async()=>{
  for(const args of [{folder:"INBOX",uid_validity:22},{folder:"NoSelect"},{folder:"INBOX\r\nSTORE 1 +FLAGS (\\Seen)"},{folder:"INBOX",before_uid:9}]){
    const m=mock();await assert.rejects(m.reader.page(args));assert(!m.commands.some(x=>x.includes("UID FETCH")));
  }
});
test("fails closed for read-write, wrong UID or failed fetch, without advancing cursor",async()=>{
  for(const opts of [{readonly:false},{mismatched:true},{failUid:9}]){
    const m=mock(opts);await assert.rejects(m.reader.page({folder:"INBOX",limit:2}));assert.equal(m.closed,1);
  }
});
test("body uses exact identity and PEEK, attachments content never returned",async()=>{
  const m=mock();const r=await m.reader.read({folder:"Sent Messages",uid_validity:23,uid:9});
  assert.equal(r.body,"body");assert.equal(r.has_attachments,true);assert(!("attachments" in r));
  assert(m.commands.at(-1).includes("BODY.PEEK[]"));assert.equal(m.closed,1);
  const huge=mock({fetchSize:501});await assert.rejects(huge.reader.read({folder:"INBOX",uid_validity:23,uid:9}));
  assert(!huge.commands.some(x=>x.includes("PEEK")));
});
test("new assistant tools carry read-only annotations",()=>{
  const archive=ASSISTANT_ADMIN_TOOLS.filter(x=>x.name.startsWith("mail_archive_"));
  assert.equal(archive.length,3);for(const t of archive)assert.equal(t.annotations.readOnlyHint,true);
});
test("gateway rejects non-assistant, lack of read scope and invalid folder identity without reaching bridge",async()=>{
  globalThis.Deno={env:{get:()=>""}};
  const ctx={role:"ASSISTANT",identity_id:"AI-ASSISTANT",server_slug:"rona-mcp-assistant",scope:"mcp:read"};
  const runtime=createAssistantAdminRuntime({sql:{unsafe:async()=>{throw Error("unexpected bridge access")}},
    scopeHas:(scope,required)=>scope===required,requestIds:()=>({correlationId:"test"}),rateAllowed:async()=>true,
    recordMcpEvent:async()=>{},rpcToolResponse:(id,r)=>r});
  const msg={id:1,params:{name:"mail_archive_read",arguments:{folder:"INBOX",uid:1,uid_validity:1}}};
  assert.equal(await runtime({...ctx,role:"FINANCE"},null,msg),null);
  assert.equal((await runtime({...ctx,scope:""},null,msg)).code,"TOOL_SCOPE_REQUIRED");
  assert.equal((await runtime(ctx,null,{...msg,params:{...msg.params,arguments:{folder:"INBOX",uid:1}}})).code,"INVALID_ARGUMENTS");
  assert.equal((await runtime(ctx,null,{...msg,params:{...msg.params,arguments:{folder:"INBOX",uid:1,uid_validity:1,mailbox:"other@example.test"}}})).code,"INVALID_ARGUMENTS");
});
