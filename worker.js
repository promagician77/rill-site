importScripts("lib/ort.wasm.min.js")
ort.env.wasm.numThreads=1
ort.env.wasm.proxy=false
ort.env.wasm.wasmPaths=new URL('lib/',self.location.href).href
let session
onmessage=async({data})=>{
 try{
  if(!session)session=await ort.InferenceSession.create('files/rill.onnx',{executionProviders:['wasm']})
  let t=performance.now()
  const r=await session.run({gray:new ort.Tensor('float32',data,[1,1,320,320])})
  const scores=r.score.data
  postMessage({scores,elapsed:Math.round(performance.now()-t)},[scores.buffer])
 }catch(e){postMessage({error:String(e.message||e)})}
}
