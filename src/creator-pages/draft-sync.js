// Reconcile only independent fields. Rich content and profile selection stay
// atomic so another writer's paragraph or icon choices are never overwritten.
function draftData(source = {}) {
  const c = source.creator || {};
  return {
    title: String(source.title || '').trim() || 'Untitled resource',
    description: String(source.description || '').trim(),
    templateId: source.templateId || 'aurora', typography: source.typography || 'theme',
    linksLayout: source.linksLayout || 'vertical',
    useSavedProfiles: typeof source.useSavedProfiles === 'boolean' ? source.useSavedProfiles : !(c.socials?.length || c.website),
    socialOptions: source.socialOptions || [],
    content: source.content || {type:'doc',content:[{type:'paragraph'}]},
    creator: {name:c.name || '',username:c.username || '',description:c.description || '',avatarUrl:c.avatarUrl || '',website:c.website || '',socials:c.socials || []},
  };
}
function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key=>[key,stable(value[key])]));
  return value;
}
const same = (a,b) => JSON.stringify(stable(a)) === JSON.stringify(stable(b));
const selection = d => ({useSavedProfiles:d.useSavedProfiles,socialOptions:d.socialOptions,socials:d.creator.socials,website:d.creator.website});
function mergeDrafts(base, local, remote) {
  base=draftData(base);local=draftData(local);remote=draftData(remote);
  const merged=draftData(local),conflicts=[];
  function choose(key,b,l,r) {
    if (same(l,r) || same(b,r)) return l;
    if (same(b,l)) return r;
    conflicts.push(key);return l;
  }
  for (const key of ['title','description','templateId','typography','linksLayout','content']) merged[key]=choose(key,base[key],local[key],remote[key]);
  for (const key of ['name','username','description','avatarUrl']) merged.creator[key]=choose('creator.'+key,base.creator[key],local.creator[key],remote.creator[key]);
  const profiles=choose('social profiles',selection(base),selection(local),selection(remote));
  Object.assign(merged,{useSavedProfiles:profiles.useSavedProfiles,socialOptions:profiles.socialOptions});
  Object.assign(merged.creator,{socials:profiles.socials,website:profiles.website});
  return {merged,conflicts,changed:!same(local,merged)};
}
module.exports={draftData,mergeDrafts,sameDraft:same};
