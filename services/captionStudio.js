const { z } = require('zod');
const { createHash } = require('node:crypto');
const Content = require('../model/contentOs');

// Conservative studio editing budgets, not promises about external platform policy.
const presets = {
  instagram:{label:'Instagram',limit:2200,tags:5},linkedin:{label:'LinkedIn',limit:3000,tags:3},
  x:{label:'X / Thread',limit:280,tags:2},twitter:{label:'X / Thread',limit:280,tags:2},
  youtube:{label:'YouTube',limit:5000,tags:3},youtube_shorts:{label:'YouTube Shorts',limit:5000,tags:3},
  tiktok:{label:'TikTok',limit:2200,tags:3},threads:{label:'Threads',limit:500,tags:3},
  facebook:{label:'Facebook',limit:5000,tags:3},reddit:{label:'Reddit',limit:4000,tags:0},
};
const draftSchema = z.object({
  requestKey:z.string().uuid(),topic:z.string().trim().min(1).max(2000),
  caption:z.string().trim().min(1).max(5000),platform:z.enum(Object.keys(presets)),
  hashtags:z.array(z.string().regex(/^#[\p{L}\p{N}_]{1,39}$/u)).max(5).default([]),
  aiGenerated:z.boolean().default(false),
}).strict().superRefine((value,context)=>{
  if (value.caption.length>presets[value.platform].limit) context.addIssue({code:'custom',path:['caption'],message:'Caption exceeds this platform’s studio editing budget.'});
  if (value.hashtags.length>presets[value.platform].tags) context.addIssue({code:'custom',path:['hashtags'],message:'Too many topic hashtags for this preset.'});
});
async function saveDraft(owner,raw) {
  if(process.env.USE_MOCK_DB==='true') throw Object.assign(new Error('Caption saves require a connected database.'),{status:503});
  const input=draftSchema.parse(raw);
  const {requestKey,...content}=input;
  const digest=createHash('sha256').update(JSON.stringify(content)).digest('hex');
  const query={userId:owner,studioDraftKey:requestKey};
  const replay=async()=>{
    const existing=await Content.findOne(query).select('+studioDraftDigest');
    if (!existing || existing.studioDraftDigest!==digest) throw Object.assign(new Error('This save key already belongs to different draft content.'),{status:409});
    return existing;
  };
  if (await Content.exists(query)) return replay();
  try {
    return await Content.create({userId:owner,title:input.topic.slice(0,200),description:input.caption,
      type:'post',status:'idea',platform:input.platform,platforms:[input.platform],tags:input.hashtags,
      scriptDetails:{body:input.caption},aiGenerated:input.aiGenerated,studioDraftKey:requestKey,studioDraftDigest:digest});
  } catch(error) { if(error.code===11000) return replay(); throw error; }
}
module.exports = {presets,draftSchema,saveDraft};
