// Explicit opt-in disposable browser fixture. No external APIs or files are sent.
module.exports=async function seedAnalytics(password){
  await require('../../model/user').create({name:'Analytics empty fixture',email:'analytics-empty@bio.test',password,isVerified:true});
  const user=await require('../../model/user').create({name:'Asha Rao',email:'analytics@bio.test',password,isVerified:true});
  const userId=user._id,now=new Date(),DAY=86400000;
  const date=n=>new Date(now-n*DAY),today=now.toISOString().slice(0,10);
  for(let i=0;i<16;i++)await require('../../model/url').create({userId,shortId:'analytics-guide-'+i,title:i===0?'Studio lighting guide':'Resource '+i,redirectUrl:'https://example.test/resource/'+i,totalClicks:40-i,visitHistory:Array.from({length:40-i},(_,j)=>({timestamp:date(j%40),source:j%4?'direct':'qr'}))});
  const page=await require('../../model/resourcePage').create({userId,slug:'analytics-public-guide',title:'Studio field notes',status:'published',publishedAt:now,viewCount:71,dailyViews:{[today]:8,[date(2).toISOString().slice(0,10)]:9},viewTrackingSince:date(15),creator:{name:'Asha Rao'},content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'A synthetic public resource for browser verification.'}]}]}});
  page.publishedContent=require('../../services/creatorPageService').pageSnapshot(page);await page.save();
  await require('../../model/resourcePage').create({userId,slug:'analytics-private-draft',title:'Private draft notes'});
  await require('../../model/vaultFile').create({userId,originalName:'Studio checklist.pdf',storedFilename:'analytics-fixture.pdf',size:8192,mimetype:'application/pdf',downloads:13,visibility:'private'});
  const bio=await require('../../services/smartBioService').create(userId,'analytics-studio');
  await require('../../services/smartBioService').create(userId,'analytics-second-profile');
  const events=[];
  for(let i=0;i<20;i++)for(let j=0;j<10+i%3;j++)events.push({pageId:bio._id,type:j%4?'view':'click',blockId:j%4?'':'studio-block',visitorId:'fixture-'+j,timestamp:date(i)});
  await require('../../model/bioAnalyticsEvent').insertMany(events);
  await require('../../model/bioLead').insertMany(Array.from({length:51},(_,i)=>({pageId:bio._id,blockId:'newsletter',email:'subscriber'+i+'@example.test',name:i===0?'<script>unsafe</script>':'Subscriber '+i,message:'Synthetic subscriber message',consent:true,consentText:'Fixture consent',createdAt:date(i)})));
  const creator=await require('../../model/creator').create({userId,username:'ashastudio',platform:'instagram'});
  await require('../../model/post').create({creatorId:creator._id,postId:'studio-post',platform:'instagram',views:100,likes:10,comments:5});
};
