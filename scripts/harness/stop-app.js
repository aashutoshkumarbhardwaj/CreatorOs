require('./lifecycle').stop().catch(error => { console.error(error.message); process.exitCode = 1; });
