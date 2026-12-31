import assert from 'node:assert/strict'
import {once} from 'node:events'
const http=fetch
Object.assign(process.env,{SUPABASE_URL:'https://example.invalid',SUPABASE_SERVICE_ROLE_KEY:'test',SUPABASE_PUBLISHABLE_KEY:'public',OPENAI_API_KEY:'mock',MAX_AI_ATTEMPTS:'0'})
let log=[],fail=false,limit=false
global.fetch=async(url,init)=>{
 if(url.endsWith('/user'))return Response.json({id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',email_confirmed_at:'yes'})
 if(url.endsWith('/lebsa_job')){
 const {action}=JSON.parse(init.body);log.push(action)
 return Response.json(limit?{error:'limit'}:{credits:2,images:[]})}
 if(url.includes('api.openai.com')){
 log.push('openai')
 if(fail)throw Error()
 return Response.json({data:[{b64_json:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwC'}]})}
 if(url.includes('/storage/')){log.push('storage');return Response.json({})}
 throw Error()
}
for(const cap of [0,4]){
 process.env.MAX_AI_ATTEMPTS=String(cap)
 const {server}=await import('./server.ts?'+cap)
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const send=async(prompt,headers={Authorization:'Bearer mock'})=>(await http('http://127.0.0.1:'+server.address().port+'/generate',{method:'POST',headers,body:JSON.stringify({prompt})})).status
 try{
 if(!cap){assert.equal(await send('test'),503);assert.deepEqual(log,[]);continue}
 assert.equal(await send('test',{}),401)
 assert.equal(await send(''),400)
 assert.equal(await send('test'),200)
 assert.deepEqual(log,['reserve','openai','storage','done'])
 log=[];fail=true
 assert.equal(await send('test'),502)
 assert.deepEqual(log,['reserve','openai','failed'])
 log=[];limit=true
 assert.equal(await send('test'),429)
 assert.deepEqual(log,['reserve'])
 }finally{server.close()}
}
console.log('6 backend checks passed with mocked upstream services')
