require('./instagram-unified-fixture').configureProvider();
const worker=require('../../workers/dmWorker');
process.once('SIGTERM',()=>worker.shutdown('SIGTERM').finally(()=>process.exit(0)));
worker.start().catch(error=>{console.error('Isolated worker failed:',error.code||error.message);process.exit(1);});
