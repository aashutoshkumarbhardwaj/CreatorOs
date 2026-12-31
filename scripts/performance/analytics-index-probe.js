// Isolated query-plan evidence, never uses an existing application database.
const {MongoMemoryServer}=require('mongodb-memory-server');
const mongoose=require('mongoose');
async function main(){
  const mongo=await MongoMemoryServer.create({binary:{systemBinary:process.env.MONGOMS_SYSTEM_BINARY||'/opt/homebrew/bin/mongod'}});
  try{
    await mongoose.connect(mongo.getUri(),{autoIndex:false});
    const collection=mongoose.connection.collection('analytics_index_fixture'),owners=Array.from({length:100},()=>new mongoose.Types.ObjectId());
    await collection.insertMany(Array.from({length:10000},(_,i)=>({creatorId:owners[i%100],views:100,likes:10,comments:1})));
    const pipeline=[{$match:{creatorId:owners[0]}},{$group:{_id:null,views:{$sum:'$views'}}}];
    const explain=async()=>{const plan=await collection.aggregate(pipeline).explain('executionStats');const cursor=plan.stages?.[0]?.$cursor||plan;return {examined:cursor.executionStats.totalDocsExamined,keys:cursor.executionStats.totalKeysExamined,plan:cursor.queryPlanner.winningPlan,executionMs:cursor.executionStats.executionTimeMillis};};
    const before=await explain();await collection.createIndex({creatorId:1});const after=await explain();
    console.log(JSON.stringify({fixture:{posts:10000,owners:100},before,after}));
  }finally{await mongoose.disconnect();await mongo.stop();}
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
