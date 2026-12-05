import { request as httpsRequest } from 'node:https';

/** Explicit HTTPS deadline: native fetch has an additional response-header timeout on slow PUTs. */
export function putDirectR2(url, {headers,body,signal}, request = httpsRequest) {
  return new Promise((resolve,reject)=>{
    const req=request(url,{method:'PUT',headers:{...headers,'Content-Length':body.length},signal},res=>{
      res.on('error',reject);res.on('end',()=>resolve({status:res.statusCode,ok:res.statusCode>=200&&res.statusCode<300}));res.resume();
    });
    req.on('error',reject);req.end(body);
  });
}

export async function uploadFileBundle(bundle, {sourceKey, json, put = putDirectR2, config}) {
  if(sourceKey.length>200||/[\x00-\x1f\x7f]/.test(sourceKey)||!sourceKey.trim())throw Error('Invalid stable source ID');
  config ??= await json('config');
  if (bundle.manifest.files.some(f=>f.kind==='git') && config.gitBundleAttachments!==true) throw Object.assign(Error('Server does not support native Git bundles'),{code:'server_git_bundles_unsupported'});
  if(!config.enabled||!config.creationBundleVersions?.includes(2))throw Error('Server does not support multi-file creation bundles yet');
  if(config.portableCreationManifest!==true)throw Error('Server does not support portable creation manifests yet');
  if(!Number.isSafeInteger(config.multiFileLimits?.maxBytes??config.maxBytes)||bundle.manifest.files.reduce((n,f)=>n+f.bytes,0)>(config.multiFileLimits?.maxBytes??config.maxBytes))throw Error('Bundle exceeds server upload limit');
  if(bundle.manifest.streams.some(s=>bundle.manifest.files.filter(f=>f.kind==='session'&&f.streamId===s.id).length>1)&&config.chunkedCreationStreams!==true)throw Error('Server does not support chunked creation streams yet');
  if(bundle.manifest.files.some(f=>f.bytes>(config.multiFileLimits?.maxFileBytes??config.maxBytes)))throw Error('File exceeds server limit; rebuild the bundle to create smaller parts');
  const recordLimit=config.creationLimits?.maxRecordBytes ?? 1024*1024;
  if(!Number.isSafeInteger(recordLimit)||recordLimit<1)throw Error('Invalid server record limit');
  for(const f of bundle.manifest.files.filter(f=>f.kind==='session')) {
    if(bundle.blobs.get(f.id).toString('utf8').split('\n').some(line=>Buffer.byteLength(line)>recordLimit))throw Error('Log record exceeds server limit; update the server before uploading');
  }
  const renew=()=>json('bundle-uploads','POST',{sourceKey,manifest:bundle.manifest});
  let intent=await renew();
  const assetID=intent.asset.id;
  if(intent.asset.state==='ready')return intent.asset;
  if(!Array.isArray(intent.files)||intent.files.length!==bundle.manifest.files.length||new Set(intent.files.map(f=>f.id)).size!==intent.files.length||intent.files.some(f=>!bundle.manifest.files.some(item=>item.id===f.id)))throw Error('Invalid server bundle file list');
  const selected=intent.files.map(f=>f.id);
  let next=0,failure,renewal;
  const fresh=async()=>{
    if(intent.expiresAt && Date.parse(intent.expiresAt)-Date.now()<60000) {
      renewal??=renew().then(value=>{if(value.asset.id!==assetID)throw Error('Renewed bundle identity changed');intent=value;}).finally(()=>{renewal=undefined;});
      await renewal;
    }
  };
  const worker=async()=>{
    while(!failure) {
      const at=next++;if(at>=selected.length)return;
      try {
        await fresh();
        const f=intent.files.find(f=>f.id===selected[at]);if(!f)throw Error('Missing renewed file');
        if(f.state==='ready')continue;
        const bytes=bundle.blobs.get(f.id);if(!bytes)throw Error('Unknown server file ID');
        const url=new URL(f.uploadUrl);
        if(url.username||url.password||url.protocol!=='https:'||!url.hostname.endsWith('.r2.cloudflarestorage.com'))throw Error('Invalid private upload URL');
        let response;
        try {response=await put(url,{headers:f.headers,body:bytes,signal:AbortSignal.timeout(600000)});}
        catch(error){throw Error(`Direct R2 upload interrupted for ${f.id} (${error.name}); retry the identical upload-bundle command to retain verified parts`,{cause:error});}
        if(!response.ok)throw Error(`File upload failed (${response.status}); retry the identical upload-bundle command`);
        await fresh(); // A slow PUT may outlive the original completion window.
        await json(`bundle-uploads/${encodeURIComponent(intent.asset.id)}/files/${encodeURIComponent(f.id)}/complete`,'POST');
      }catch(error){failure??=error;}
    }
  };
  // Settle active parts before reporting a failure; completed parts remain resumable.
  await Promise.all(Array.from({length:Math.min(3,selected.length)},()=>worker()));
  if(failure)throw failure;
  let previous=-1;
  for(;;) {
    await fresh();
    const result=await json(`bundle-uploads/${encodeURIComponent(intent.asset.id)}/complete`,'POST');
    if(result.state==='ready')return result;
    const progress=result.finalization?.completedFiles;
    if(!Number.isSafeInteger(progress)||progress<=previous)throw Error('Finalization did not advance; retry the identical upload-bundle command');
    previous=progress;
  }
}
