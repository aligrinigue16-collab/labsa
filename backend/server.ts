import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'

const env=process.env, base=env.SUPABASE_URL, key=env.SUPABASE_SERVICE_ROLE_KEY
const pub=env.SUPABASE_PUBLISHABLE_KEY, cap=Number(env.MAX_AI_ATTEMPTS)
const configured=!!(base && key && pub)
const enabled=configured && !!env.OPENAI_API_KEY && Number.isSafeInteger(cap) && cap>0 && cap<=100000
const origin=env.STUDIO_ORIGIN || 'https://lebsa-studio-tn.aligrinigue16.chatgpt.site'
const service={apikey:key!,Authorization:'Bearer '+key}
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
async function call(url:string,options:RequestInit,timeout=12000){
 const response=await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(timeout)})
 if(!response.ok) throw Error('upstream')
 return response
}
export const server=createServer(async(req,res)=>{
 const send=(status:number,data:object)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))}
 res.setHeader('Cache-Control','no-store')
 if(req.headers.origin && req.headers.origin!==origin) return send(403,{error:'origin'})
 res.setHeader('Access-Control-Allow-Origin',origin)
 res.setHeader('Access-Control-Allow-Headers','authorization,content-type')
 res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS')
 if(req.method==='OPTIONS'){res.writeHead(204);res.end();return}
 const path=req.url || ''
 if(path==='/health') return send(200,{ok:true,enabled})
 if(path==='/config') return send(200,configured?{base,pub,enabled}:{enabled:false})
 if(!configured || (path==='/generate'&&!enabled))return send(503,{error:'paused'})
 try{
  const token=req.headers.authorization
  if(!token?.startsWith('Bearer '))return send(401,{error:'login'})
  const auth=await fetch(base+'/auth/v1/user',{headers:{apikey:pub!,Authorization:token},signal:AbortSignal.timeout(10000)})
  if(!auth.ok)return send(401,{error:'login'})
  const user=await auth.json()
  if(!uuid.test(user.id)||!user.email_confirmed_at||user.is_anonymous)return send(403,{error:'verify'})
  const uid=user.id,job=randomUUID()
  async function rpc(action:string){
   return (await call(base+'/rest/v1/rpc/lebsa_job',{method:'POST',headers:{...service,'Content-Type':'application/json'},
   body:JSON.stringify({uid,job,action,ceiling:enabled?cap:0})})).json()
  }
  const storage=base+'/storage/v1/object/lebsa-art/'+uid+'/'
  if(path==='/me')return send(200,await rpc('read'))
  if(path.startsWith('/image/')){
   const id=path.slice(7)
   if(!uuid.test(id)||!(await rpc('read')).images.includes(id))return send(404,{error:'missing'})
   const file=await call(storage+id+'.png',{headers:service})
   res.writeHead(200,{'Content-Type':'image/png'});res.end(Buffer.from(await file.arrayBuffer()));return
  }
  if(path!=='/generate'||req.method!=='POST')return send(404,{error:'missing'})
  let raw=''
  req.setEncoding('utf8')
  for await(const chunk of req){raw+=chunk;if(raw.length>4096)return send(413,{error:'size'})}
  let input
  try{input=JSON.parse(raw)}catch{return send(400,{error:'invalid'})}
  if(typeof input?.prompt!=='string'||!input.prompt.trim()||input.prompt.length>1200)return send(400,{error:'invalid'})
  const reservation=await rpc('reserve')
  if(reservation.error)return send(429,reservation)
  try{
   const response=await call('https://api.openai.com/v1/images/generations',{
    method:'POST',headers:{Authorization:'Bearer '+env.OPENAI_API_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({model:'gpt-image-2.6-flare',quality:'low',n:1,size:'1024x1024',output_format:'png',prompt:input.prompt})
   },150000)
   const png=Buffer.from((await response.json()).data[0].b64_json,'base64')
   if(png.length>8388608||png.length<24||png.readUInt32BE(0)!==0x89504e47)throw Error('image')
   await call(storage+job+'.png',{method:'POST',headers:{...service,'Content-Type':'image/png'},body:png},30000)
   const state=await rpc('done')
   send(200,{...state,id:job})
  }catch{
   await rpc('failed')
   send(502,{error:'generation'})
  }
 }catch{send(503,{error:'service'})}
})
if(import.meta.main)server.listen(Number(env.PORT||3000),'0.0.0.0')
