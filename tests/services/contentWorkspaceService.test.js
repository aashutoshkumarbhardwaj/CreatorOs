process.env.USE_MOCK_DB='false';
const mongoose=require('mongoose');
const Content=require('../../model/contentOs');
const workspace=require('../../services/contentWorkspaceService');
const {tools,executeTool}=require('../../services/assistantToolRegistry');
const {catalog,allowed}=require('../../services/mcp/catalog');
const owner=new mongoose.Types.ObjectId().toString(), other=new mongoose.Types.ObjectId().toString();
const actor={id:owner,role:'creator'};
let folder,item;

test('shared tools create folders and rich content with actual checklist progress and metrics',async()=>{
  folder=await workspace.createFolder(owner,{name:'Production',color:'#eee',description:'Current quarter'});
  const created=await executeTool('save_content_draft',{title:'Camera comparison',platform:'youtube',type:'script',status:'scripting',folderId:String(folder._id),sponsored:true,productionChecklist:{idea:true,script:true,filming:false,editing:false},scriptDetails:{hook:'Camera setup',body:'Light from the side',cta:'Save this'},mediaAssets:[{url:'https://example.org/shot.png',name:'Shot list',type:'image'}],integrations:{gdocsUrl:'https://docs.google.com/document/d/example'},deadlineAt:'2027-01-09T10:00:00Z'},actor);
  item=created.result;
  expect(item.status).toBe('scripting'); expect(item.sponsored).toBe(true);
  expect(item.scriptDetails.wordCount).toBe(8); expect(item.productionChecklist.filming).toBe(false);
  expect((await workspace.get(owner,item.id)).title).toBe('Camera comparison');
  expect((await workspace.list(owner,{search:'Camera',limit:10})).items).toHaveLength(1);
  expect((await workspace.listFolders(owner)).folders).toHaveLength(1);
});

test('edits preserve script fields, check ownership and reject stale writes',async()=>{
  const updated=await executeTool('update_content_draft',{itemId:item.id,updatedAt:new Date(item.updatedAt).toISOString(),changes:{description:'12m video',productionChecklist:{idea:true,script:true,filming:true,editing:false},scriptDetails:{cta:'Follow for more'}}},actor);
  expect(updated.result.scriptDetails.hook).toBe('Camera setup');
  expect(updated.result.productionChecklist.filming).toBe(true);
  await expect(workspace.update(owner,{itemId:item.id,updatedAt:new Date(item.updatedAt).toISOString(),changes:{title:'Stale'}})).rejects.toMatchObject({status:409});
  await expect(workspace.get(other,item.id)).rejects.toMatchObject({status:404});
  await expect(workspace.create(other,{title:'Forbidden folder',folderId:String(folder._id)})).rejects.toMatchObject({status:404});
});

test('strict private tools cannot schedule/publish or inject ownership, unsafe assets and script metadata',async()=>{
  for(const changes of [{status:'scheduled'},{status:'published'},{scheduledAt:'2027-01-01T10:00:00Z'},{userId:other},{mediaAssets:[{url:'http://127.0.0.1/secret',name:'private'}]},{scriptDetails:{wordCount:999}}]) {
    expect(tools.update_content_draft.input.safeParse({itemId:item.id,updatedAt:new Date(item.updatedAt).toISOString(),changes}).success).toBe(false);
  }
  await Content.findByIdAndUpdate(item.id,{status:'scheduled'});
  const scheduled=await workspace.get(owner,item.id);
  await expect(workspace.update(owner,{itemId:item.id,updatedAt:new Date(scheduled.updatedAt).toISOString(),changes:{status:'idea'}})).rejects.toMatchObject({status:409});
});

test('folder edits are scoped and versioned, MCP exposes schemas with write request keys and review scheduling',async()=>{
  const updated=await workspace.updateFolder(owner,{folderId:String(folder._id),updatedAt:new Date(folder.updatedAt).toISOString(),changes:{name:'Quarter one'}});
  expect(updated.name).toBe('Quarter one');
  await expect(workspace.updateFolder(owner,{folderId:String(folder._id),updatedAt:new Date(folder.updatedAt).toISOString(),changes:{name:'Stale'}})).rejects.toMatchObject({status:409});
  for(const name of ['list_content_items','get_content_item','list_content_folders','save_content_draft','update_content_draft','create_content_folder','update_content_folder']) expect(catalog.has(name)).toBe(true);
  expect(catalog.get('update_content_draft').publicTool.inputSchema.required).toContain('requestKey');
  expect(allowed({scopes:['content:read']},catalog.get('update_content_draft'))).toBe(false);
  expect(allowed({scopes:['content:write','content:read']},catalog.get('update_content_draft'))).toBe(true);
  expect(catalog.get('schedule_content').mode).toBe('review');
});


test('UI revision edits and agent edits cannot overwrite each other with stale versions',async()=>{
  const {updateItem}=require('../../controller/contentOsController');
  const draft=await workspace.create(owner,{title:'Interleaved draft',productionChecklist:{idea:true,script:false,filming:false,editing:false}});
  const changed=await workspace.update(owner,{itemId:String(draft._id),updatedAt:new Date(draft.updatedAt).toISOString(),changes:{title:'Agent edit'}});
  const response=()=>({status:jest.fn().mockReturnThis(),json:jest.fn().mockReturnThis()});
  const stale=response();
  await updateItem({params:{id:String(draft._id)},user:{id:owner},body:{updatedAt:new Date(draft.updatedAt).toISOString(),title:'Stale browser'}},stale);
  expect(stale.status).toHaveBeenCalledWith(409);
  expect((await workspace.get(owner,String(draft._id))).title).toBe('Agent edit');
  const current=response();
  await updateItem({params:{id:String(draft._id)},user:{id:owner},body:{updatedAt:new Date(changed.updatedAt).toISOString(),title:'Browser current',sponsored:true}},current);
  expect(current.json).toHaveBeenCalledWith(expect.objectContaining({success:true,item:expect.objectContaining({title:'Browser current',sponsored:true})}));
  await expect(workspace.update(owner,{itemId:String(draft._id),updatedAt:new Date(changed.updatedAt).toISOString(),changes:{title:'Stale agent'}})).rejects.toMatchObject({status:409});
});

test('mounted create validation preserves production and deadline fields',()=>{
  const {contentOsItemSchema}=require('../../middleware/validators');
  const parsed=contentOsItemSchema.parse({title:'Typed create',deadlineAt:'2027-01-09T10:00:00Z',sponsored:true,productionChecklist:{idea:true,script:false,filming:false,editing:false}});
  expect(parsed.sponsored).toBe(true);expect(parsed.deadlineAt).toBe('2027-01-09T10:00:00Z');expect(parsed.productionChecklist.idea).toBe(true);
});
