#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { root, runtime, stateFile, checkpointFile, isolatedEnv, availablePort } = require('./environment');
const lifecycle = require('./lifecycle');
async function doctor(repair = false) {
  const checks = {};
  for (const [name, command, args] of [['node','node',['--version']],['npm','npm',['--version']],['agent-browser','agent-browser',['--version']],['mongod',isolatedEnv().MONGOMS_SYSTEM_BINARY,['--version']]]) {
    const result = spawnSync(command,args,{encoding:'utf8'}); checks[name] = { available: result.status === 0, version:(result.stdout||'').trim().split('\n')[0] };
  }
  checks.dependencies = fs.existsSync(path.join(root,'node_modules/express/package.json'));
  checks.checkpoint = !fs.existsSync(checkpointFile) || (()=>{try{JSON.parse(fs.readFileSync(checkpointFile));return true}catch{return false}})();
  checks.runtime = await lifecycle.status();
  if (repair && !checks.runtime) await lifecycle.start();
  console.log(JSON.stringify(checks,null,2));
  if (!checks.dependencies || Object.values(checks).some(v => v && v.available === false) || !checks.checkpoint) process.exitCode=1;
}
async function main() {
  const command=process.argv[2]||'status';
  if (command==='start') await lifecycle.start();
  else if(command==='stop') await lifecycle.stop();
  else if(command==='restart'){await lifecycle.stop();await lifecycle.start()}
  else if(command==='status') await lifecycle.status();
  else if(command==='health') { if(!await lifecycle.status()) throw new Error('No healthy harness session.'); }
  else if(command==='doctor') await doctor(false);
  else if(command==='repair') await doctor(true);
  else if(command==='checkpoint') lifecycle.checkpoint(process.argv.slice(3).join(' ')||undefined);
  else if(command==='resume') lifecycle.resume();
  else if(command==='test-conflict') {
    if (await lifecycle.status()) await lifecycle.stop();
    const port=await availablePort(); const net=require('node:net'); const server=net.createServer().listen(port,'127.0.0.1');
    await new Promise(resolve=>server.once('listening',resolve));
    const saved=process.env.HARNESS_PORT; process.env.HARNESS_PORT=String(port);
    try { await lifecycle.start(); }
    finally {
      await new Promise(resolve=>server.close(resolve));
      if(saved)process.env.HARNESS_PORT=saved; else delete process.env.HARNESS_PORT;
    }
    const state=JSON.parse(require('node:fs').readFileSync(require('./environment').stateFile));
    if(state.appPort===port) throw new Error('Conflict test expected a newly allocated application port.');
    console.log('Recovered from occupied port ' + port + ' at ' + state.origin + '.');
  } else throw new Error('Commands: start stop restart status health doctor repair checkpoint resume test-conflict');
}
main().catch(error=>{console.error(error.message);process.exitCode=1});
