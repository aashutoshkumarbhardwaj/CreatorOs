const { z } = require('zod');
const mongoose = require('mongoose');
const Brand = require('../model/crmBrand');
const Deal = require('../model/crmDeal');
const Contact = require('../model/crmContact');
const { isHttpUrl } = require('../utils/smartBioValidation');
const id = z.string().refine(mongoose.isValidObjectId, 'A valid CRM record ID is required');
const time = z.string().datetime({offset:true});
const text = max => z.string().trim().max(max);
const url = text(500).refine(value=>!value || (isHttpUrl(value) && new URL(value).protocol==='https:'),'Use a public HTTPS URL');
const email = z.union([z.string().trim().email().max(254),z.literal('')]);
const stage = z.enum(['lead','qualified','contacted','meeting_scheduled','proposal_sent','negotiation','closed_won','closed_lost','outreach','contract']);
const brandInput = z.object({companyName:text(150).min(1),category:text(80).optional(),contactName:text(150).optional(),contactEmail:email.optional(),contactPhone:text(40).optional(),website:url.optional(),socialLinks:z.object({linkedin:url.optional(),instagram:url.optional(),twitter:url.optional()}).strict().optional(),status:z.enum(['lead','contacted','negotiating','partner','inactive']).optional(),notes:text(2000).optional()}).strict();
const dealInput = z.object({dealName:text(200).min(1),companyName:text(150).min(1),category:text(80).optional(),contactName:text(150).optional(),contactEmail:email.optional(),brandId:id.nullable().optional(),contactId:id.nullable().optional(),amount:z.number().min(0).max(100000000000).default(0),currency:z.enum(['INR','USD','EUR','GBP','AUD','CAD']).default('INR'),stage:stage.default('lead'),pipelineType:z.enum(['agency','sponsorship','freelance','collaboration','general']).default('general'),expectedCloseDate:time.nullable().optional(),priority:z.enum(['low','medium','high','urgent']).default('medium'),deliverables:text(4000).optional(),notes:text(4000).optional(),statusTag:text(80).optional(),lostReason:text(500).optional()}).strict();
const contactInput = z.object({name:text(150).min(1),companyId:id.nullable().optional(),email:email.optional(),phone:text(40).optional(),jobTitle:text(120).optional(),profileImageUrl:url.optional(),website:url.optional(),socialProfiles:z.object({instagram:url.optional(),youtube:url.optional(),linkedin:url.optional(),x:url.optional()}).strict().optional(),industry:text(100).optional(),niche:text(100).optional(),tags:z.array(text(40).min(1)).max(20).optional(),notes:text(5000).optional(),customFields:z.array(z.object({key:text(60).min(1),value:text(500)}).strict()).max(20).optional(),leadSource:text(120).optional()}).strict();
const definitions={brand:{model:Brand,schema:brandInput},deal:{model:Deal,schema:dealInput},contact:{model:Contact,schema:contactInput}};
const getInput=z.object({kind:z.enum(['brand','deal','contact']),recordId:id}).strict();
const updateInput=z.object({kind:z.enum(['brand','deal','contact']),recordId:id,updatedAt:time,changes:z.object({...contactInput.shape,...brandInput.shape,...dealInput.shape}).partial().strict().refine(value=>Object.keys(value).length>0,'Supply at least one change')}).strict();
function fail(message,status){throw Object.assign(new Error(message),{status});}
function db(){if(process.env.USE_MOCK_DB==='true'||mongoose.connection.readyState!==1)fail('CRM changes require a connected database.',503);}
function publicRecord(kind,record){const value=record.toObject?record.toObject():record;if(kind==='deal' && value.contracts)value.contracts=value.contracts.map(({fileUrl,...contract})=>contract);return {...value,id:String(value._id)};}
async function relationships(owner,kind,input){
  if(kind==='contact' && input.companyId && !await Brand.exists({_id:input.companyId,creatorId:owner}))fail('Company not found.',404);
  if(kind==='deal'){
    if(input.contactId && !await Contact.exists({_id:input.contactId,creatorId:owner}))fail('Contact not found.',404);
    if(input.brandId && !await Brand.exists({_id:input.brandId,creatorId:owner}))fail('Brand not found.',404);
  }
}
async function duplicate(owner,kind,input,exclude){
  if(kind==='contact' && input.email){const query={creatorId:owner,email:input.email.toLowerCase()};if(exclude)query._id={$ne:exclude};if(await Contact.exists(query))fail('A CRM contact with this email already exists.',409);}
  if(kind==='brand' && input.companyName){const query={creatorId:owner,companyName:new RegExp('^'+input.companyName.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$','i')};if(exclude)query._id={$ne:exclude};if(await Brand.exists(query))fail('This company already exists in the CRM.',409);}
}
async function create(owner,kind,raw){
  db();const def=definitions[kind];if(!def)fail('Unsupported CRM kind.',400);const input=def.schema.parse(raw);await relationships(owner,kind,input);await duplicate(owner,kind,input);
  if(kind==='brand' && !input.category)input.category='Other';
  if(kind==='contact'){if(input.email)input.email=input.email.toLowerCase();else delete input.email;input.consent={status:'unknown',source:'',capturedAt:null};}
  if(kind==='deal')input.stageHistory=[{stage:input.stage,changedBy:owner,changedAt:new Date()}];
  try{return publicRecord(kind,await def.model.create({...input,creatorId:owner}));}catch(error){if(error.code===11000)fail('A CRM contact with this email already exists.',409);throw error;}
}
async function get(owner,raw){db();const {kind,recordId}=getInput.parse(raw);const record=await definitions[kind].model.findOne({_id:recordId,creatorId:owner}).lean();if(!record)fail('CRM record not found.',404);return publicRecord(kind,record);}
async function update(owner,raw){
  db();const {kind,recordId,updatedAt,...parsed}=updateInput.parse(raw);const def=definitions[kind];const changes=def.schema.partial().refine(value=>Object.keys(value).length>0).parse(parsed.changes);const current=await get(owner,{kind,recordId});await relationships(owner,kind,changes);await duplicate(owner,kind,changes,recordId);
  const patch={...changes};if(kind==='contact' && 'email' in patch){if(patch.email)patch.email=patch.email.toLowerCase();}
  const set={updatedAt:new Date(Math.max(Date.now(),new Date(updatedAt).getTime()+1))};
  for(const [key,value]of Object.entries(patch)){if(['socialLinks','socialProfiles'].includes(key)){for(const [child,item]of Object.entries(value))set[key+'.'+child]=item;}else set[key]=value;}
  const update={$set:set};if(kind==='contact' && patch.email===''){delete set.email;update.$unset={email:1};}
  if(kind==='deal' && patch.stage && patch.stage!==current.stage){const history=[];if(!current.stageHistory?.length)history.push({stage:current.stage,changedBy:owner,changedAt:new Date(),reason:'First tracked stage; earlier history is unavailable.'});history.push({stage:patch.stage,changedBy:owner,changedAt:new Date(),reason:patch.stage==='closed_lost'?patch.lostReason||'':''});update.$push={stageHistory:{$each:history}};}
  let record;try{record=await def.model.findOneAndUpdate({_id:recordId,creatorId:owner,updatedAt:new Date(updatedAt)},update,{new:true,runValidators:true,timestamps:false}).lean();}catch(error){if(error.code===11000)fail('A CRM contact with this email already exists.',409);throw error;}
  if(!record)fail('CRM record changed. Reload its current version before editing.',409);return publicRecord(kind,record);
}
module.exports={id,time,brandInput,dealInput,contactInput,getInput,updateInput,create,get,update};
