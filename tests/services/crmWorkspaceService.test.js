process.env.USE_MOCK_DB='false';
const mongoose=require('mongoose');
const express=require('express');
const request=require('supertest');
const workspace=require('../../services/crmWorkspaceService');
const Brand=require('../../model/crmBrand');
const Deal=require('../../model/crmDeal');
const Contact=require('../../model/crmContact');
const {executeTool,tools}=require('../../services/assistantToolRegistry');
const {catalog,allowed}=require('../../services/mcp/catalog');
const owner=new mongoose.Types.ObjectId().toString(),other=new mongoose.Types.ObjectId().toString();
const actor={id:owner,role:'creator'};
let brand,contact,deal;
const crm=require('../../controller/creatorCrmController');
const contacts=require('../../controller/crmContactController');
const app=express();app.use(express.json());app.use((req,_res,next)=>{req.user={id:owner};next();});
app.put('/brands/:id',crm.updateBrand);app.put('/deals/:id',crm.updateDeal);app.put('/contacts/:id',contacts.updateContact);
let server;
beforeAll(async()=>{server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));});
afterAll(async()=>{await new Promise(resolve=>server.close(resolve));});

test('shared agent create tools preserve private brand, contact and deal fields',async()=>{
  brand=(await executeTool('create_company',{companyName:'Studio reference',category:'Audio',contactName:'Asha',contactEmail:'asha@example.org',website:'https://example.org',socialLinks:{instagram:'https://instagram.com/studio'},notes:'Brand notes',status:'partner'},actor)).result;
  contact=(await executeTool('create_contact',{name:'Asha',email:'asha@example.org',companyId:brand.id,jobTitle:'Partnerships',industry:'Audio',niche:'Creator gear',notes:'Warm lead',customFields:[{key:'Region',value:'India'}],socialProfiles:{linkedin:'https://linkedin.com/in/asha'}},actor)).result;
  expect(contact.consent).toBe('unknown');
  expect((await Contact.findById(contact.id)).notes).toBe('Warm lead');
  deal=(await executeTool('create_deal',{dealName:'Audio launch',companyName:'Studio reference',brandId:brand.id,contactId:contact.id,category:'Audio',amount:60000,currency:'INR',deliverables:'One dedicated review',notes:'Private terms',priority:'high',expectedCloseDate:'2027-01-15T10:00:00Z'},actor)).result;
  expect(deal.expectedAmount).toBe(60000);expect(deal.deliverables).toBe('One dedicated review');
});

test('versioned edits preserve nested values and actual stage history',async()=>{
  const updated=await workspace.update(owner,{kind:'brand',recordId:brand.id,updatedAt:new Date(brand.updatedAt).toISOString(),changes:{socialLinks:{twitter:'https://x.com/studio'},notes:'Updated notes'}});
  expect(updated.socialLinks.instagram).toBe('https://instagram.com/studio');
  await expect(workspace.update(owner,{kind:'brand',recordId:brand.id,updatedAt:new Date(brand.updatedAt).toISOString(),changes:{notes:'Stale'}})).rejects.toMatchObject({status:409});
  const won=await workspace.update(owner,{kind:'deal',recordId:deal.id,updatedAt:new Date(deal.updatedAt).toISOString(),changes:{stage:'closed_won',amount:65000}});
  expect(won.stageHistory.map(item=>item.stage)).toEqual(['lead','closed_won']);expect(won.amount).toBe(65000);
  await Deal.updateOne({_id:deal.id},{$push:{contracts:{title:'Private contract',fileUrl:'https://example.org/private-file',status:'draft'}}});
  expect((await workspace.get(owner,{kind:'deal',recordId:deal.id})).contracts[0].fileUrl).toBeUndefined();
});

test('owner and relationship boundaries reject cross-account records',async()=>{
  await expect(workspace.get(other,{kind:'brand',recordId:brand.id})).rejects.toMatchObject({status:404});
  await expect(workspace.create(other,'deal',{dealName:'Forbidden',companyName:'Other',brandId:brand.id})).rejects.toMatchObject({status:404});
  await expect(workspace.create(other,'contact',{name:'Forbidden',companyId:brand.id})).rejects.toMatchObject({status:404});
  const another=await workspace.create(other,'contact',{name:'Other private'});
  await expect(workspace.update(owner,{kind:'deal',recordId:deal.id,updatedAt:new Date().toISOString(),changes:{contactId:another.id}})).rejects.toMatchObject({status:404});
});

test('strict agent schemas cannot grant consent, mutate finances/contracts or ownership',()=>{
  for(const changes of [{creatorId:other},{payments:[{amount:100}]},{contracts:[{status:'signed'}]},{tasks:[]},{consent:{status:'consented'}}]) {
    expect(tools.update_crm_record.input.safeParse({kind:'contact',recordId:contact.id,updatedAt:new Date(contact.updatedAt).toISOString(),changes}).success).toBe(false);
  }
  expect(tools.create_contact.input.safeParse({name:'Consent claim',consent:{status:'consented'}}).success).toBe(false);
  expect(tools.create_company.input.safeParse({companyName:'Unsafe',website:'https://127.0.0.1/secret'}).success).toBe(false);
  expect(catalog.get('update_crm_record').mode).toBe('write');
  expect(allowed({scopes:['crm:read']},catalog.get('update_crm_record'))).toBe(false);
  expect(allowed({scopes:['crm:read','crm:write']},catalog.get('update_crm_record'))).toBe(true);
});

test.each(['brand','deal','contact'])('browser and agent edits reject stale %s versions',async kind=>{
  const record=await workspace.create(owner,kind,kind==='brand'?{companyName:'Interleaved brand'}:kind==='deal'?{dealName:'Interleaved deal',companyName:'Reference'}:{name:'Interleaved person'});
  const field=kind==='brand'?'companyName':kind==='deal'?'dealName':'name';
  const changed=await workspace.update(owner,{kind,recordId:record.id,updatedAt:new Date(record.updatedAt).toISOString(),changes:{[field]:'Agent current'}});
  const url='/'+({brand:'brands',deal:'deals',contact:'contacts'}[kind])+'/'+record.id;
  const stale=await request(server).put(url).send({updatedAt:new Date(record.updatedAt).toISOString(),[field]:'Old browser'});
  expect(stale.status).toBe(409);
  const good=await request(server).put(url).send({updatedAt:new Date(changed.updatedAt).toISOString(),[field]:'Browser current'});
  expect(good.status).toBe(200);
  await expect(workspace.update(owner,{kind,recordId:record.id,updatedAt:new Date(changed.updatedAt).toISOString(),changes:{[field]:'Old agent'}})).rejects.toMatchObject({status:409});
});
