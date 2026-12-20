import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
import ts from '../frontend/node_modules/typescript/lib/typescript.js'

const root = fileURLToPath(new URL('../',import.meta.url))
const read = name => readFileSync(root+name,'utf8')
const assets={}
for (const name of ['index.html',...readdirSync(root+'frontend/dist/assets').map(f=>'assets/'+f)]) {
  const type = {html:'text/html',js:'text/javascript',css:'text/css'}[name.split('.').at(-1)]
  if (!type) throw Error('Unexpected file '+name)
  const content=read('frontend/dist/'+name)
  if (type==='text/javascript' && /https?:\/\/[^"' ]+\.execute-api\.|localhost:8787/.test(content))
    throw Error('Rebuild with VITE_API_BASE_URL empty')
  assets['/'+name]=[type,gzipSync(content,{level:9}).toString('base64')]
}
// CloudFormation inline Node handlers use index.js. Keep local modules isolated.
const code = ['"use strict";','const modules = Object.create(null);',
  'const load = id => Object.hasOwn(modules,id) ? modules[id] : require(id);',
  'modules["./assets"]='+JSON.stringify(assets)+';']
for (const file of ['auth','data','aws-store','api']) {
  const result=ts.transpileModule(read('backend/'+file+'.mjs'),{
    fileName:file+'.ts',compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  })
  code.push('(function(exports, require){',result.outputText,'})(modules["./'+file+'.mjs"]={},load);')
}
code.push('(function(exports, require){',read('aws/entry.js'),'})(exports,load);')
const stack=JSON.parse(read('aws/stack.json'))
stack.Resources.App.Properties.Code={ZipFile:code.join('\n')}
const output=JSON.stringify(stack,null,2)+'\n'
if(Buffer.byteLength(output)>1024*1024) throw Error('CloudFormation template too large')
writeFileSync(root+'AfterFest-AWS.json',output)
console.log('Built AfterFest-AWS.json',Buffer.byteLength(output),'bytes')
