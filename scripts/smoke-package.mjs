// Exercise the actual npm tarball, rather than only the source build.
import { mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root=process.cwd(), temp=mkdtempSync(path.join(root,'.package-smoke-'));
try {
  const pkg=JSON.parse(readFileSync(path.join(root,'package.json'),'utf8'));
  const npm=process.env.npm_execpath;
  if(!npm)throw new Error('Run using npm run smoke:package');
  const output=execFileSync(process.execPath,[npm,'pack','--json','--pack-destination',temp],{cwd:root,encoding:'utf8'});
  const packed=JSON.parse(output)[0], archive=path.join(temp,packed.filename);
  execFileSync('tar',['-xzf',archive,'-C',temp]);
  const entries=new Set(packed.files.map(f=>f.path));
  for(const expected of ['dist/cli.js','dist/studio/server.js','dist/studio/ui.js','dist/core/agent-config.js','dist/mcp-server.js','README.md'])assert.ok(entries.has(expected),expected+' missing');
  const cli=path.join(temp,'package','dist','cli.js');
  const version=execFileSync(process.execPath,[cli,'--version'],{encoding:'utf8'}).trim();
  assert.equal(version,pkg.version);
  const help=execFileSync(process.execPath,[cli,'--help'],{encoding:'utf8'});
  for(const command of ['studio','agent-config','agent-check','checkpoint','resume','audit'])assert.match(help,new RegExp('\\b'+command+'\\b'));
  console.log('Packaged CLI '+version+' passed smoke test ('+packed.files.length+' files)');
}finally{rmSync(temp,{recursive:true,force:true});}
