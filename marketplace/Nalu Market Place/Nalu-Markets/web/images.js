const NaluImages=(()=>{
 const DB_NAME='nalu-profile-assets',DB_VERSION=1,STORE='images';
 let databasePromise;
 function database(){
  if(!databasePromise)databasePromise=new Promise((resolve,reject)=>{
   if(!globalThis.indexedDB)return reject(Error('IndexedDB is unavailable in this browser'));
   let request=indexedDB.open(DB_NAME,DB_VERSION);
   request.onupgradeneeded=()=>request.result.createObjectStore(STORE);
   request.onsuccess=()=>resolve(request.result);
   request.onerror=()=>reject(request.error||Error('Could not open local image storage'));
  });
  return databasePromise;
 }
 function run(mode,work){
  return database().then(db=>new Promise((resolve,reject)=>{let tx=db.transaction(STORE,mode),request=work(tx.objectStore(STORE));request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||Error('Local image storage failed'));tx.onerror=()=>reject(tx.error||Error('Local image transaction failed'));}));
 }
 async function put(key,blob){await run('readwrite',store=>store.put({blob,type:blob.type,size:blob.size,updatedAt:Date.now()},key));return key}
 async function get(key){let record=await run('readonly',store=>store.get(key));if(!record?.blob)throw Error('Saved image is unavailable or corrupted');return record.blob}
 async function remove(key){if(key)await run('readwrite',store=>store.delete(key))}
 async function clear(){await run('readwrite',store=>store.clear())}
 async function usage(){let db=await database();return new Promise((resolve,reject)=>{let total=0,count=0,request=db.transaction(STORE,'readonly').objectStore(STORE).openCursor();request.onsuccess=e=>{let cursor=e.target.result;if(cursor){count++;total+=cursor.value?.size||0;cursor.continue()}else resolve({bytes:total,count})};request.onerror=()=>reject(request.error)})}
 async function list(){let db=await database();return new Promise((resolve,reject)=>{let items=[],request=db.transaction(STORE,'readonly').objectStore(STORE).openCursor();request.onsuccess=e=>{let cursor=e.target.result;if(cursor){items.push({key:cursor.key,...cursor.value});cursor.continue()}else resolve(items.sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0)))};request.onerror=()=>reject(request.error)})}
 function blobUrl(blob){return URL.createObjectURL(blob)}
 function key(kind){return 'profile-'+kind}
 return {put,get,remove,clear,usage,list,blobUrl,key};
})();
