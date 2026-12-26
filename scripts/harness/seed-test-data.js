const { control } = require('./environment');
control('seed').then(() => console.log('Synthetic creator ready.')).catch(error => {
  console.error(error.message); process.exitCode = 1;
});
