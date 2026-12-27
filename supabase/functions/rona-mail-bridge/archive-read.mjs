// Explicit, read-only access to the already bound office mailbox.
// Never sync into the inbox register or issue a modifying IMAP command.
const validInt = (n) => Number.isSafeInteger(n) && n > 0 && n <= 0xffffffff;
const validFolder = (name) => typeof name === "string" && name.length > 0 &&
  name.length <= 1024 && !/[\x00-\x1f\x7f]/.test(name);
const selectable = (box) => validFolder(box.name) &&
  !box.flags.some((f) => /^(\\Noselect|\\NonExistent)$/i.test(f));
const quote = (s) => '"' + s.replaceAll("\\", "\\\\").replaceAll('"', '\\"') + '"';
const ok = (lines, tag) => lines.some((line) => line.startsWith(tag + " OK"));
const checked = (result, tag) => {
  if (!ok(result.lines, tag)) throw new Error("IMAP archive fetch failed");
  return result;
};
function exactFetch(result, uid, tag) {
  checked(result, tag);
  const responses = result.lines.filter((s) => /^\* \d+ FETCH \(/i.test(s));
  if (responses.length !== 1 || Number(responses[0].match(/\bUID\s+(\d+)/i)?.[1]) !== uid)
    throw new Error("IMAP archive UID mismatch or message disappeared");
  return result;
}
const utf8 = new TextDecoder();
const cap = (text, max) => String(text ?? "").slice(0, max);

export function createArchiveReader(deps) {
  const { mailbox, login, listMailboxes, writeLine, readUntilTag, readFetch, parseHeaders, emails,
    fromName, parseMessage, maxFetchBytes } = deps;
  async function session(fn) {
    const conn = await login();
    // Bound a stalled server response without touching the mailbox.
    const timeout = setTimeout(() => { try { conn.close(); } catch {} }, 20000);
    try { return await fn(conn); }
    finally { clearTimeout(timeout); try { conn.close(); } catch {} }
  }
  async function folders(conn) {
    return (await listMailboxes(conn)).filter(selectable);
  }
  async function examine(conn, name, expected) {
    if (!validFolder(name)) throw new Error("Invalid folder");
    const box = (await folders(conn)).find((b) => b.name === name);
    if (!box) throw new Error("Folder unavailable");
    await writeLine(conn, "ar001 EXAMINE " + quote(box.name));
    const lines = await readUntilTag(conn, "ar001");
    if (!ok(lines,"ar001") || !lines.some((s) => /\[READ-ONLY\]/i.test(s)))
      throw new Error("IMAP folder not confirmed read-only");
    const validity = Number(lines.join("\n").match(/UIDVALIDITY\s+(\d+)/i)?.[1]);
    if (!validInt(validity) || (expected !== undefined && expected !== validity))
      throw new Error("IMAP archive UIDVALIDITY changed");
    return {folder:box.name, decoded_name:box.decodedName, uid_validity:validity,
      exists:Number(lines.join("\n").match(/\*\s+(\d+)\s+EXISTS/i)?.[1] ?? 0)};
  }
  async function list() {
    return session(async (conn) => ({mailbox, folders:await folders(conn), read_only:true}));
  }
  async function page(args) {
    const {folder, before_uid, uid_validity, limit=15} = args;
    if (!validFolder(folder) || !Number.isInteger(limit) || limit < 1 || limit > 25 ||
        (before_uid !== undefined && (!validInt(before_uid) || !validInt(uid_validity))) ||
        (uid_validity !== undefined && !validInt(uid_validity))) throw new Error("Invalid archive page");
    return session(async (conn) => {
      const identity = await examine(conn, folder, uid_validity);
      if (before_uid === 1) return {mailbox,...identity,messages:[],next_before_uid:null,read_only:true};
      const search = before_uid === undefined ? "ALL" : "UID 1:" + (before_uid - 1);
      await writeLine(conn, "ar002 UID SEARCH " + search);
      const lines = await readUntilTag(conn, "ar002");
      if (!ok(lines,"ar002")) throw new Error("IMAP archive search failed");
      const searchLine = lines.find((s) => /^\* SEARCH(?: |$)/i.test(s));
      if (searchLine === undefined) throw new Error("IMAP archive search response missing");
      const uids = [...new Set(searchLine.slice(8).trim().split(/\s+/).filter(Boolean).map(Number))]
        .filter((u) => validInt(u) && (before_uid === undefined || u < before_uid)).sort((a,b) => b-a);
      const pageUids = uids.slice(0,limit);
      const messages = [];
      for (let i=0; i<pageUids.length; i++) {
        const uid=pageUids[i], tag="ar"+(10+i);
        await writeLine(conn, tag+" UID FETCH "+uid+" (UID RFC822.SIZE INTERNALDATE BODY.PEEK[HEADER.FIELDS (MESSAGE-ID DATE FROM TO CC SUBJECT REPLY-TO)])");
        const response=exactFetch(await readFetch(conn,tag),uid,tag);
        if (response.literals.length !== 1) throw new Error("IMAP archive header missing");
        const h=parseHeaders(utf8.decode(response.literals[0]));
        const from=emails(h.from??"")[0]??null;
        messages.push({folder,uid_validity:identity.uid_validity,imap_uid:uid,
          rfc_message_id:cap(h["message-id"],998).replace(/^<|>$/g,"")||null,
          direction:from===mailbox.toLowerCase()?"OUTBOUND":"INBOUND",
          from_addr:from,from_name:cap(fromName(h.from??""),300)||null,
          to_addrs:emails(h.to??"").slice(0,100),cc_addrs:emails(h.cc??"").slice(0,100),
          reply_to:emails(h["reply-to"]??"")[0]??null,subject:cap(h.subject,1000)||null,
          date:cap(h.date,100)||null,
          source_size:Number(response.lines.join(" ").match(/RFC822\.SIZE\s+(\d+)/i)?.[1]??0)});
      }
      return {mailbox,...identity,messages,next_before_uid:uids.length>limit?pageUids.at(-1):null,
        read_only:true,untrusted_external_content:true};
    });
  }
  async function read(args) {
    const {folder,uid_validity,uid}=args;
    if (!validFolder(folder)||!validInt(uid_validity)||!validInt(uid)) throw new Error("Invalid archive identity");
    return session(async (conn) => {
      const identity=await examine(conn,folder,uid_validity);
      await writeLine(conn,"ar002 UID FETCH "+uid+" (UID RFC822.SIZE)");
      const meta=exactFetch(await readFetch(conn,"ar002"),uid,"ar002");
      const size=Number(meta.lines.join(" ").match(/RFC822\.SIZE\s+(\d+)/i)?.[1]);
      if (!Number.isSafeInteger(size)||size<=0||size>maxFetchBytes) throw new Error("IMAP archive message size exceeds limit or missing");
      await writeLine(conn,"ar003 UID FETCH "+uid+" (UID RFC822.SIZE BODY.PEEK[])");
      const response=exactFetch(await readFetch(conn,"ar003"),uid,"ar003");
      const raw=response.literals[0];
      if (response.literals.length!==1||!raw||raw.byteLength>maxFetchBytes) throw new Error("IMAP archive body missing or too large");
      const mail=await parseMessage(raw);
      const text=typeof mail.text==="string"?mail.text:null;
      const body=text??(typeof mail.html==="string"?mail.html:"");
      return {mailbox,...identity,imap_uid:uid,subject:cap(mail.subject,1000),rfc_message_id:cap(mail.messageId,998).replace(/^<|>$/g,"")||null,
        body:cap(body,120000),body_format:text!==null?"text":"html",body_truncated:body.length>120000,
        has_attachments:Boolean(mail.attachments?.length),read_only:true,untrusted_external_content:true};
    });
  }
  return {list,page,read};
}
