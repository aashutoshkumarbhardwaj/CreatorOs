const { z } = require('zod');
const mongoose = require('mongoose');
const Content = require('../model/contentOs');
require('../model/contentFolder');
const { isHttpUrl } = require('../utils/smartBioValidation');
const id = z.string().refine(mongoose.isValidObjectId, 'A valid resource ID is required');
const time = z.string().datetime({offset:true});
const publicUrl = z.string().max(2048).refine(value => isHttpUrl(value) && new URL(value).protocol === 'https:', 'Use a public HTTPS URL');
const checklist = z.object({idea:z.boolean(),script:z.boolean(),filming:z.boolean(),editing:z.boolean()}).strict();
const script = z.object({hook:z.string().max(2000).optional(),body:z.string().max(20000).optional(),cta:z.string().max(2000).optional(),teleprompterNotes:z.string().max(5000).optional(),scenes:z.array(z.object({seconds:z.number().min(0).max(600),visual:z.string().max(500),voiceover:z.string().max(1000),onScreen:z.string().max(300)}).strict()).max(20).optional()}).strict();
const fields = {
  title:z.string().trim().min(1).max(200), description:z.string().max(5000),
  type:z.enum(['idea','script','post','template','draft']),
  status:z.enum(['idea','scripting','filming','editing','ready']),
  platform:z.enum(['instagram','youtube','youtube_shorts','twitter','x','threads','tiktok','linkedin','facebook','reddit','blog','general']),
  priority:z.enum(['low','medium','high','urgent']), folderId:id.nullable(),
  tags:z.array(z.string().trim().min(1).max(40)).max(20),
  scriptDetails:script, deadlineAt:time.nullable(), sponsored:z.boolean(),productionChecklist:checklist,
  mediaAssets:z.array(z.object({url:publicUrl,type:z.enum(['image','video','audio','document']).default('image'),name:z.string().trim().min(1).max(120)}).strict()).max(20),
  integrations:z.object({notionId:z.string().max(120).optional(),gdocsUrl:z.union([publicUrl,z.literal('')]).optional(),canvaUrl:z.union([publicUrl,z.literal('')]).optional(),chatGptPrompt:z.string().max(4000).optional()}).strict(),
};
const createInput = z.object(Object.fromEntries(Object.entries(fields).map(([key,value])=>[key,key==='title'?value:value.optional()]))).strict();
const patchInput = createInput.partial().refine(value=>Object.keys(value).length>0,'Supply at least one change');
const folderInput = z.object({name:z.string().trim().min(1).max(100),description:z.string().max(500).optional(),color:z.string().regex(/^#(?:[a-f\d]{3}|[a-f\d]{6})$/i).optional()}).strict();
function db() { if(process.env.USE_MOCK_DB==='true' || mongoose.connection.readyState!==1) throw Object.assign(new Error('Content workspace changes require a connected database.'),{status:503}); }
function fail(message,status) { throw Object.assign(new Error(message),{status}); }
async function ownedFolder(owner,folderId) { if(folderId && !await mongoose.models.ContentFolder.exists({_id:folderId,userId:owner})) fail('Folder not found.',404); }
function metrics(details) { const words=[details.hook,details.body,details.cta].filter(Boolean).join(' ').trim().split(/\s+/).filter(Boolean).length; return {wordCount:words,estimatedReadTime:Math.ceil(words/2.5)}; }
async function create(owner,raw) {
  db(); const input=createInput.parse(raw); await ownedFolder(owner,input.folderId);
  if(input.scriptDetails) Object.assign(input.scriptDetails,metrics(input.scriptDetails));
  const item=await Content.create({...input,userId:owner,status:input.status || 'idea',type:input.type || 'draft',platforms:[input.platform || 'general'],aiGenerated:false});
  return item.toObject ? item.toObject() : item;
}
async function get(owner,itemId) { db(); const item=await Content.findOne({_id:itemId,userId:owner}).lean(); if(!item) fail('Content item not found.',404); return item; }
async function update(owner,{itemId,updatedAt,changes}) {
  db(); const patch=patchInput.parse(changes); const current=await get(owner,itemId);
  if(['scheduled','published'].includes(current.status)) fail('Use the reviewed scheduling workflow for scheduled or published content.',409);
  await ownedFolder(owner,patch.folderId);
  const set={...patch,updatedAt:new Date(Math.max(Date.now(),new Date(updatedAt).getTime()+1))};
  if(patch.platform) set.platforms=[patch.platform];
  if(patch.scriptDetails) { delete set.scriptDetails; for(const [key,value] of Object.entries({...patch.scriptDetails,...metrics({...current.scriptDetails,...patch.scriptDetails})})) set['scriptDetails.'+key]=value; }
  if(patch.integrations) { delete set.integrations; for(const [key,value] of Object.entries(patch.integrations)) set['integrations.'+key]=value; }
  const item=await Content.findOneAndUpdate({_id:itemId,userId:owner,updatedAt:new Date(updatedAt),status:{$nin:['scheduled','published']}},{$set:set},{new:true,runValidators:true,timestamps:false}).lean();
  if(!item) fail('Content changed. Read its current updatedAt before editing.',409);
  return item;
}
async function list(owner,{limit=50,status,platform,search,folderId}={}) {
  db(); const query={userId:owner}; if(status) query.status=status; if(platform) query.platform=platform; if(folderId) query.folderId=folderId;
  if(search) { const safe=search.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); query.$or=[{title:{$regex:safe,$options:'i'}},{description:{$regex:safe,$options:'i'}}]; }
  const items=await Content.find(query).sort({updatedAt:-1,_id:-1}).limit(limit).lean(); return {items,limit,source:'CreatorOS saved content'};
}
async function listFolders(owner) { db(); return {folders:await mongoose.models.ContentFolder.find({userId:owner}).sort({name:1}).limit(100).lean()}; }
async function createFolder(owner,input) { db(); return (await mongoose.models.ContentFolder.create({...folderInput.parse(input),userId:owner})).toObject(); }
async function updateFolder(owner,{folderId,updatedAt,changes}) {
  db(); const patch=folderInput.partial().refine(value=>Object.keys(value).length>0).parse(changes);
  const folder=await mongoose.models.ContentFolder.findOneAndUpdate({_id:folderId,userId:owner,updatedAt:new Date(updatedAt)},{$set:{...patch,updatedAt:new Date(Math.max(Date.now(),new Date(updatedAt).getTime()+1))}},{new:true,runValidators:true,timestamps:false}).lean();
  if(!folder) fail('Folder missing or changed. Reload before editing.',409); return folder;
}
module.exports={id,time,fields,checklist,createInput,patchInput,folderInput,create,get,update,list,listFolders,createFolder,updateFolder};
