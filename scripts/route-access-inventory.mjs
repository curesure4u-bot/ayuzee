import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import ts from 'typescript';
const source=await readFile(new URL('../src/routes/AppRoutes.tsx',import.meta.url),'utf8');
const file=ts.createSourceFile('AppRoutes.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),paths=new Set();
function visit(node,parent=''){
  if(ts.isJsxElement(node)||ts.isJsxSelfClosingElement(node)){
    const opening=ts.isJsxElement(node)?node.openingElement:node;
    if(opening.tagName.getText(file)==='Route'){
      const attr=opening.attributes.properties.find(a=>ts.isJsxAttribute(a)&&a.name.getText(file)==='path');
      const path=attr?.initializer&&ts.isStringLiteral(attr.initializer)?attr.initializer.text:'';
      const full=path.startsWith('/')?path:parent+'/'+path;
      const normalized=full.replace(/\/{2,}/g,'/').replace(/\/$/,'')||'/';
      if(attr||opening.attributes.properties.some(a=>ts.isJsxAttribute(a)&&a.name.getText(file)==='index'))paths.add(normalized);
      if(ts.isJsxElement(node))for(const child of node.children)visit(child,normalized);
      return;
    }
  }
  ts.forEachChild(node,child=>visit(child,parent));
}
visit(file);
const output=JSON.stringify({source:'src/routes/AppRoutes.tsx',sha256:createHash('sha256').update(source).digest('hex'),count:paths.size,paths:[...paths].sort()},null,2)+'\n';
const target=new URL('../src/features/access/routeInventory.json',import.meta.url);
if(process.argv.includes('--check')){if(await readFile(target,'utf8')!==output)throw Error('Route inventory is stale; regenerate before accepting route coverage');console.log(`Verified ${paths.size} registered route patterns.`);}else{await writeFile(target,output);console.log(`Inventoried ${paths.size} registered route patterns.`);}
