const { app, seed } = require('./app');
const port = Number(process.env.PORT) || 3000;
seed().then(()=>app.listen(port,()=>console.log(`E-commerce Performance Lab API disponível em http://localhost:${port}`))).catch(err=>{console.error(err);process.exit(1);});
