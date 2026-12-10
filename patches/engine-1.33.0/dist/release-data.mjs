import {MODEL_VERSION} from './parameters.mjs';
export function releaseDataURL(filename,moduleURL=import.meta.url){
 if(!/^[a-zA-Z0-9_-]+\.json$/.test(filename))throw Error('Expected a data JSON basename.');
 const url=new URL('data/'+filename,moduleURL);
 url.searchParams.set('v',new URL(moduleURL).searchParams.get('v')??MODEL_VERSION);
 return url;
}
