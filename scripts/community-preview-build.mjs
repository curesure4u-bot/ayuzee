// Build/serve the real community UI against the labelled fictional adapter.
// No hosted environment is read and no browser automation is used here.
import { build } from 'vite';
import react from '@vitejs/plugin-react-swc';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve, extname } from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const output='/Users/sai/Codex/Ayuzee-Project-Handover/work/r1-r3-local-2026-11-05/community-dist';
await build({configFile:false,root:root+'tests/browser/community',publicDir:false,plugins:[react()],resolve:{alias:{'@':root+'src'}},build:{outDir:output,emptyOutDir:true}});
const metrics=`const metrics={lcpMs:null,fcpMs:null};new PerformanceObserver(list=>{const entry=list.getEntries().at(-1);if(entry)metrics.lcpMs=Math.round(entry.startTime);}).observe({type:'largest-contentful-paint',buffered:true});new PerformanceObserver(list=>{for(const entry of list.getEntries())if(entry.name==='first-contentful-paint')metrics.fcpMs=Math.round(entry.startTime);}).observe({type:'paint',buffered:true});addEventListener('load',()=>{const el=document.createElement('output');el.setAttribute('aria-label','Local loading measurements');el.style.cssText='display:block;font-size:12px;padding:8px;background:white;color:black';document.body.append(el);setInterval(()=>{el.textContent=JSON.stringify({...metrics,viewportWidth:innerWidth,viewportHeight:innerHeight,resourceCount:performance.getEntriesByType('resource').length,environment:'Local production bundle; unthrottled desktop engine; current viewport shown; not hosted/mobile-network acceptance'});},250);});`;
const server=createServer(async(req,res)=>{try{const url=new URL(req.url,'http://127.0.0.1:4186');if(url.pathname==='/__local-metrics.js'){res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-store'});res.end(metrics);return;}const requested=decodeURIComponent(url.pathname);if(requested.includes('..')||requested.includes('\\')){res.writeHead(400);res.end();return;}const file=extname(requested)?resolve(output,'.'+requested):resolve(output,'index.html');if(!file.startsWith(output+'/')){res.writeHead(404);res.end();return;}let bytes=await readFile(file);const mime={'.js':'application/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml'}[extname(file)]??'application/octet-stream';if(extname(file)==='.html')bytes=Buffer.from(bytes.toString().replace('<head>','<head><script src="/__local-metrics.js"></script>'));res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store'});res.end(bytes);}catch{res.writeHead(404);res.end();}});
server.listen(4186,'127.0.0.1',()=>console.log('Production-bundle local community review: http://127.0.0.1:4186/feed'));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>process.exit(0)));
