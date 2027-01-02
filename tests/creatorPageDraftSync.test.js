const {draftData,mergeDrafts,sameDraft}=require('../src/creator-pages/draft-sync');
const base=draftData({title:'Notes',description:'An introduction',creator:{name:'Ashu',socials:[]},useSavedProfiles:false});
const copy = data => JSON.parse(JSON.stringify(data));
test('independent local and remote edits both survive',()=>{
  const local={...copy(base),title:'Local title'},remote={...copy(base),description:'Remote introduction'};
  const result=mergeDrafts(base,local,remote);
  expect(result.conflicts).toEqual([]);expect(result.merged.title).toBe('Local title');expect(result.merged.description).toBe('Remote introduction');expect(result.changed).toBe(true);
});
test('same-field divergent changes require review; identical changes do not',()=>{
  const local={...copy(base),title:'Local'},remote={...copy(base),title:'Remote'};
  expect(mergeDrafts(base,local,remote).conflicts).toEqual(['title']);
  expect(mergeDrafts(base,local,local).conflicts).toEqual([]);
});
test('content and profile choice are atomic while identity text merges independently',()=>{
  const local=copy(base),remote=copy(base);
  local.creator.socials=['https://instagram.com/local'];remote.creator.website='https://remote.example/';
  local.creator.name='Local name';remote.creator.username='remote';
  const result=mergeDrafts(base,local,remote);
  expect(result.conflicts).toEqual(['social profiles']);expect(result.merged.creator.name).toBe('Local name');expect(result.merged.creator.username).toBe('remote');
  local.content={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Local text'}]}]};remote.content={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Remote text'}]}]};
  expect(mergeDrafts(base,local,remote).conflicts).toContain('content');
});
test('acknowledged lost-response data can become a base for subsequent edits',()=>{
  const committed={...copy(base),title:'Committed'},local={...copy(base),title:'Newer local edit'};
  expect(mergeDrafts(committed,local,committed).conflicts).toEqual([]);expect(mergeDrafts(committed,local,committed).merged.title).toBe('Newer local edit');
  expect(sameDraft({a:1,b:{c:2}},{b:{c:2},a:1})).toBe(true);
  expect(sameDraft(['a','b'],['b','a'])).toBe(false);
});
