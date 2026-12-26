// Synthetic, labelled regression cases, not a real-world quality benchmark.
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getDb, insertMemory, closeDb } from '../dist/db.js';
import { embed } from '../dist/embeddings.js';
import { recallMemories } from '../dist/recall.js';

const cases = [
  ['JWT certificate rotation needs cached RS256 keys','RS256','certificate rotation','cached signing keys','JWT key refresh'],
  ['SQLite WAL allows concurrent readers during transactions','SQLite WAL','concurrent readers','database transaction reads','WAL journal'],
  ['Redis socket timeout causes stale session expiration','Redis socket','session expiration','stale session timeout','Redis connection timeout'],
  ['Normalize Windows backslashes before Docker path mount','backslashes','Docker path mount','Windows path normalization','container mount paths'],
  ['Use prepared parameterized statements to prevent SQL injection','parameterized','SQL injection','prepared statements','prevent unsafe SQL'],
  ['Drain rate limiter connection pool on SIGTERM','SIGTERM','rate limiter pool','drain connections','shutdown rate limiter'],
  ['Apply Zod schema validation to incoming MCP tool payloads','Zod','MCP payloads','tool input validation','incoming tool schema'],
  ['Use ETag conditional requests to avoid duplicate downloads','ETag','conditional requests','duplicate downloads','HTTP cache validation'],
  ['Handle Unicode grapheme clusters when truncating titles','grapheme','Unicode titles','truncate clusters','character truncation'],
  ['Use exponential backoff with jitter for HTTP retry storms','jitter','retry storms','exponential backoff','HTTP retry delay'],
  ['Persist idempotency keys to prevent duplicate payment capture','idempotency keys','payment capture','duplicate payment','persist payment keys'],
  ['Enforce CSP nonces on inline browser scripts','CSP','inline scripts','browser script nonce','content security nonce'],
  ['Correct timezone conversion using IANA zone identifiers','IANA','timezone conversion','zone identifiers','convert local time'],
  ['Use monotonic clock for measuring elapsed durations','monotonic','elapsed durations','measure clock time','duration measurement'],
  ['Rebuild inverted index after schema migration','inverted index','schema migration','rebuild search index','index migration'],
  ['Avoid N plus one queries by eager loading relation rows','eager loading','relation rows','N plus one','query relation batching'],
  ['Use multipart upload checksum for large object storage','multipart','upload checksum','large object upload','storage integrity'],
  ['Bound worker queue length to enforce backpressure','backpressure','worker queue','bounded queue','queue overflow'],
  ['Handle WebSocket reconnect with heartbeat ping frames','WebSocket','heartbeat ping','reconnect frames','socket heartbeat'],
  ['Use compare and swap to resolve optimistic revision conflicts','compare and swap','optimistic revision','revision conflict','concurrent versions'],
  ['Validate MIME type and magic bytes before accepting uploads','magic bytes','MIME type','validate uploads','upload file signature'],
  ['Use cursor pagination with deterministic ordering for feed','cursor pagination','feed ordering','deterministic pagination','feed cursor'],
  ['Fix stale DNS resolution by refreshing resolver cache','DNS','resolver cache','stale resolution','DNS refresh'],
  ['Isolate tenant records by composite tenant identifier','tenant identifier','tenant records','tenant isolation','composite tenant key'],
  ['Use atomic rename for crash safe configuration writes','atomic rename','configuration writes','crash safe config','atomic file replacement'],
  ['Run accessibility focus trap inside modal dialogs','focus trap','modal dialogs','keyboard focus','modal accessibility'],
];
const dir = mkdtempSync(path.join(os.tmpdir(),'brain-hybrid-eval-'));
try {
  const db = getDb(path.join(dir,'brain.db'));
  const labels = [];
  for (const [summary, ...queries] of cases) {
    const id=insertMemory(db,{category:'fix',content:summary,summary,status:'active',source:'manual',importance:1,confidence:1,token_count:20},embed(summary));
    for (const query of queries) labels.push({query,id});
  }
  const results={};
  for (const mode of ['vector','hybrid']) {
    let rr=0, top1=0, hit5=0;
    for (const {query,id} of labels) {
      const {memories}=await recallMemories(db,{query,mode,max_items:5});
      const rank=memories.findIndex(m=>m.id===id)+1;
      if(rank){rr+=1/rank;hit5++;}
      if(rank===1)top1++;
    }
    results[mode]={queries:labels.length,precisionAt1:top1/labels.length,recallAt5:hit5/labels.length,mrr:rr/labels.length};
  }
  console.log(JSON.stringify(results,null,2));
  if(results.hybrid.mrr + 0.01 < results.vector.mrr) throw new Error('Hybrid synthetic MRR regressed versus vector-only');
} finally {closeDb();rmSync(dir,{recursive:true,force:true});}
