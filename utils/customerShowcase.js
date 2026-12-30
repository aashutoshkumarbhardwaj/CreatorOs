'use strict';
const configured=require('../config/customer-showcase.json');
const {getSiteUrl}=require('./seoCore');
const localPublicPath=/^\/(?:b\/[a-z0-9_-]{3,30}|resources\/[a-z0-9-]+)\/?$/i;

function publicUrl(raw) {
  if(typeof raw!=='string'||raw.length>2048)return '';
  if(localPublicPath.test(raw))return raw;
  try {
    const url=new URL(raw);
    if(url.protocol!=='https:'||url.username||url.password)return '';
    if(url.origin===getSiteUrl()&&!localPublicPath.test(url.pathname))return '';
    if([...url.searchParams.keys()].some(key=>/token|secret|password|api.?key|authorization|signature/i.test(key)))return '';
    return url.href;
  }catch{return '';}
}

function approvedShowcase(items=configured) {
  if(!Array.isArray(items))return [];
  return items.slice(0,50).filter(item=>item?.permission?.granted===true &&
    typeof item.permission.reference==='string'&&item.permission.reference.trim()&&
    typeof item.name==='string'&&item.name.trim()&&item.name.length<=80&&
    (typeof item.quote==='string'&&item.quote.trim()&&item.quote.length<=600 || publicUrl(item.url)))
    .map(item=>({name:item.name.trim(),role:typeof item.role==='string'?item.role.slice(0,100):'',
      quote:typeof item.quote==='string'?item.quote.slice(0,600):'',url:publicUrl(item.url),
      image:typeof item.image==='string'&&/^\/assets\/marketing\/[a-z0-9_-]+\.(?:webp|png|jpe?g)$/i.test(item.image)?item.image:''}));
}
module.exports={approvedShowcase,publicUrl};
